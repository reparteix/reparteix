/**
 * Sync session orchestrator — production-ready service that wires together
 * peer-manager, crypto, protocol and SDK merge logic into a complete
 * peer-to-peer sync workflow.
 *
 * This is the main entry point for sync operations. It handles:
 * - Authenticating a single peer with an ephemeral invitation
 * - Full protocol handshake (hello → request-sync → sync-data → ack)
 * - Bidirectional sync: both peers exchange data
 * - Connection lifecycle and error handling
 */

import { createPeerManager, createSyncConfig, type SyncConfigOverrides } from './index'
import type { PeerConnection, ConnectionState } from './peer-manager'
import { isRelayTestEnabled, isSyncInvitationExpired, type SyncInvitation } from './invitation'
import { createPairingNonce, signPairingProof, verifyPairingProof, type PairingTranscript } from './pairing'
import {
  createHelloMessage,
  createRequestSyncMessage,
  createSyncDataMessage,
  createSyncDataChunkMessage,
  createSyncAckMessage,
  createErrorMessage,
  MAX_SYNC_DATA_CHUNKS,
  MAX_SYNC_DATA_CHUNK_LENGTH,
  SYNC_PROTOCOL_VERSION,
  type SyncMessage,
} from './protocol'
import { encryptSyncPayload, decryptSyncPayload } from '../../domain/services/crypto'
import type { EncryptedPayload } from '../../domain/services/crypto'
import { SyncEnvelopeV1Schema } from '../../domain/entities'
import type { SyncEnvelopeV1 } from '../../domain/entities'
import type { SyncReport } from '../../domain/services/sync'
import { reparteix } from '../../sdk'

// ─── Types ──────────────────────────────────────────────────────────────────

export type SyncSessionState =
  | 'idle'
  | 'initializing'
  | 'waiting-for-peer'
  | 'connecting'
  | 'syncing'
  | 'completed'
  | 'error'

export interface SyncSessionStatus {
  state: SyncSessionState
  peerId: string | null
  remotePeerId: string | null
  remotePeerIds: string[]
  groupId: string
  error: string | null
  report: SyncReport | null
  lastAttemptAt: string | null
  lastSuccessAt: string | null
  /** Human-readable progress message */
  message: string
  transferDirection: 'sending' | 'receiving' | null
  transferCompletedChunks: number
  transferTotalChunks: number
}

export type SyncSessionListener = (status: SyncSessionStatus) => void

// ─── Session ────────────────────────────────────────────────────────────────

export function createSyncSession(
  groupId: string,
  invitation: SyncInvitation,
  configOverrides?: SyncConfigOverrides,
) {
  const listeners = new Set<SyncSessionListener>()

  let status: SyncSessionStatus = {
    state: 'idle',
    peerId: null,
    remotePeerId: null,
    remotePeerIds: [],
    groupId,
    error: null,
    report: null,
    lastAttemptAt: null,
    lastSuccessAt: null,
    message: 'Inicialitzant…',
    transferDirection: null,
    transferCompletedChunks: 0,
    transferTotalChunks: 0,
  }

  let disposed = false
  let transferTimer: ReturnType<typeof setTimeout> | undefined

  function armTransferTimeout() {
    clearTimeout(transferTimer)
    transferTimer = setTimeout(() => {
      peerManager.destroy()
      update({
        state: 'error',
        remotePeerId: null,
        remotePeerIds: [],
        error: 'La transferència s’ha aturat.',
        message: 'El canal s’ha obert, però no han arribat dades o confirmacions. Torna-ho a intentar.',
      })
    }, config.transferIdleTimeoutMs)
  }

  function update(patch: Partial<SyncSessionStatus>) {
    if (disposed) return
    if (patch.state && patch.state !== 'syncing') clearTimeout(transferTimer)
    if (patch.state === 'error') clearTimeout(expiryTimer)
    status = { ...status, ...patch }
    for (const listener of listeners) {
      listener(status)
    }
  }

  function addRemotePeer(remotePeerId: string) {
    const remotePeerIds = status.remotePeerIds.includes(remotePeerId)
      ? status.remotePeerIds
      : [...status.remotePeerIds, remotePeerId]
    update({ remotePeerId, remotePeerIds })
  }

  function removeRemotePeer(remotePeerId: string) {
    const remotePeerIds = status.remotePeerIds.filter((id) => id !== remotePeerId)
    update({
      remotePeerIds,
      remotePeerId: remotePeerIds.at(-1) ?? null,
    })
  }

  const roomPeerId = `reparteix-invite-${invitation.sessionId}`
  const expiredError = 'La invitació ha caducat. Crea’n una de nova al dispositiu d’origen.'
  const pairingError = 'No s’ha pogut autenticar l’altre dispositiu. Crea una invitació nova.'
  const MAX_PENDING_PAIRS = 4
  let role: 'host' | 'guest' | null = null
  let consumed = false
  let authenticated: PeerConnection | null = null
  let expiryTimer: ReturnType<typeof setTimeout> | undefined
  let helloReceived = false
  let requestReceived = false

  interface PairAttempt {
    timer: ReturnType<typeof setTimeout>
    stage: 'init' | 'challenge' | 'response' | 'verifying'
    guestNonce?: string
    transcript?: PairingTranscript
  }

  const pendingPairs = new Map<PeerConnection, PairAttempt>()

  function clearPair(conn: PeerConnection) {
    clearTimeout(pendingPairs.get(conn)?.timer)
    pendingPairs.delete(conn)
  }

  function failSession(error: string) {
    if (disposed || status.state === 'error') return
    clearTimeout(expiryTimer)
    for (const conn of pendingPairs.keys()) clearPair(conn)
    update({ state: 'error', error, message: error, peerId: null, remotePeerId: null, remotePeerIds: [] })
    peerManager.destroy()
  }

  function rejectPair(conn: PeerConnection) {
    clearPair(conn)
    conn.close()
    if (role === 'guest') failSession(pairingError)
  }

  function startInvitation(nextRole: 'host' | 'guest') {
    if (role || disposed) throw new Error('Sessió no disponible.')
    if (isSyncInvitationExpired(invitation)) {
      failSession(expiredError)
      throw new Error(expiredError)
    }
    if (invitation.transport === 'relay-test' && !isRelayTestEnabled()) {
      const error = 'Prova de relé no disponible.'
      failSession(error)
      throw new Error(error)
    }
    role = nextRole
    expiryTimer = setTimeout(() => failSession(expiredError), invitation.expiresAt - Date.now())
  }

  function activatePair(conn: PeerConnection) {
    // At most one authenticated connection, even if proofs arrive in parallel.
    consumed = true
    authenticated = conn
    clearTimeout(expiryTimer)
    for (const pending of pendingPairs.keys()) {
      clearPair(pending)
      if (pending !== conn) pending.close()
    }
    armTransferTimeout()
    addRemotePeer(conn.peerId)
    update({ state: 'syncing', message: 'Dispositiu autenticat. Intercanviant dades…' })
  }

  type PairMessage = Extract<SyncMessage, { type: 'pair-init' | 'pair-challenge' | 'pair-response' }>

  function isPairMessage(message: SyncMessage): message is PairMessage {
    return message.type === 'pair-init' || message.type === 'pair-challenge' || message.type === 'pair-response'
  }

  async function handlePairMessage(conn: PeerConnection, message: PairMessage) {
    const attempt = pendingPairs.get(conn)
    if (!attempt || consumed || isSyncInvitationExpired(invitation)) {
      rejectPair(conn)
      return
    }
    const stillCurrent = () =>
      !disposed && !consumed && !isSyncInvitationExpired(invitation) && pendingPairs.get(conn) === attempt
    try {
      if (role === 'host' && attempt.stage === 'init' && message.type === 'pair-init') {
        const fingerprints = conn.fingerprints()
        if (!fingerprints) return rejectPair(conn)
        const transcript = {
          guestNonce: message.nonce,
          hostNonce: createPairingNonce(),
          hostFingerprint: fingerprints.local,
          guestFingerprint: fingerprints.remote,
        }
        attempt.stage = 'verifying'
        const proof = await signPairingProof(invitation, groupId, transcript, 'host')
        if (!stillCurrent()) return
        attempt.transcript = transcript
        attempt.stage = 'response'
        conn.send({ type: 'pair-challenge', nonce: transcript.hostNonce, proof })
        return
      }

      if (role === 'guest' && attempt.stage === 'challenge' && attempt.guestNonce && message.type === 'pair-challenge') {
        const fingerprints = conn.fingerprints()
        if (!fingerprints) return rejectPair(conn)
        const transcript = {
          guestNonce: attempt.guestNonce,
          hostNonce: message.nonce,
          hostFingerprint: fingerprints.remote,
          guestFingerprint: fingerprints.local,
        }
        attempt.stage = 'verifying'
        const verified = await verifyPairingProof(invitation, groupId, transcript, 'host', message.proof)
        if (!stillCurrent()) return
        if (!verified) return rejectPair(conn)
        const proof = await signPairingProof(invitation, groupId, transcript, 'guest')
        if (!stillCurrent()) return
        // Verify the host before sending anything except the challenge. The guest
        // waits for the host's hello before disclosing the group or sending data.
        activatePair(conn)
        conn.send({ type: 'pair-response', proof })
        return
      }

      if (role === 'host' && attempt.stage === 'response' && attempt.transcript && message.type === 'pair-response') {
        attempt.stage = 'verifying'
        const verified = await verifyPairingProof(invitation, groupId, attempt.transcript, 'guest', message.proof)
        if (!stillCurrent()) return
        if (!verified) return rejectPair(conn)
        activatePair(conn)
        conn.send(createHelloMessage(peerManager.peerId!, [groupId]))
        return
      }
      rejectPair(conn)
    } catch {
      if (stillCurrent()) rejectPair(conn)
    }
  }

  const config = createSyncConfig(configOverrides)
  // Conservative per-message payload size. The practical JSON channel limit is
  // lower than the raw PeerJS transport limit once protocol/message overhead is
  // included, so keep chunks comfortably small.
  const MAX_SYNC_CHUNK_SIZE = MAX_SYNC_DATA_CHUNK_LENGTH
  const MAX_INCOMING_TRANSFER_AGE_MS = 60_000
  let outgoingTransferInFlight = false
  let incomingTransferInFlight = false
  let hadLocalGroupAtSessionStart: boolean | null = null
  const peerSyncState = new Map<string, {
    localDataSent: boolean
    localDataApplied: boolean
    remoteAppliedLocalData: boolean
    remoteHadNoData: boolean
    localHadNoData: boolean
  }>()
  const incomingPayloadChunks = new Map<string, {
    remotePeerId: string
    groupId: string
    total: number
    chunks: string[]
    createdAt: number
  }>()

  function buildTransferId(): string {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      return globalThis.crypto.randomUUID()
    }
    return `sync-${Date.now()}-${Math.random().toString(16).slice(2)}`
  }

  function getEncodedMessageLength(message: SyncMessage): number {
    return JSON.stringify(message).length
  }

  function cleanupExpiredIncomingTransfers() {
    const now = Date.now()
    for (const [key, transfer] of incomingPayloadChunks.entries()) {
      if (now - transfer.createdAt > MAX_INCOMING_TRANSFER_AGE_MS) {
        incomingPayloadChunks.delete(key)
      }
    }
  }

  function getPeerSyncState(remotePeerId: string) {
    const existing = peerSyncState.get(remotePeerId)
    if (existing) return existing

    const created = {
      localDataSent: false,
      localDataApplied: false,
      remoteAppliedLocalData: false,
      remoteHadNoData: false,
      localHadNoData: false,
    }
    peerSyncState.set(remotePeerId, created)
    return created
  }

  function resetTransferProgress() {
    update({
      transferDirection: null,
      transferCompletedChunks: 0,
      transferTotalChunks: 0,
    })
  }

  function updateTransferProgress(direction: 'sending' | 'receiving', completedChunks: number, totalChunks: number) {
    update({
      transferDirection: direction,
      transferCompletedChunks: completedChunks,
      transferTotalChunks: totalChunks,
    })
  }

  function maybeCompleteSync(remotePeerId: string): boolean {
    const syncState = getPeerSyncState(remotePeerId)

    const inboundSideDone = syncState.localDataApplied || syncState.remoteHadNoData
    const outboundSideDone = syncState.remoteAppliedLocalData || syncState.localHadNoData

    if (!inboundSideDone || !outboundSideDone) return false

    resetTransferProgress()
    update({
      state: 'completed',
      lastSuccessAt: new Date().toISOString(),
      message: syncState.localDataApplied
        ? 'Sincronització completada. Els dos dispositius ja estan al dia.'
        : 'Sincronització completada. No hi havia canvis pendents per intercanviar.',
    })
    return true
  }

  async function sendEncryptedPayload(conn: PeerConnection, targetGroupId: string, payload: EncryptedPayload) {
    const syncDataMessage = createSyncDataMessage(targetGroupId, payload)

    if (getEncodedMessageLength(syncDataMessage) <= MAX_SYNC_CHUNK_SIZE) {
      updateTransferProgress('sending', 1, 1)
      update({ message: 'Enviant dades…' })
      conn.send(syncDataMessage)
      resetTransferProgress()
      update({ message: 'Dades enviades. Esperant aplicació…' })
      return
    }

    const serializedPayload = JSON.stringify(payload)
    const transferId = buildTransferId()
    const chunks: string[] = []
    let cursor = 0

    while (cursor < serializedPayload.length) {
      const index = chunks.length
      const remainingLength = serializedPayload.length - cursor
      let low = 1
      let high = remainingLength
      let bestLength = 0

      while (low <= high) {
        const middle = Math.floor((low + high) / 2)
        const candidateChunk = serializedPayload.slice(cursor, cursor + middle)
        const candidateMessage = createSyncDataChunkMessage(targetGroupId, transferId, index, 1, candidateChunk)

        if (getEncodedMessageLength(candidateMessage) <= MAX_SYNC_CHUNK_SIZE) {
          bestLength = middle
          low = middle + 1
        } else {
          high = middle - 1
        }
      }

      if (bestLength === 0) {
        throw new Error('No s\'ha pogut fragmentar el missatge dins del límit del canal')
      }

      chunks.push(serializedPayload.slice(cursor, cursor + bestLength))
      cursor += bestLength
    }

    if (chunks.length > MAX_SYNC_DATA_CHUNKS) {
      throw new Error('El grup és massa gran per sincronitzar-lo amb aquest canal actual')
    }

    const total = chunks.length
    outgoingTransferInFlight = true
    for (const [index, chunk] of chunks.entries()) {
      updateTransferProgress('sending', index + 1, total)
      update({ message: 'Enviant dades grans…' })
      conn.send(createSyncDataChunkMessage(targetGroupId, transferId, index, total, chunk))
    }
    outgoingTransferInFlight = false
    resetTransferProgress()
    update({ message: 'Dades enviades. Esperant aplicació…' })
  }

  async function handleSyncDataChunk(
    remotePeerId: string,
    receivedGroupId: string,
    transferId: string,
    index: number,
    total: number,
    chunk: string,
  ) {
    const conn = peerManager.connections.get(remotePeerId)

    if (receivedGroupId !== groupId) {
      conn?.send(createSyncAckMessage(receivedGroupId, 'error', 'Grup no correspon'))
      return
    }

    if (total > MAX_SYNC_DATA_CHUNKS || chunk.length > MAX_SYNC_DATA_CHUNK_LENGTH || index < 0 || index >= total) {
      conn?.send(createSyncAckMessage(receivedGroupId, 'error', 'Fragments de sync invàlids'))
      return
    }

    cleanupExpiredIncomingTransfers()

    const transferKey = `${remotePeerId}:${transferId}`
    const existing = incomingPayloadChunks.get(transferKey)
    const transfer = existing ?? {
      remotePeerId,
      groupId: receivedGroupId,
      total,
      chunks: Array.from({ length: total }, () => ''),
      createdAt: Date.now(),
    }

    if (transfer.total !== total || transfer.remotePeerId !== remotePeerId || transfer.groupId !== receivedGroupId) {
      incomingPayloadChunks.delete(transferKey)
      conn?.send(createSyncAckMessage(receivedGroupId, 'error', 'Transferència fragmentada inconsistent'))
      return
    }

    transfer.chunks[index] = chunk
    incomingPayloadChunks.set(transferKey, transfer)
    incomingTransferInFlight = true

    const receivedCount = transfer.chunks.filter((value) => value.length > 0).length
    const isComplete = receivedCount === total
    if (!isComplete) {
      updateTransferProgress('receiving', receivedCount, total)
      update({ message: 'Rebent dades grans…' })
      return
    }

    incomingPayloadChunks.delete(transferKey)
    incomingTransferInFlight = false
    updateTransferProgress('receiving', total, total)

    let payload: EncryptedPayload
    try {
      payload = JSON.parse(transfer.chunks.join('')) as EncryptedPayload
    } catch {
      throw new Error('No s\'han pogut reconstruir les dades rebudes')
    }

    await handleSyncData(remotePeerId, receivedGroupId, payload)
  }

  /** Translate common PeerJS errors to user-friendly Catalan messages. */
  function friendlyError(err: Error): string {
    const msg = err.message
    if (msg.includes('Could not connect to peer') || msg.includes('peer-unavailable')) {
      return 'L\'altre dispositiu no està disponible. Assegura\'t que té la sessió de sync oberta.'
    }
    if (msg.includes('is taken') || msg.includes('unavailable-id')) {
      return 'Aquesta invitació ja està activa. Crea’n una de nova i torna-ho a provar.'
    }
    if (msg.includes('Lost connection to server') || msg.includes('disconnected')) {
      return 'S\'ha perdut la connexió amb el servidor de senyalització.'
    }
    if (msg.includes('PeerJS connection timeout')) return 'El servidor de senyalització no ha respost a temps.'
    if (msg.includes('WebRTC data channel timed out')) {
      return invitation.transport === 'relay-test'
        ? 'No s’ha pogut obrir el canal de prova amb el relé TURN.'
        : 'No s’ha pogut obrir el canal directe amb l’altre dispositiu a temps.'
    }
    if (msg.includes('timeout') || msg.includes('timed out')) {
      return 'La connexió ha trigat massa. Comprova la xarxa i torna-ho a provar.'
    }
    return 'No s’ha pogut obrir la connexió. Torna-ho a intentar.'
  }

  const peerManager = createPeerManager({
    config,
    relayTest: invitation.transport === 'relay-test' && isRelayTestEnabled(),
    events: {
      onMessage: handleMessage,
      onPeerConnected: handlePeerConnected,
      onPeerDisconnected: handlePeerDisconnected,
      onError: (err) => {
        failSession(friendlyError(err))
      },
      onStateChange: handleStateChange,
    },
  })

  // ─── Protocol handling ──────────────────────────────────────────────

  async function handleMessage(remotePeerId: string, message: SyncMessage) {
    if (disposed || status.state === 'error' || status.state === 'completed') return
    const conn = peerManager.connections.get(remotePeerId)
    if (!conn) return
    if (conn !== authenticated) {
      if (isPairMessage(message)) await handlePairMessage(conn, message)
      else rejectPair(conn)
      return
    }
    if (isPairMessage(message) || (!helloReceived && message.type !== 'hello')) return
    if (status.state === 'syncing') armTransferTimeout()
    try {
      switch (message.type) {
        case 'hello':
          await handleHello(remotePeerId, message)
          break
        case 'request-sync':
          if (requestReceived) break
          requestReceived = true
          await handleRequestSync(remotePeerId, message.groupId)
          break
        case 'sync-data':
          await handleSyncData(remotePeerId, message.groupId, message.payload)
          break
        case 'sync-data-chunk':
          await handleSyncDataChunk(
            remotePeerId,
            message.groupId,
            message.transferId,
            message.index,
            message.total,
            message.chunk,
          )
          break
        case 'sync-ack':
          handleSyncAck(remotePeerId, message)
          break
        case 'error':
          failSession('L’altre dispositiu no ha pogut completar la sincronització.')
          break
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Error desconegut'
      update({ state: 'error', error: errorMsg, message: `Error processant missatge: ${errorMsg}` })
    }
  }

  async function handleHello(remotePeerId: string, message: SyncMessage & { type: 'hello' }) {
    if (message.protocolVersion !== SYNC_PROTOCOL_VERSION) {
      const conn = peerManager.connections.get(remotePeerId)
      conn?.send(createErrorMessage('PROTOCOL_MISMATCH', 'Versió del protocol incompatible.'))
      failSession('Els dispositius tenen versions de Reparteix incompatibles.')
      return
    }

    if (helloReceived || message.peerId !== remotePeerId || !message.groupIds.includes(groupId)) return
    helloReceived = true
    const conn = peerManager.connections.get(remotePeerId)
    if (conn) {
      if (role === 'guest') conn.send(createHelloMessage(peerManager.peerId!, [groupId]))
      conn.send(createRequestSyncMessage(groupId))
    }
  }

  async function handleRequestSync(remotePeerId: string, requestedGroupId: string) {
    const conn = peerManager.connections.get(remotePeerId)
    if (!conn) return

    if (requestedGroupId !== groupId) {
      conn.send(createSyncAckMessage(requestedGroupId, 'error', 'Grup no disponible'))
      return
    }

    update({ message: 'Preparant dades per enviar…' })

    try {
      if (hadLocalGroupAtSessionStart === false) {
        getPeerSyncState(remotePeerId).localHadNoData = true
        conn.send(createSyncAckMessage(groupId, 'no-data'))
        return
      }

      // Build envelope from local data
      const envelope = await buildEnvelope()
      if (!envelope) {
        getPeerSyncState(remotePeerId).localHadNoData = true
        conn.send(createSyncAckMessage(groupId, 'no-data'))
        return
      }

      // Encrypt and send
      const json = JSON.stringify(envelope)
      const encrypted = await encryptSyncPayload(invitation.secret, json)
      await sendEncryptedPayload(conn, groupId, encrypted)
      getPeerSyncState(remotePeerId).localDataSent = true
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error preparant dades'
      conn.send(createSyncAckMessage(groupId, 'error', msg))
    }
  }

  async function handleSyncData(remotePeerId: string, receivedGroupId: string, payload: EncryptedPayload) {
    const conn = peerManager.connections.get(remotePeerId)

    if (receivedGroupId !== groupId) {
      conn?.send(createSyncAckMessage(receivedGroupId, 'error', 'Grup no correspon'))
      return
    }

    update({ message: 'Desxifrant i aplicant dades…' })

    try {
      // Decrypt
      const json = await decryptSyncPayload(invitation.secret, payload)
      if (!conn || conn.state !== 'connected' || disposed || status.state === 'error') return
      const raw: unknown = JSON.parse(json)

      // Validate
      const envelope = SyncEnvelopeV1Schema.parse(raw)
      if (envelope.group.id !== groupId) throw new Error('El grup rebut no correspon a la invitació.')

      // Apply merge via SDK
      const report = await reparteix.sync.applyGroupJson(envelope)

      if (conn.state !== 'connected' || disposed || peerManager.connections.get(remotePeerId) !== conn) return
      conn.send(createSyncAckMessage(groupId, 'ok'))
      getPeerSyncState(remotePeerId).localDataApplied = true

      resetTransferProgress()

      if (maybeCompleteSync(remotePeerId)) {
        update({ report, message: buildReportSummary(report) })
        return
      }

      update({
        state: 'syncing',
        report,
        message: 'Canvis rebuts i aplicats. Esperant confirmació final de l’altre dispositiu…',
      })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error aplicant dades'

      // If decryption fails, it's likely a wrong passphrase
      const isDecryptError = msg.includes('decrypt') || msg.includes('operation')
      const userMsg = isDecryptError
        ? 'Contrasenya incorrecta o dades corruptes'
        : msg

      conn?.send(createSyncAckMessage(groupId, 'error', userMsg))
      update({ state: 'error', error: userMsg, message: `Error: ${userMsg}` })
    }
  }

  function handleSyncAck(remotePeerId: string, message: SyncMessage & { type: 'sync-ack' }) {
    if (message.groupId !== groupId || status.state !== 'syncing') return
    const syncState = getPeerSyncState(remotePeerId)
    if (message.status === 'ok') {
      syncState.remoteAppliedLocalData = true
      if (!maybeCompleteSync(remotePeerId)) {
        update({ message: 'L’altre dispositiu ha aplicat les dades. Esperant dades remotes…' })
      }
    } else if (message.status === 'no-data') {
      syncState.remoteHadNoData = true
      if (!maybeCompleteSync(remotePeerId)) update({ message: 'El peer no té dades per aquest grup.' })
    } else {
      update({
        state: 'error',
        error: message.message ?? 'Error desconegut del peer',
        message: 'L’altre dispositiu no ha pogut completar la transferència.',
      })
    }
  }

  function handlePeerConnected(conn: PeerConnection) {
    if (
      !role || disposed || consumed || status.state === 'error' || isSyncInvitationExpired(invitation) ||
      pendingPairs.size >= MAX_PENDING_PAIRS || (role === 'guest' && conn.peerId !== roomPeerId)
    ) {
      conn.close()
      return
    }
    const timer = setTimeout(() => rejectPair(conn), config.connectionTimeoutMs)
    if (role === 'host') {
      pendingPairs.set(conn, { timer, stage: 'init' })
    } else {
      const guestNonce = createPairingNonce()
      pendingPairs.set(conn, { timer, stage: 'challenge', guestNonce })
      update({ message: 'Autenticant l’altre dispositiu…' })
      conn.send({ type: 'pair-init', nonce: guestNonce })
    }
  }

  function handlePeerDisconnected(remotePeerId: string) {
    for (const conn of pendingPairs.keys()) {
      if (conn.peerId === remotePeerId) clearPair(conn)
    }
    if (authenticated?.peerId !== remotePeerId) {
      if (role === 'guest') failSession(pairingError)
      return
    }
    const syncState = peerSyncState.get(remotePeerId)
    peerSyncState.delete(remotePeerId)
    removeRemotePeer(remotePeerId)
    for (const [key, transfer] of incomingPayloadChunks.entries()) {
      if (transfer.remotePeerId === remotePeerId) {
        incomingPayloadChunks.delete(key)
      }
    }
    if (status.state !== 'completed' && status.state !== 'error') {
      const wasTransferring = outgoingTransferInFlight || incomingTransferInFlight
      outgoingTransferInFlight = false
      incomingTransferInFlight = false

      const canTreatAsCompleted = !wasTransferring && !!syncState && (
        (syncState.localDataApplied || syncState.remoteHadNoData) &&
        (syncState.remoteAppliedLocalData || syncState.localHadNoData)
      )

      if (canTreatAsCompleted) {
        update({
          state: 'completed',
          lastSuccessAt: new Date().toISOString(),
          message: syncState?.localDataApplied
            ? 'Sincronització completada. L’altre dispositiu ha tancat la sessió després d’aplicar els canvis.'
            : 'Sincronització completada. L’altre dispositiu ha rebut i aplicat les dades abans de tancar la sessió.',
        })
        return
      }

      update({
        state: 'error',
        error: wasTransferring
          ? 'La connexió de sync s\'ha interromput durant la transferència'
          : 'La connexió amb l\'altre dispositiu s\'ha tancat',
        message: wasTransferring
          ? 'La connexió de sync s\'ha interromput mentre s\'enviaven o rebien dades. Caldrà tornar-ho a provar.'
          : 'La connexió amb l\'altre dispositiu s\'ha tancat abans de completar la sincronització.',
      })
    }
  }

  function handleStateChange(connState: ConnectionState) {
    if (connState === 'disconnected' && ['waiting-for-peer', 'connecting', 'initializing'].includes(status.state)) {
      failSession('S’ha perdut la connexió amb el servidor de senyalització. Crea una invitació nova.')
    }
  }

  // ─── Helpers ──────────────────────────────────────────────────────────

  async function loadLocalGroupExists(): Promise<boolean> {
    try {
      return (await reparteix.getGroup(groupId)) !== null
    } catch {
      return false
    }
  }

  async function buildEnvelope(): Promise<SyncEnvelopeV1 | null> {
    try {
      const group = await reparteix.getGroup(groupId)
      if (!group) return null

      const expenses = await reparteix.listExpenses(groupId)
      const payments = await reparteix.listPayments(groupId)

      return {
        version: 1,
        exportedAt: new Date().toISOString(),
        group,
        expenses,
        payments,
      }
    } catch {
      return null
    }
  }

  function buildReportSummary(report: SyncReport): string {
    const parts: string[] = []

    const totalCreated = report.created.groups + report.created.expenses + report.created.payments + report.created.members
    const totalUpdated = report.updated.groups + report.updated.expenses + report.updated.payments + report.updated.members
    const totalConflicts = report.conflicts.length

    if (totalCreated > 0) parts.push(`${totalCreated} element${totalCreated > 1 ? 's' : ''} creat${totalCreated > 1 ? 's' : ''}`)
    if (totalUpdated > 0) parts.push(`${totalUpdated} actualitzat${totalUpdated > 1 ? 's' : ''}`)
    if (totalConflicts > 0) parts.push(`${totalConflicts} conflicte${totalConflicts > 1 ? 's' : ''}`)

    if (parts.length === 0) return 'Sincronització completada. Les dades ja estaven al dia.'
    return `Sincronització completada: ${parts.join(', ')}.`
  }

  // ─── Public API ───────────────────────────────────────────────────────

  return {
    get status() {
      return status
    },

    subscribe(listener: SyncSessionListener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },

    /** Start as host: initialise peer and wait for a remote peer to connect. */
    async startAsHost(): Promise<string> {
      startInvitation('host')
      update({
        state: 'initializing',
        lastAttemptAt: new Date().toISOString(),
        error: null,
        message: 'Connectant al servidor de senyalització…',
      })

      try {
        hadLocalGroupAtSessionStart = await loadLocalGroupExists()
        if (disposed || isSyncInvitationExpired(invitation)) throw new Error('Sync session cancelled')
        const peerId = await peerManager.init(roomPeerId)
        if (disposed || isSyncInvitationExpired(invitation)) throw new Error(expiredError)
        update({
          state: 'waiting-for-peer',
          peerId,
          message: 'Esperant que l\'altre dispositiu es connecti…',
        })
        return peerId
      } catch (err) {
        const msg = err instanceof Error ? friendlyError(err) : 'Error inicialitzant'
        failSession(isSyncInvitationExpired(invitation) ? expiredError : msg)
        throw err
      }
    },

    /** Start as guest: connect to the host peer and begin sync. */
    async joinSession(): Promise<void> {
      startInvitation('guest')
      update({
        state: 'initializing',
        lastAttemptAt: new Date().toISOString(),
        error: null,
        message: 'Connectant al servidor de senyalització…',
      })

      try {
        hadLocalGroupAtSessionStart = await loadLocalGroupExists()
        if (disposed || isSyncInvitationExpired(invitation)) throw new Error('Sync session cancelled')
        await peerManager.init()
        if (disposed || isSyncInvitationExpired(invitation)) throw new Error(expiredError)
        update({
          state: 'connecting',
          peerId: peerManager.peerId,
          message: 'Connectant amb el peer…',
        })

        await peerManager.connectTo(roomPeerId)
        // The rest is handled by onPeerConnected → handlePeerConnected
      } catch (err) {
        const msg = err instanceof Error ? friendlyError(err) : 'Error connectant'
        failSession(isSyncInvitationExpired(invitation) ? expiredError : msg)
        throw err
      }
    },

    /** Clean up all resources. */
    destroy() {
      disposed = true
      clearTimeout(transferTimer)
      clearTimeout(expiryTimer)
      for (const conn of pendingPairs.keys()) clearPair(conn)
      authenticated = null
      hadLocalGroupAtSessionStart = null
      incomingPayloadChunks.clear()
      peerSyncState.clear()
      peerManager.destroy()
      listeners.clear()
    },
  }
}
