import { afterEach, describe, expect, it, vi } from 'vitest'
import { observeIce } from './ice-diagnostics'

function setup() {
  vi.useFakeTimers()
  const report = new Map<string, unknown>([
    ['local-id', { type: 'local-candidate', candidateType: 'host', address: '10.0.0.2' }],
    ['remote-id', { type: 'remote-candidate', candidateType: 'srflx', address: '203.0.113.1' }],
    ['pair-id', {
      type: 'candidate-pair', state: 'in-progress',
      localCandidateId: 'local-id', remoteCandidateId: 'remote-id',
      requestsSent: 7, requestsReceived: 0, responsesReceived: 3,
    }],
  ])
  const pc = Object.assign(new EventTarget(), {
    localDescription: { type: 'answer', sdp: 'a=ice-pwd:secret\r\na=candidate:1 1 udp 1 random.local 54321 typ host\r\n' },
    remoteDescription: { type: 'offer', sdp: 'a=candidate:2 1 udp 2 10.0.0.3 55555 typ host\na=candidate:3 1 udp 3 fd00::1 55556 typ host' },
    iceConnectionState: 'checking',
    connectionState: 'connecting',
    getStats: vi.fn().mockResolvedValue(report),
  })
  const publish = vi.fn<(summary: string) => void>()
  const start = () => observeIce(pc as unknown as RTCPeerConnection, 2500, publish)
  return { pc, publish, start }
}

afterEach(() => vi.useRealTimers())

describe('ICE diagnostics', () => {
  it('only includes categories, error codes and counters, distinguishing zero and missing data', async () => {
    const { pc, publish, start } = setup()
    const stop = start()
    await vi.advanceTimersByTimeAsync(0)
    pc.dispatchEvent(Object.assign(new Event('icecandidateerror'), { errorCode: 701, errorText: 'private error' }))
    const text = publish.mock.lastCall![0]
    expect(text).toContain('Resposta')
    expect(text).toContain('Candidats locals · mDNS')
    expect(text).toContain('Candidats remots · IPv4, IPv6')
    expect(text).toContain('Errors ICE · 701')
    expect(text).toContain('host → srflx · in-progress')
    expect(text).toContain('Peticions ↑7 ↓0 · Respostes ↑— ↓3')
    expect(text).not.toMatch(/secret|random|\.local|54321|5555|10\.0\.|203\.0\.|fd00|private error|-id/)
    stop()
  })

  it('keeps the previous counts through empty or rejected reports and stops at the deadline', async () => {
    const { pc, publish, start } = setup()
    start()
    await vi.advanceTimersByTimeAsync(0)
    pc.getStats.mockResolvedValueOnce(new Map()).mockRejectedValueOnce(new Error('closed'))
    pc.iceConnectionState = 'failed'
    await vi.advanceTimersByTimeAsync(5000)
    expect(pc.getStats).toHaveBeenCalledTimes(3)
    expect(publish.mock.lastCall![0]).toContain('ICE failed')
    expect(publish.mock.lastCall![0]).toContain('Peticions ↑7 ↓0')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('ignores late reports and events after teardown', async () => {
    const { pc, publish, start } = setup()
    const stop = start()
    stop()
    pc.dispatchEvent(new Event('connectionstatechange'))
    await vi.advanceTimersByTimeAsync(3000)
    expect(publish).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })
})
