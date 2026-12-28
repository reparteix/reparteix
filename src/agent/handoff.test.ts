import { describe, expect, it } from 'vitest'
import { APP_IMPORT, MAX_LINK_LENGTH, envelopeFromBackup, linkForEncodedHandoff, prepareHandoff } from './handoff'

const draft = {
  name: 'Sopar',
  currency: 'EUR',
  members: ['Anna', 'Pau', 'Gina'],
  expenses: [{ description: 'Sopar', date: '2026-12-28', amount: 90, payer: 'Anna', participants: ['Anna', 'Pau', 'Gina'] }],
}

describe('chat handoff', () => {
  it('creates a new group and calculates the same settlements as the app', () => {
    const { envelope, backup, balances, settlements } = prepareHandoff(draft)
    expect(backup.data.groups).toEqual([envelope.group])
    expect(backup.data.expenses).toEqual(envelope.expenses)
    expect(envelope.expenses[0].groupId).toBe(envelope.group.id)
    expect(prepareHandoff(draft).envelope.group.id).not.toBe(envelope.group.id)
    expect(balances).toEqual([{ member: 'Anna', total: 60 }, { member: 'Pau', total: -30 }, { member: 'Gina', total: -30 }])
    expect(settlements).toEqual([{ from: 'Pau', to: 'Anna', amount: 30 }, { from: 'Gina', to: 'Anna', amount: 30 }])
  })

  it('records an already-made transfer without asking for payment details', () => {
    const result = prepareHandoff({ ...draft, payments: [{ from: 'Pau', to: 'Anna', amount: 30, date: '2026-12-28' }] })
    expect(result.backup.data.payments).toHaveLength(1)
    expect(result.settlements).toEqual([{ from: 'Gina', to: 'Anna', amount: 30 }])
  })

  it('rejects invalid dates, unknown or duplicate people, and unknown fields', () => {
    const change = (patch: Record<string, unknown>) => ({ ...draft, expenses: [{ ...draft.expenses[0], ...patch }] })
    expect(() => prepareHandoff(change({ date: '2026-02-31' }))).toThrow()
    expect(() => prepareHandoff(change({ payer: 'Unknown' }))).toThrow('Unknown member')
    expect(() => prepareHandoff(change({ participants: ['Pau', 'Pau'] }))).toThrow('twice')
    expect(() => prepareHandoff({ ...draft, members: ['Anna', 'anna'] })).toThrow('distinct name')
    expect(() => prepareHandoff(change({ syncPassphrase: 'fixture' }))).toThrow()
    expect(() => prepareHandoff({ ...draft, payments: [{ from: 'Anna', to: 'Anna', amount: 10, date: '2026-12-28' }] })).toThrow('different')
  })

  it('uses the existing import route and falls back when the link is too long', () => {
    expect(linkForEncodedHandoff('test')).toBe(APP_IMPORT + 'v1.test')
    expect(linkForEncodedHandoff('x'.repeat(MAX_LINK_LENGTH))).toBeNull()
  })
})

describe('precision and handoff from an existing file', () => {
  it('uses the same exact units as the app and rejects unsupported precision', () => {
    const exact = prepareHandoff({ ...draft, expenses: [{ ...draft.expenses[0], amount: 10 }] })
    expect(exact.backup.data.expenses[0].computedShares).toEqual(Object.fromEntries(
      exact.envelope.group.members.map((member, index) => [member.id, index === 0 ? 3.34 : 3.33]),
    ))
    expect(exact.settlements.map(x => x.amount)).toEqual([3.33, 3.33])
    expect(() => prepareHandoff({ ...draft, expenses: [{ ...draft.expenses[0], amount: 0.001 }] })).toThrow('Invalid amount')
    expect(() => prepareHandoff({ ...draft, currency: 'ZZZ' })).toThrow('Unsupported currency')
  })

  it('reuses IDs but excludes passphrases and receipt data', () => {
    const { backup, envelope } = prepareHandoff(draft)
    const sanitized = envelopeFromBackup({
      ...backup,
      data: { ...backup.data, groups: [{ ...backup.data.groups[0], syncPassphrase: 'fixture' }],
        expenses: [{ ...backup.data.expenses[0], receiptImage: 'fixture' }] },
    })
    expect(JSON.stringify(sanitized)).toBe(JSON.stringify(envelope))
  })

  it('rejects mixed groups and foreign expense or payment references', () => {
    const { backup, envelope } = prepareHandoff(draft)
    const retry = (patch: Partial<typeof backup.data>) => envelopeFromBackup({ ...backup, data: { ...backup.data, ...patch } })
    expect(() => retry({ groups: [envelope.group, envelope.group] })).toThrow('exactly one')
    expect(() => retry({ expenses: [{ ...envelope.expenses[0], groupId: 'other' }] })).toThrow('outside this group')
    expect(() => retry({ payments: [{
      id: 'p', groupId:'other', fromId: 'from', toId:'to', amount: 1, date:'2026-12-28',
      createdAt: envelope.exportedAt, updatedAt: envelope.exportedAt, deleted: false,
    }] })).toThrow('outside this group')
  })
})
