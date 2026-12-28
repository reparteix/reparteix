import { EventEmitter } from 'node:events'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPeerManager } from './peer-manager'
import { createSyncConfig } from './config'
import { createSyncSession } from './sync-session'
import { createHelloMessage, createRequestSyncMessage, createSyncAckMessage } from './protocol'
import { createSyncInvitation, type SyncInvitation } from './invitation'
import { signPairingProof } from './pairing'

const hostFingerprint = Array(32).fill('aa').join(':')
const guestFingerprint = Array(32).fill('bb').join(':')
const fingerprintSdp = (fingerprint: string) => ({ sdp: `a=fingerprint:sha-256 ${fingerprint}\r\n` })

vi.mock('peerjs', () => ({ Peer: FakePeer }))
vi.mock('../../sdk', () => ({ reparteix: { getGroup: async () => null } }))

class FakeChannel extends EventEmitter {
  open = false
  send = vi.fn()
  close = vi.fn(() => {
    this.open = false
    this.emit('close')
  })

  readonly peer: string
  readonly peerConnection = {
    localDescription: fingerprintSdp(hostFingerprint),
    remoteDescription: fingerprintSdp(guestFingerprint),
  }

  constructor(peer: string) {
    super()
    this.peer = peer
  }

  markOpen() {
    this.open = true
    this.emit('open')
  }
}

class FakePeer extends EventEmitter {
  static instance: FakePeer
  readonly channel = new FakeChannel('remote')
  readonly destroy = vi.fn()
  readonly connect = vi.fn(() => this.channel)

  constructor() {
    super()
    FakePeer.instance = this
    queueMicrotask(() => this.emit('open', 'local'))
  }

  incoming(id: string) {
    const channel = new FakeChannel(id)
    this.emit('connection', channel)
    channel.markOpen()
    return channel
  }
}

async function proveInvitation(channel: FakeChannel, invitation: SyncInvitation) {
  const guestNonce = 'a'.repeat(64)
  channel.emit('data', { type: 'pair-init', nonce: guestNonce })
  const challenge = await vi.waitFor(() => {
    const message = channel.send.mock.calls.find(([m]) => m.type === 'pair-challenge')?.[0]
    expect(message?.nonce).toBeTruthy()
    return message
  }, { interval: 1 })
  const proof = await signPairingProof(invitation, 'group', {
    guestNonce,
    hostNonce: challenge.nonce,
    hostFingerprint,
    guestFingerprint,
  }, 'guest')
  channel.emit('data', { type: 'pair-response', proof })
  await vi.waitFor(() => expect(channel.send).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'hello' }),
  ), { interval: 1 })
  channel.emit('data', createHelloMessage(channel.peer, ['group']))
}

afterEach(() => vi.useRealTimers())

describe('sync lifecycle', () => {
  it('closes a timed-out connection and ignores a late open', async () => {
    const onPeerConnected = vi.fn()
    const manager = createPeerManager({ config: createSyncConfig({ connectionTimeoutMs: 20 }), events: { onPeerConnected } })
    await manager.init()
    const channel = FakePeer.instance.channel
    await expect(manager.connectTo(channel.peer)).rejects.toThrow('timed out')
    expect(channel.close).toHaveBeenCalledOnce()
    channel.markOpen()
    expect(onPeerConnected).not.toHaveBeenCalled()
    expect(manager.connections.size).toBe(0)
    manager.destroy()
  })

  it('invalidates an advertised host session when signaling disconnects', async () => {
    const session = createSyncSession('group', createSyncInvitation())
    await session.startAsHost()
    expect(session.status.state).toBe('waiting-for-peer')
    const peer = FakePeer.instance
    peer.emit('disconnected')
    expect(session.status.state).toBe('error')
    expect(session.status.peerId).toBeNull()
    expect(peer.destroy).toHaveBeenCalledOnce()
    session.destroy()
  })

  it('closes authenticated channels that stop making transfer progress', async () => {
    vi.useFakeTimers()
    const invitation = createSyncInvitation()
    const session = createSyncSession('group', invitation, { transferIdleTimeoutMs: 1_000 })
    await session.startAsHost()
    const channel = FakePeer.instance.incoming('guest')
    await proveInvitation(channel, invitation)
    await vi.advanceTimersByTimeAsync(500)
    channel.emit('data', createRequestSyncMessage('group'))
    await vi.advanceTimersByTimeAsync(900)
    expect(session.status.state).toBe('syncing')
    await vi.advanceTimersByTimeAsync(100)
    expect(session.status.state).toBe('error')
    expect(channel.close).toHaveBeenCalledOnce()
    session.destroy()
  })

  it('allows only one authenticated guest and ignores confirmations for another group', async () => {
    const invitation = createSyncInvitation()
    const session = createSyncSession('group', invitation)
    await session.startAsHost()
    const peer = FakePeer.instance
    const a = peer.incoming('guest-a')
    const b = peer.incoming('guest-b')
    await proveInvitation(a, invitation)
    expect(b.close).toHaveBeenCalledOnce()
    expect(b.send).not.toHaveBeenCalled()
    const reused = peer.incoming('guest-reusing-invitation')
    expect(reused.close).toHaveBeenCalledOnce()

    a.emit('data', createRequestSyncMessage('group'))
    a.emit('data', createSyncAckMessage('other-group', 'no-data'))
    expect(session.status.state).toBe('syncing')
    a.emit('data', createSyncAckMessage('group', 'no-data'))
    expect(session.status.state).toBe('completed')
    session.destroy()
  })

  it('does not send group data or change host state on an unauthenticated request', async () => {
    const session = createSyncSession('group', createSyncInvitation())
    await session.startAsHost()
    const channel = FakePeer.instance.incoming('guest')
    channel.emit('data', createRequestSyncMessage('group'))
    expect(channel.send).not.toHaveBeenCalled()
    expect(channel.close).toHaveBeenCalledOnce()
    expect(session.status.state).toBe('waiting-for-peer')
    session.destroy()
  })

  it('invalidates an unclaimed invitation in the host when it expires', async () => {
    vi.useFakeTimers()
    const invitation = { ...createSyncInvitation(), expiresAt: Date.now() + 2_000 }
    const session = createSyncSession('group', invitation)
    await session.startAsHost()
    await vi.advanceTimersByTimeAsync(2_000)
    expect(session.status).toMatchObject({ state: 'error', peerId: null })
    expect(FakePeer.instance.destroy).toHaveBeenCalledOnce()
    session.destroy()
  })
})
