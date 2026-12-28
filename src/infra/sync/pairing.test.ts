import { describe, expect, it, vi } from 'vitest'
import type { SyncInvitation } from './invitation'
import { createPairingNonce, signPairingProof, verifyPairingProof } from './pairing'
import type { PairingTranscript } from './pairing'

const invitation: SyncInvitation = {
  sessionId: 'session-one',
  secret: 'a1'.repeat(32),
  expiresAt: 1_850_000_000_000,
  transport: 'direct',
}

const groupId = 'group-one'
const transcript: PairingTranscript = {
  guestNonce: '21'.repeat(32),
  hostNonce: '13'.repeat(32),
  hostFingerprint: 'sha-256 01:23:45',
  guestFingerprint: 'sha-256 67:89:AB',
}

describe('pairing proofs', () => {
  it('creates fresh 32-byte lowercase hex nonces', () => {
    const first = createPairingNonce()
    const second = createPairingNonce()
    expect(first).toMatch(/^[0-9a-f]{64}$/)
    expect(second).toMatch(/^[0-9a-f]{64}$/)
    expect(second).not.toBe(first)
  })

  it('round-trips both roles without accepting the other role’s proof', async () => {
    const hostProof = await signPairingProof(invitation, groupId, transcript, 'host')
    const guestProof = await signPairingProof(invitation, groupId, transcript, 'guest')
    expect(hostProof).toMatch(/^[0-9a-f]{64}$/)
    expect(guestProof).toMatch(/^[0-9a-f]{64}$/)
    expect(hostProof).not.toBe(guestProof)
    await expect(verifyPairingProof(invitation, groupId, transcript, 'host', hostProof)).resolves.toBe(true)
    await expect(verifyPairingProof(invitation, groupId, transcript, 'guest', guestProof)).resolves.toBe(true)
    await expect(verifyPairingProof(invitation, groupId, transcript, 'host', guestProof)).resolves.toBe(false)
    await expect(verifyPairingProof(invitation, groupId, transcript, 'guest', hostProof)).resolves.toBe(false)
  })

  it.each([
    ['secret', 'a2'.repeat(32)],
    ['sessionId', 'session-two'],
    ['expiresAt', invitation.expiresAt + 1],
    ['transport', 'relay-test'],
  ] as const)('rejects a proof after changing invitation %s', async (field, value) => {
    const proof = await signPairingProof(invitation, groupId, transcript, 'host')
    await expect(verifyPairingProof({ ...invitation, [field]: value }, groupId, transcript, 'host', proof))
      .resolves.toBe(false)
  })

  it.each([
    ['guestNonce', '22'.repeat(32)],
    ['hostNonce', '14'.repeat(32)],
    ['hostFingerprint', 'sha-256 01:23:46'],
    ['guestFingerprint', 'sha-256 67:89:AC'],
  ] as const)('rejects a proof after changing transcript %s', async (field, value) => {
    const proof = await signPairingProof(invitation, groupId, transcript, 'host')
    await expect(verifyPairingProof(invitation, groupId, { ...transcript, [field]: value }, 'host', proof))
      .resolves.toBe(false)
  })

  it('rejects a proof for another group', async () => {
    const proof = await signPairingProof(invitation, groupId, transcript, 'host')
    await expect(verifyPairingProof(invitation, 'group-two', transcript, 'host', proof)).resolves.toBe(false)
  })

  it('binds field boundaries even when strings contain delimiters', async () => {
    const original = { ...transcript, hostFingerprint: 'a:b', guestFingerprint: 'c' }
    const changed = { ...transcript, hostFingerprint: 'a', guestFingerprint: 'b:c' }
    const proof = await signPairingProof(invitation, groupId, original, 'host')
    await expect(verifyPairingProof(invitation, groupId, changed, 'host', proof)).resolves.toBe(false)
  })

  it('accepts only the exact lowercase hex proof', async () => {
    const proof = await signPairingProof(invitation, groupId, transcript, 'host')
    const base64 = btoa(proof.replace(/../g, (pair) => String.fromCharCode(Number.parseInt(pair, 16))))
    const invalid = [
      '',
      proof.slice(1),
      proof + '0',
      proof.toUpperCase(),
      '0x' + proof,
      ' ' + proof,
      proof + '\n',
      'g' + proof.slice(1),
      base64,
      (proof.startsWith('0') ? '1' : '0') + proof.slice(1),
    ]

    await expect(verifyPairingProof(invitation, groupId, transcript, 'host', proof)).resolves.toBe(true)
    for (const candidate of invalid) {
      await expect(verifyPairingProof(invitation, groupId, transcript, 'host', candidate)).resolves.toBe(false)
    }
  })

  it('fails closed with an invalid invitation secret', async () => {
    const proof = await signPairingProof(invitation, groupId, transcript, 'host')
    const malformed = { ...invitation, secret: invitation.secret.toUpperCase() }
    await expect(verifyPairingProof(malformed, groupId, transcript, 'host', proof)).resolves.toBe(false)
  })

  it('fails closed if WebCrypto rejects verification', async () => {
    const proof = await signPairingProof(invitation, groupId, transcript, 'host')
    const verify = vi.spyOn(globalThis.crypto.subtle, 'verify').mockRejectedValueOnce(new Error('Unavailable'))
    try {
      await expect(verifyPairingProof(invitation, groupId, transcript, 'host', proof)).resolves.toBe(false)
      expect(verify).toHaveBeenCalledOnce()
    } finally {
      verify.mockRestore()
    }
  })
})
