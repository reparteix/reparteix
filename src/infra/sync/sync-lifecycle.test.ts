import { EventEmitter } from 'node:events'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPeerManager } from './peer-manager'
import { createSyncConfig } from './config'
import { createSyncSession } from './sync-session'
import { createRequestSyncMessage, createSyncAckMessage } from './protocol'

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

  it('flags a direct channel timeout when joining from a link', async () => {
    const session = createSyncSession('group', 'phrase', { connectionTimeoutMs: 20 })
    await expect(session.joinSession()).rejects.toThrow('timed out')
    expect(session.status.directConnectionFailed).toBe(true)
    session.destroy()
  })

  it.each([
    { error: 'closed', directConnectionFailed: true },
    { error: 'peer-unavailable', directConnectionFailed: false },
  ])('distinguishes a channel failure from signaling errors ($error)', async ({ error, directConnectionFailed }) => {
    const session = createSyncSession('group', 'phrase')
    const previous = FakePeer.instance
    const joining = session.joinSession()
    await vi.waitFor(() => {
      expect(FakePeer.instance).not.toBe(previous)
      expect(FakePeer.instance.connect).toHaveBeenCalled()
    })
    if (error === 'closed') FakePeer.instance.channel.close()
    else FakePeer.instance.emit('error', new Error(error))
    await expect(joining).rejects.toThrow(error)
    expect(session.status.directConnectionFailed).toBe(directConnectionFailed)
    session.destroy()
  })

  it('invalidates an advertised host session when signaling disconnects', async () => {
    const session = createSyncSession('group', 'phrase')
    await session.startAsHost()
    expect(session.status.state).toBe('waiting-for-peer')
    const peer = FakePeer.instance
    peer.emit('disconnected')
    expect(session.status.state).toBe('error')
    expect(session.status.peerId).toBeNull()
    expect(session.status.directConnectionFailed).toBe(false)
    expect(peer.destroy).toHaveBeenCalledOnce()
    session.destroy()
  })

  it('closes channels that stop making transfer progress', async () => {
    const session = createSyncSession('group', 'phrase', { transferIdleTimeoutMs: 50 })
    await session.startAsHost()
    vi.useFakeTimers()
    const channel = FakePeer.instance.incoming('guest')
    await vi.advanceTimersByTimeAsync(30)
    channel.emit('data', createRequestSyncMessage('group'))
    await vi.advanceTimersByTimeAsync(30)
    expect(session.status.state).toBe('syncing')
    await vi.advanceTimersByTimeAsync(20)
    expect(session.status.state).toBe('error')
    expect(session.status.directConnectionFailed).toBe(false)
    expect(channel.close).toHaveBeenCalledOnce()
    session.destroy()
  })

  it('uses the actual sender of a confirmation when two guests are connected', async () => {
    const session = createSyncSession('group', 'phrase')
    await session.startAsHost()
    const peer = FakePeer.instance
    const a = peer.incoming('guest-a')
    peer.incoming('guest-b')
    a.emit('data', createRequestSyncMessage('group'))
    a.emit('data', createSyncAckMessage('other-group', 'no-data'))
    expect(session.status.state).toBe('syncing')
    a.emit('data', createSyncAckMessage('group', 'no-data'))
    expect(session.status.state).toBe('completed')
    session.destroy()
  })
})
