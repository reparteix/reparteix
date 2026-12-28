import { afterEach, describe, expect, it, vi } from 'vitest'
import { observeIce } from './ice-diagnostics'

function setup() {
  vi.useFakeTimers()
  const report = new Map<string, unknown>([
    ['local-id', { type: 'local-candidate', candidateType: 'host', address: '10.0.0.2', port: 43210, protocol: 'udp', priority: 123 }],
    ['remote-id', { type: 'remote-candidate', candidateType: 'srflx', ip: '203.0.113.1', port: 34567, protocol: 'udp', priority: 98 }],
    ['pair-id', {
      type: 'candidate-pair', state: 'in-progress', priority: 1000,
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
  return { pc, publish, start, report }
}

afterEach(() => vi.useRealTimers())

describe('ICE diagnostics', () => {
  it('shows announced endpoints and the actual endpoints of each pair without raw SDP or credentials', async () => {
    const { pc, publish, start } = setup()
    const stop = start()
    await vi.advanceTimersByTimeAsync(0)
    pc.dispatchEvent(Object.assign(new Event('icecandidateerror'), { errorCode: 701, errorText: 'private error' }))
    const text = publish.mock.lastCall![0]
    expect(text).toContain('Resposta')
    expect(text).toContain('host UDP random.local:54321 · prioritat 1')
    expect(text).toContain('host UDP 10.0.0.3:55555 · prioritat 2')
    expect(text).toContain('host UDP [fd00::1]:55556 · prioritat 3')
    expect(text).toContain('Errors ICE · 701')
    expect(text).toContain('Parell · in-progress · prioritat 1000')
    expect(text).toContain('Local · host UDP 10.0.0.2:43210 · prioritat 123')
    expect(text).toContain('Remot · srflx UDP 203.0.113.1:34567 · prioritat 98')
    expect(text).toContain('Peticions ↑7 ↓0 · Respostes ↑— ↓3')
    expect(text).not.toMatch(/secret|ice-pwd|candidate:|private error|-id/)
    stop()
  })

  it('distinguishes multiple host pairs and keeps hidden addresses unknown', async () => {
    const { pc, publish, start, report } = setup()
    report.set('hidden', { candidateType: 'host', protocol: 'tcp', port: 50001 })
    report.set('ipv6', { candidateType: 'host', address: 'fd00::2', port: 50002, protocol: 'tcp' })
    report.set('another-pair', {
      type: 'candidate-pair', state: 'succeeded', localCandidateId: 'hidden', remoteCandidateId: 'ipv6',
    })
    pc.localDescription.sdp = 'a=candidate:4 1 tcp 4 192.0.2.1 50000 typ host tcptype passive ufrag secret'
    const stop = start()
    await vi.advanceTimersByTimeAsync(0)
    const text = publish.mock.lastCall![0]
    expect(text).toContain('host TCP 192.0.2.1:50000')
    expect(text).toContain('Local · host TCP —:50001')
    expect(text).toContain('Remot · host TCP [fd00::2]:50002')
    expect(text).toContain('Local · host UDP 10.0.0.2:43210')
    expect(text).not.toMatch(/ufrag|secret|another-pair/)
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
