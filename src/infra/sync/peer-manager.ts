/**
 * PeerJS-based WebRTC peer connection manager.
 *
 * This module abstracts PeerJS to provide a clean interface for:
 * - Creating and managing a local peer identity
 * - Connecting to remote peers
 * - Sending/receiving typed sync protocol messages
 * - Handling connection lifecycle events
 *
 * NOTE: This module requires the `peerjs` library and browser WebRTC APIs.
 * It is designed for browser environments only and is not testable in Node.js.
 */

import { observeIce } from './ice-diagnostics'
import type { SyncConfig } from './config'
import type { SyncMessage } from './protocol'
import { decodeMessage } from './protocol'

// ─── Minimal PeerJS type interfaces ─────────────────────────────────────────

/** Minimal interface for PeerJS DataConnection. */
interface PeerDataConnection {
  readonly peerConnection?: RTCPeerConnection
  readonly peer: string
  readonly open: boolean
  send(data: unknown): void
  close(): void
  on(event: 'open', callback: () => void): void
  on(event: 'data', callback: (data: unknown) => void): void
  on(event: 'close', callback: () => void): void
  on(event: 'error', callback: (err: Error) => void): void
}

/** Minimal interface for PeerJS Peer. */
interface PeerInstance {
  connect(id: string, options?: { reliable?: boolean; serialization?: string }): PeerDataConnection
  on(event: 'open', callback: (id: string) => void): void
  on(event: 'connection', callback: (conn: PeerDataConnection) => void): void
  on(event: 'error', callback: (err: Error) => void): void
  on(event: 'disconnected', callback: () => void): void
  destroy(): void
}

// ─── Types ──────────────────────────────────────────────────────────────────

export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error'

export interface PeerConnection {
  peerId: string
  state: ConnectionState
  send: (message: SyncMessage) => void
  close: () => void
}

export type MessageHandler = (peerId: string, message: SyncMessage) => void
export type ConnectionHandler = (connection: PeerConnection) => void
export type ErrorHandler = (error: Error) => void
export type StateChangeHandler = (state: ConnectionState) => void

export interface PeerManagerEvents {
  onDiagnostics?: (summary: string) => void
  onMessage?: MessageHandler
  onPeerConnected?: ConnectionHandler
  onPeerDisconnected?: (peerId: string) => void
  onError?: ErrorHandler
  onStateChange?: StateChangeHandler
}

export interface PeerManagerOptions {
  config: SyncConfig
  events: PeerManagerEvents
}

// ─── PeerManager ────────────────────────────────────────────────────────────

/**
 * Manages WebRTC peer connections via PeerJS.
 *
 * Usage:
 * ```ts
 * const manager = createPeerManager({
 *   config: createSyncConfig(),
 *   events: {
 *     onMessage: (peerId, msg) => console.log(peerId, msg),
 *     onPeerConnected: (conn) => console.log('connected', conn.peerId),
 *   },
 * })
 *
 * await manager.init()
 * const conn = await manager.connectTo('remote-peer-id')
 * conn.send(createHelloMessage(manager.peerId!, ['group-1']))
 * ```
 */
export function createPeerManager(options: PeerManagerOptions) {
  const { config, events } = options
  const connections = new Map<string, PeerConnection>()

  // PeerJS Peer instance — lazily initialised in init()
  let peer: PeerInstance | null = null
  let stopDiagnostics: (() => void) | undefined
  let localPeerId: string | null = null
  let state: ConnectionState = 'disconnected'
  // Reject callback for the current connectTo() promise — allows Peer-level
  // errors (e.g. peer-unavailable) to propagate to the connection attempt.
  // Note: only one connectTo() is active at a time per sync session design.
  let cancelInit: ((err: Error) => void) | null = null
  const pendingChannels = new Set<PeerConnection>()
  let pendingConnectReject: ((err: Error) => void) | null = null

  function setState(newState: ConnectionState) {
    state = newState
    events.onStateChange?.(newState)
  }

  function wrapConnection(dataConn: PeerDataConnection, remotePeerId: string): PeerConnection {
    let active = true
    // Keep only the latest attempt, including inbound channels that never open.
    stopDiagnostics?.()
    const stop = dataConn.peerConnection && events.onDiagnostics
      ? observeIce(dataConn.peerConnection, config.connectionTimeoutMs, events.onDiagnostics)
      : undefined
    stopDiagnostics = stop
    const connection: PeerConnection = {
      peerId: remotePeerId,
      state: 'connecting',
      send: (message: SyncMessage) => {
        if (active && dataConn.open) {
          // With serialization: 'json', PeerJS handles JSON.stringify/parse
          // and message chunking for large payloads.
          dataConn.send(message)
        }
      },
      close: () => {
        stop?.()
        active = false
        pendingChannels.delete(connection)
        if (connections.get(remotePeerId) === connection) connections.delete(remotePeerId)
        connection.state = 'disconnected'
        dataConn.close()
      },
    }

    pendingChannels.add(connection)
    dataConn.on('open', () => {
      if (!active) return
      pendingChannels.delete(connection)
      connection.state = 'connected'
      connections.set(remotePeerId, connection)
      events.onPeerConnected?.(connection)
    })

    dataConn.on('data', (raw: unknown) => {
      // PeerJS with serialization: 'json' delivers parsed objects.
      // Validate with Zod for safety.
      if (!active) return
      const message = decodeMessage(raw)
      if (message) {
        events.onMessage?.(remotePeerId, message)
      }
    })

    dataConn.on('close', () => {
      if (!active) return
      stop?.()
      const wasOpen = connection.state === 'connected'
      active = false
      pendingChannels.delete(connection)
      connection.state = 'disconnected'
      if (connections.get(remotePeerId) === connection) connections.delete(remotePeerId)
      if (wasOpen) events.onPeerDisconnected?.(remotePeerId)
    })

    dataConn.on('error', (err: Error) => {
      if (!active) return
      connection.close()
      events.onError?.(err)
    })

    return connection
  }

  return {
    /** The local peer ID assigned by the PeerJS server. Available after init(). */
    get peerId(): string | null {
      return localPeerId
    },

    /** Current connection state of the local peer. */
    get state(): ConnectionState {
      return state
    },

    /** All active peer connections. */
    get connections(): ReadonlyMap<string, PeerConnection> {
      return connections
    },

    /**
     * Initialise the PeerJS peer and register with the signaling server.
     * Resolves with the assigned peer ID.
     */
    async init(customPeerId?: string): Promise<string> {
      this.destroy()
      setState('connecting')
      const result = new Promise<string>((resolve, reject) => {
        const finish = () => {
          clearTimeout(timeout)
          cancelInit = null
        }
        const fail = (err: Error) => {
          finish()
          reject(err)
        }
        const timeout = setTimeout(() => {
          fail(new Error('PeerJS connection timeout'))
          this.destroy()
        }, config.connectionTimeoutMs)
        cancelInit = fail

        void import('peerjs').then(({ Peer }) => {
          if (cancelInit !== fail) return
          peer = new Peer(customPeerId ?? '', {
            host: config.peerJs.host,
            port: config.peerJs.port,
            path: config.peerJs.path,
            secure: config.peerJs.secure,
            config: {
              iceServers: config.iceServers,
            },
          }) as unknown as PeerInstance

          const instance = peer
          peer.on('open', (id: string) => {
            if (peer !== instance || cancelInit !== fail) return
            finish()
            localPeerId = id
            setState('connected')
            resolve(id)
          })

          peer.on('connection', (dataConn: PeerDataConnection) => {
            if (peer === instance) wrapConnection(dataConn, dataConn.peer)
          })

          peer.on('error', (err: Error) => {
            if (peer !== instance) return
            if (cancelInit === fail) fail(err)
            setState('error')
            events.onError?.(err)
            // If there's a pending connectTo() promise, reject it too so it
            // doesn't hang until its own timeout fires.
            if (pendingConnectReject) {
              pendingConnectReject(err)
              pendingConnectReject = null
            }
          })

          peer.on('disconnected', () => {
            if (peer === instance) setState('disconnected')
          })
        }).catch((err: Error) => { if (cancelInit === fail) fail(err) })
      })
      return result
    },

    /** Connect to a remote peer by their peer ID. */
    async connectTo(remotePeerId: string): Promise<PeerConnection> {
      if (!peer) throw new Error('PeerManager not initialised. Call init() first.')

      if (pendingConnectReject) throw new Error('A connection attempt is already in progress')
      const existing = connections.get(remotePeerId)
      if (existing?.state === 'connected') return existing

      const dataConn = peer.connect(remotePeerId, {
        reliable: true,
        // PeerJS v1.x: 'json' enables built-in message chunking for large
        // payloads and handles JSON.stringify/parse automatically.
        serialization: 'json',
      })

      const connection = wrapConnection(dataConn, remotePeerId)

      return new Promise<PeerConnection>((resolve, reject) => {
        const timeout = setTimeout(() => {
          fail(new Error('WebRTC data channel timed out'))
        }, config.connectionTimeoutMs)

        // Register so Peer-level errors (e.g. peer-unavailable) reject this promise.
        const fail = (err: Error) => {
          if (pendingConnectReject !== fail) return
          clearTimeout(timeout)
          pendingConnectReject = null
          connection.close()
          reject(err)
        }
        pendingConnectReject = fail

        dataConn.on('open', () => {
          if (connection.state !== 'connected' || pendingConnectReject !== fail) return
          clearTimeout(timeout)
          pendingConnectReject = null
          resolve(connection)
        })

        dataConn.on('error', (err: Error) => fail(err))
        dataConn.on('close', () => {
          fail(new Error('WebRTC data channel closed'))
        })
      })
    },

    /** Disconnect from all peers and destroy the local peer. */
    destroy() {
      stopDiagnostics?.()
      stopDiagnostics = undefined
      const instance = peer
      peer = null
      localPeerId = null
      const error = new Error('Sync session cancelled')
      cancelInit?.(error)
      pendingConnectReject?.(error)
      for (const conn of [...pendingChannels, ...connections.values()]) conn.close()
      instance?.destroy()
      state = 'disconnected'
    },
  }
}
