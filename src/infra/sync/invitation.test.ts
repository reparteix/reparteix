import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildSyncInvitationUrl, createSyncInvitation, isSyncInvitationExpired, parseSyncInvitation } from './invitation'

function fragmentParams(href: string) {
  return new URLSearchParams(new URL(href).hash.split('?')[1])
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('sync invitations', () => {
  it('uses independent random values, a short lifetime, and a fragment-only URL', () => {
    const invite = createSyncInvitation()
    const other = createSyncInvitation()
    expect(invite.secret).toMatch(/^[a-f0-9]{64}$/)
    expect(invite.sessionId).toMatch(/^[a-f0-9]{32}$/)
    expect(other.secret).not.toBe(invite.secret)
    expect(other.sessionId).not.toBe(invite.sessionId)
    const href = buildSyncInvitationUrl('group', invite, 'https://staging.example/pr-42/?prior=1')
    expect(new URL(href)).toMatchObject({ origin: 'https://staging.example', pathname: '/pr-42/', search: '' })
    expect(parseSyncInvitation(fragmentParams(href))).toEqual({ groupId: 'group', invitation: invite })
  })

  it('expires and refuses previous-format and ambiguous links', () => {
    vi.useFakeTimers()
    const invite = createSyncInvitation()
    expect(isSyncInvitationExpired(invite)).toBe(false)
    vi.setSystemTime(invite.expiresAt)
    expect(isSyncInvitationExpired(invite)).toBe(true)
    expect(parseSyncInvitation(new URLSearchParams({g: 'group', k: 'reusable-value'}))).toBeNull()
    const params = fragmentParams(buildSyncInvitationUrl('group', invite, 'https://example.test/'))
    params.append('v', '2')
    expect(parseSyncInvitation(params)).toBeNull()
  })

  it('refuses relay from an invitation unless the build explicitly enables the test', () => {
    vi.stubEnv('VITE_ENABLE_PEERJS_TURN_TEST', 'true')
    const href = buildSyncInvitationUrl('group', createSyncInvitation('relay-test'), 'https://example.test/')
    expect(parseSyncInvitation(fragmentParams(href))?.invitation.transport).toBe('relay-test')
    vi.stubEnv('VITE_ENABLE_PEERJS_TURN_TEST', 'false')
    expect(() => createSyncInvitation('relay-test')).toThrow()
    expect(parseSyncInvitation(fragmentParams(href))).toBeNull()
  })
})
