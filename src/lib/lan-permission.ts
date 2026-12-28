export type LanPermissionResult = 'granted' | 'denied' | 'unavailable'

/** Chromium may expose more local ICE candidates when the site has microphone permission.
 * Only call from a user action, never from automatic sync or retries.
 */
export async function requestLanPermission(): Promise<LanPermissionResult> {
  if (!navigator.mediaDevices?.getUserMedia) return 'unavailable'

  try {
    const permission = await navigator.permissions?.query({ name: 'microphone' })
    if (permission?.state === 'granted' || permission?.state === 'denied') return permission.state
  } catch {
    // Some browsers support capture but cannot query microphone permission.
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    // Release every track immediately, even if the UI has already unmounted.
    for (const track of stream.getTracks()) track.stop()
    return 'granted'
  } catch (error) {
    return error instanceof DOMException && error.name === 'NotAllowedError' ? 'denied' : 'unavailable'
  }
}
