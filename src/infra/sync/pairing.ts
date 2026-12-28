import type { SyncInvitation } from './invitation'

export type PairingTranscript = {
  guestNonce: string
  hostNonce: string
  hostFingerprint: string
  guestFingerprint: string
}

type PairingRole = 'host' | 'guest'

const PROOF_PURPOSE = 'reparteix:sync-pairing-proof'
const PROOF_VERSION = 1
const encoder = new TextEncoder()
const keyInfo = encoder.encode(JSON.stringify([PROOF_PURPOSE, PROOF_VERSION, 'hmac-sha-256-key']))

function encodeHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function decodeHex32(value: string): Uint8Array<ArrayBuffer> {
  if (typeof value !== 'string' || value.length !== 64 || !/^[0-9a-f]{64}$/.test(value)) {
    throw new Error('Expected 32 bytes in lowercase hexadecimal')
  }

  return Uint8Array.from({ length: 32 }, (_, i) => Number.parseInt(value.slice(2 * i, 2 * i + 2), 16))
}

export function createPairingNonce(): string {
  return encodeHex(globalThis.crypto.getRandomValues(new Uint8Array(32)))
}

function encodeTranscript(
  invitation: SyncInvitation,
  groupId: string,
  transcript: PairingTranscript,
  role: PairingRole,
): Uint8Array<ArrayBuffer> {
  const { sessionId, expiresAt, transport } = invitation
  const { guestNonce, hostNonce, hostFingerprint, guestFingerprint } = transcript
  const fields = [sessionId, guestNonce, hostNonce, hostFingerprint, guestFingerprint, groupId]

  if (
    (role !== 'host' && role !== 'guest') ||
    fields.some((field) => typeof field !== 'string') ||
    !Number.isSafeInteger(expiresAt) ||
    (transport !== 'direct' && transport !== 'relay-test')
  ) {
    throw new Error('Invalid pairing transcript')
  }

  // A fixed-order array binds field boundaries, including quotes and separators in values.
  return encoder.encode(JSON.stringify([PROOF_PURPOSE, PROOF_VERSION, role, ...fields, expiresAt, transport]))
}

async function derivePairingKey(
  subtle: SubtleCrypto,
  { secret, sessionId }: SyncInvitation,
): Promise<CryptoKey> {
  const material = await subtle.importKey('raw', decodeHex32(secret), 'HKDF', false, ['deriveKey'])
  return subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: encoder.encode(sessionId), info: keyInfo },
    material,
    { name: 'HMAC', hash: 'SHA-256', length: 256 },
    false,
    ['sign', 'verify'],
  )
}

export async function signPairingProof(
  invitation: SyncInvitation,
  groupId: string,
  transcript: PairingTranscript,
  role: PairingRole,
): Promise<string> {
  const subtle = globalThis.crypto.subtle
  const data = encodeTranscript(invitation, groupId, transcript, role)
  const key = await derivePairingKey(subtle, invitation)
  return encodeHex(new Uint8Array(await subtle.sign('HMAC', key, data)))
}

export async function verifyPairingProof(
  invitation: SyncInvitation,
  groupId: string,
  transcript: PairingTranscript,
  role: PairingRole,
  proof: string,
): Promise<boolean> {
  try {
    const signature = decodeHex32(proof)
    const subtle = globalThis.crypto.subtle
    const data = encodeTranscript(invitation, groupId, transcript, role)
    const key = await derivePairingKey(subtle, invitation)
    return await subtle.verify('HMAC', key, signature, data)
  } catch {
    return false
  }
}
