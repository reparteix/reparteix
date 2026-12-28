import { describe, expect, it } from 'vitest'
import { APP_IMPORT, MAX_LINK_LENGTH, linkForEncodedHandoff, prepareHandoff } from './handoff'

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
