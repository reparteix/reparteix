/** The secret is shared out-of-band in a URL fragment, never through signaling. */
export interface SyncInvitation {
  sessionId: string
  secret: string
  expiresAt: number
  transport: 'direct' | 'relay-test'
}

export const SYNC_INVITATION_TTL_MS = 10 * 60 * 1000
const SESSION_ID = /^[0-9a-f]{32}$/
const SECRET = /^[0-9a-f]{64}$/

function randomHex(bytes: number): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), byte => byte.toString(16).padStart(2, '0')).join('')
}

export function isRelayTestEnabled(): boolean {
  // The PR-preview workflow opts in; the production build does not.
  return import.meta.env.VITE_ENABLE_PEERJS_TURN_TEST === 'true'
}

export function createSyncInvitation(transport: SyncInvitation['transport'] = 'direct'): SyncInvitation {
  if (transport === 'relay-test' && !isRelayTestEnabled()) throw new Error('Prova de relé no disponible.')
  return {
    sessionId: randomHex(16),
    secret: randomHex(32),
    expiresAt: Date.now() + SYNC_INVITATION_TTL_MS,
    transport,
  }
}

export function isSyncInvitationExpired(invitation: SyncInvitation): boolean {
  return invitation.expiresAt <= Date.now()
}

export function buildSyncInvitationUrl(groupId: string, invitation: SyncInvitation, href = window.location.href): string {
  const url = new URL(href)
  url.search = ''
  const params = new URLSearchParams({
    v: '2', g: groupId, i: invitation.sessionId, s: invitation.secret,
    e: String(invitation.expiresAt), t: invitation.transport,
  })
  url.hash = '/sync?' + params.toString()
  return url.href
}

export function parseSyncInvitation(params: URLSearchParams): { groupId: string; invitation: SyncInvitation } | null {
  if (params.size !== 6 || ['v', 'g', 'i', 's', 'e', 't'].some(key => params.getAll(key).length !== 1)) return null
  const groupId = params.get('g') ?? ''
  const sessionId = params.get('i') ?? ''
  const secret = params.get('s') ?? ''
  const expiry = params.get('e') ?? ''
  const expiresAt = Number(expiry)
  const transport = params.get('t')
  if (
    params.get('v') !== '2' || !/^[a-zA-Z0-9_-]{1,128}$/.test(groupId) ||
    !SESSION_ID.test(sessionId) || !SECRET.test(secret) ||
    !/^[1-9][0-9]{0,15}$/.test(expiry) || !Number.isSafeInteger(expiresAt) ||
    (transport !== 'direct' && (transport !== 'relay-test' || !isRelayTestEnabled()))
  ) return null
  return { groupId, invitation: { sessionId, secret, expiresAt, transport } }
}
