import { z } from 'zod'
import { ReparteixExportV1Schema, SyncEnvelopeV1Schema } from '@/domain/entities'
import { assertCurrency, assertMoneyAmount } from '@/domain/services/money'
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
  assertCurrency(draft.currency)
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
    assertMoneyAmount(amount, draft.currency)
    const splitAmong = participants.map(memberId)
    if (new Set(splitAmong).size !== splitAmong.length) throw new Error('An expense lists a participant twice.')
    const expense = { id: newId(), groupId: group.id, description, amount, payerId: memberId(payer), splitAmong, date, archived: false, ...common }
    return { ...expense, computedShares: computeExpenseShares(expense, draft.currency) }
  })
  const payments = draft.payments.map(({ from, to, amount, date }) => {
    assertMoneyAmount(amount, draft.currency)
    const fromId = memberId(from), toId = memberId(to)
    if (fromId === toId) throw new Error('A payment must have different sender and receiver.')
    return { id: newId(), groupId: group.id, fromId, toId, amount, date, ...common }
  })
  const envelope = SyncEnvelopeV1Schema.parse({ version: 1, exportedAt: timestamp, group, expenses, payments })
  const backup = ReparteixExportV1Schema.parse({
    format: 'reparteix-export', version: 1, exportedAt: timestamp, data: { groups: [group], expenses, payments },
  })
  const balances = calculateBalances(members.map(member => member.id), expenses, payments, draft.currency)
  return {
    envelope,
    backup,
    balances: balances.map(({ memberId, total }) => ({ member: names.get(memberId), total })),
    settlements: calculateSettlements(balances, draft.currency).map(({ fromId, toId, amount }) => ({
      from: names.get(fromId), to: names.get(toId), amount,
    })),
  }
}

/**
 * Turn a saved export into an import envelope. Never put secrets, device
 * metadata, receipt contents or arbitrary extra fields into a link.
 */
export function envelopeFromBackup(input: unknown) {
  const { data: { groups, expenses, payments }, exportedAt } = ReparteixExportV1Schema.parse(input)
  if (groups.length !== 1) throw new Error('Choose a file containing exactly one group.')
  const [group] = groups
  assertCurrency(group.currency)
  const members = new Set(group.members.map(member => member.id))
  for (const expense of expenses) {
    if (expense.groupId !== group.id || !members.has(expense.payerId) || expense.splitAmong.some(id => !members.has(id))) {
      throw new Error('The file has expenses outside this group.')
    }
    assertMoneyAmount(expense.amount, group.currency)
  }
  for (const payment of payments) {
    if (payment.groupId !== group.id || !members.has(payment.fromId) || !members.has(payment.toId)) {
      throw new Error('The file has payments outside this group.')
    }
    assertMoneyAmount(payment.amount, group.currency)
  }
  return SyncEnvelopeV1Schema.parse({
    version: 1,
    exportedAt,
    group: { ...group, syncPassphrase: undefined },
    expenses: expenses.map(expense => ({ ...expense, receiptImage: undefined })),
    payments,
  })
}

export function linkForEncodedHandoff(encoded: string) {
  const link = APP_IMPORT + 'v1.' + encoded
  return link.length <= MAX_LINK_LENGTH ? link : null
}
