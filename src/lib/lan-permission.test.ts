import { afterEach, describe, expect, it, vi } from 'vitest'
import { requestLanPermission } from './lan-permission'

function setup(state: PermissionState = 'prompt') {
  const tracks = [{ stop: vi.fn() }, { stop: vi.fn() }]
  const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => tracks })
  const query = vi.fn().mockResolvedValue({ state })
  vi.stubGlobal('navigator', { permissions: { query }, mediaDevices: { getUserMedia } })
  return { getUserMedia, query, tracks }
}

describe('requestLanPermission', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('requests audio only and stops all tracks before returning', async () => {
    const { getUserMedia, query, tracks } = setup()
    expect(await requestLanPermission()).toBe('granted')
    expect(query).toHaveBeenCalledWith({ name: 'microphone' })
    expect(getUserMedia).toHaveBeenCalledExactlyOnceWith({ audio: true })
    for (const track of tracks) expect(track.stop).toHaveBeenCalledOnce()
  })

  it.each(['granted', 'denied'] as const)('avoids capture when permission is %s', async (state) => {
    const { getUserMedia } = setup(state)
    expect(await requestLanPermission()).toBe(state)
    expect(getUserMedia).not.toHaveBeenCalled()
  })

  it('handles browsers without microphone permission queries', async () => {
    const { query, tracks } = setup()
    query.mockRejectedValue(new TypeError())
    expect(await requestLanPermission()).toBe('granted')
    for (const track of tracks) expect(track.stop).toHaveBeenCalledOnce()
  })

  it('reports a rejected prompt without retrying', async () => {
    const { getUserMedia } = setup()
    getUserMedia.mockRejectedValue(new DOMException('Denied', 'NotAllowedError'))
    expect(await requestLanPermission()).toBe('denied')
    expect(getUserMedia).toHaveBeenCalledOnce()
  })

  it('handles missing devices and unsupported capture', async () => {
    const { getUserMedia } = setup()
    getUserMedia.mockRejectedValue(new DOMException('No microphone', 'NotFoundError'))
    expect(await requestLanPermission()).toBe('unavailable')
    vi.stubGlobal('navigator', {})
    expect(await requestLanPermission()).toBe('unavailable')
  })
})
