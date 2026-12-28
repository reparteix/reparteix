import { z } from 'zod'
import { ReparteixExportV1Schema, SyncEnvelopeV1Schema } from '@/domain/entities'
import { calculateBalances, calculateSettlements, computeExpenseShares } from '@/domain/services/balances'

const label = z.string().trim().min(1).max(120)
const amount = z.number().positive().max(1_000_000_000)
const draftSchema = z.strictObject({
  name: label,
  currency: z.string().regex(/^[A-Z]{3}$/),
  members: z.array(label).min(2).max(100),
  expenses: z.array(z.strictObject({
    description: label,
    amount,
    payer: label,
    participants: z.array(label).min(1).max(100),
    date: z.iso.date(),
  })).min(1).max(500),
  payments: z.array(z.strictObject({
    from: label, to: label, amount, date: z.iso.date(),
  })).max(500).default([]),
})

export const APP_IMPORT = 'https://app.reparteix.cat/#/import?g='
// Keep the actual URI short enough to work across chat clients. Larger
// handoffs use the app's normal file import instead of truncating the data.
export const MAX_LINK_LENGTH = 2_000

export function prepareHandoff(input: unknown, now = new Date(), newId = () => crypto.randomUUID()) {
  const draft = draftSchema.parse(input)
  const timestamp = now.toISOString()
  const common = { createdAt: timestamp, updatedAt: timestamp, deleted: false }
  const members = draft.members.map(name => ({ id: newId(), name, color: '#6366f1', ...common }))
  const ids = new Map(members.map(member => [member.name.toLowerCase(), member.id]))
  if (ids.size !== members.length) throw new Error('Use a distinct name for each person.')
  const names = new Map<string, string>(members.map(member => [member.id, member.name]))
  function memberId(name: string) {
    const id = ids.get(name.toLowerCase())
    if (!id) throw new Error('Unknown member in an expense or payment: ' + name)
    return id
  }
  const group = { id: newId(), name: draft.name, currency: draft.currency, members, archived: false, ...common }
  const expenses = draft.expenses.map(({ description, amount, payer, participants, date }) => {
    const splitAmong = participants.map(memberId)
    if (new Set(splitAmong).size !== splitAmong.length) throw new Error('An expense lists a participant twice.')
    const expense = { id: newId(), groupId: group.id, description, amount, payerId: memberId(payer), splitAmong, date, archived: false, ...common }
    return { ...expense, computedShares: computeExpenseShares(expense) }
  })
  const payments = draft.payments.map(({ from, to, amount, date }) => {
    const fromId = memberId(from), toId = memberId(to)
    if (fromId === toId) throw new Error('A payment must have different sender and receiver.')
    return { id: newId(), groupId: group.id, fromId, toId, amount, date, ...common }
  })
  const envelope = SyncEnvelopeV1Schema.parse({ version: 1, exportedAt: timestamp, group, expenses, payments })
  const backup = ReparteixExportV1Schema.parse({
    format: 'reparteix-export', version: 1, exportedAt: timestamp, data: { groups: [group], expenses, payments },
  })
  const balances = calculateBalances(members.map(member => member.id), expenses, payments)
  return {
    envelope,
    backup,
    balances: balances.map(({ memberId, total }) => ({ member: names.get(memberId), total })),
    settlements: calculateSettlements(balances).map(({ fromId, toId, amount }) => ({
      from: names.get(fromId), to: names.get(toId), amount,
    })),
  }
}

export function linkForEncodedHandoff(encoded: string) {
  const link = APP_IMPORT + 'v1.' + encoded
  return link.length <= MAX_LINK_LENGTH ? link : null
}
