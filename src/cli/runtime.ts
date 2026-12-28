import { z } from 'zod'
import { ExpenseSchema, GroupSchema, PaymentSchema, type Group } from '@/domain/entities'
import { computeExpenseShares } from '@/domain/services/balances'
import { createSyncSession } from '@/infra/sync/sync-session'
import type { SyncConfigOverrides } from '@/infra/sync/config'
import { decodeBase64Url, encodeBase64Url } from '@/lib/base64url'
import { loadStoredSyncPassphrase, saveStoredSyncPassphrase } from '@/lib/sync-passphrase'
import { reparteix as sdk } from '@/sdk'

type Input = {
  command: string
  args: string[]
  data?: unknown
  secret?: string
  appUrl?: string
  syncConfig?: unknown
  timeoutMs: number
}

const title = z.string().trim().min(1)
const currency = z.string().regex(/^[A-Z]{3}$/, 'Use a three-letter currency code, e.g. EUR')
const groupFields = GroupSchema.pick({ name: true, description: true, icon: true, currency: true })
  .extend({ name: title, currency }).partial().strict()
const expenseFields = ExpenseSchema.omit({
  id: true, groupId: true, createdAt: true, updatedAt: true, deleted: true, archived: true, computedShares: true,
}).extend({ description: title, date: z.iso.date() }).strict()
const paymentFields = PaymentSchema.omit({
  id: true, groupId: true, createdAt: true, updatedAt: true, deleted: true,
}).extend({ date: z.iso.date() }).strict()

const optionsSchema = z.strictObject({
  peerJs: z.strictObject({
    host: z.string().min(1),
    port: z.number().int().min(1).max(65535),
    path: z.string().startsWith('/'),
    secure: z.boolean(),
  }).partial().optional(),
  iceServers: z.array(z.strictObject({
    urls: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]),
    username: z.string().optional(),
    credential: z.string().optional(),
  })).optional(),
})

function webUrl(value: string) {
  const url = new URL(value)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Expected an HTTP(S) Reparteix URL')
  }
  return url
}

export function readInvitation(value: string) {
  const url = webUrl(value)
  const [route, query] = url.hash.split('?')
  if (route !== '#/sync') throw new Error('Expected a Reparteix sync invitation')
  const params = new URLSearchParams(query)
  const groupId = z.string().min(1).max(256).parse(params.get('g'))
  const encoded = params.get('k')
  if (!encoded || !/^[A-Za-z0-9_-]+$/.test(encoded)) throw new Error('Invalid sync invitation')
  const passphrase = z.string().min(4).parse(decodeBase64Url(encoded))
  return { groupId, passphrase }
}

async function requireGroup(id: string) {
  const group = await sdk.getGroup(id)
  if (!group) throw new Error('Group not found: ' + id)
  return group
}

async function activeMembers(groupId: string, ids: string[]) {
  const group = await requireGroup(groupId)
  for (const id of ids) {
    if (!group.members.some(member => member.id === id && !member.deleted)) {
      throw new Error('Unknown or removed group member: ' + id)
    }
  }
}

async function validateExpense(groupId: string, expense: z.infer<typeof expenseFields>) {
  await activeMembers(groupId, [expense.payerId, ...expense.splitAmong])
  if (new Set(expense.splitAmong).size !== expense.splitAmong.length) {
    throw new Error('An expense cannot be split with the same member twice')
  }
  if (expense.splitType === 'proportional' &&
      expense.splitAmong.some(id => (expense.splitProportions?.[id] ?? 0) <= 0)) {
    throw new Error('Specify a positive splitProportions weight for each participant')
  }
  if (expense.splitType === 'fixed') {
    const amounts = expense.splitAmong.map(id => expense.splitFixedAmounts?.[id])
    if (amounts.some(amount => amount === undefined) ||
        Math.abs(amounts.reduce<number>((sum, amount) => sum + (amount ?? 0), 0) - expense.amount) > 0.000001) {
      throw new Error('Fixed shares must match the expense amount')
    }
  }
}

function sharesFor(groupId: string, expense: z.infer<typeof expenseFields>) {
  const now = new Date().toISOString()
  return computeExpenseShares({
    ...expense, groupId, id: '', createdAt: now, updatedAt: now, archived: false, deleted: false,
  })
}

function publicGroup({ syncPassphrase: _secret, ...group }: Group) {
  void _secret
  return group
}

async function validatePayment(groupId: string, payment: z.infer<typeof paymentFields>) {
  await activeMembers(groupId, [payment.fromId, payment.toId])
  if (payment.fromId === payment.toId) throw new Error('Choose two different members')
}

type Progress = (state: string) => Promise<void>

async function synchronize(
  role: 'join' | 'host' | 'run',
  groupId: string,
  passphrase: string,
  config: SyncConfigOverrides | undefined,
  timeoutMs: number,
  progress: Progress,
) {
  const session = createSyncSession(groupId, passphrase, config)
  let timer: ReturnType<typeof setTimeout> | undefined
  let unsubscribe: (() => void) | undefined
  try {
    const status = await new Promise<typeof session.status>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Sync deadline exceeded')), timeoutMs)
      unsubscribe = session.subscribe(current => {
        if (current.state === 'waiting-for-peer') void progress('waiting-for-peer').catch(() => {})
        if (current.state === 'completed') resolve(current)
        // startSync can emit an intermediate error while trying to claim a
        // room that is taken; its own promise handles initialization failures.
      })
      const start = role === 'join' ? session.joinSession()
        : role === 'host' ? session.startAsHost()
          : session.startSync()
      void start.then(() => {
        const check = (current: typeof session.status) => {
          if (current.state === 'error') reject(new Error(current.error ?? 'Sync failed'))
        }
        const previous = unsubscribe
        const stop = session.subscribe(check)
        unsubscribe = () => { previous?.(); stop() }
        check(session.status)
      }, () => reject(new Error(session.status.error ?? 'Could not start sync')))
    })
    await requireGroup(groupId)
    saveStoredSyncPassphrase(groupId, passphrase)
    return { groupId, report: status.report, message: status.message }
  } finally {
    clearTimeout(timer)
    unsubscribe?.()
    session.destroy()
  }
}

export async function execute({ command, args: [id, item, extra], data, secret, appUrl, syncConfig, timeoutMs }: Input, progress: Progress) {
  switch (command) {
    case 'group list': return (await sdk.listGroups()).map(publicGroup)
    case 'group show': return publicGroup(await requireGroup(id))
    case 'group create': return sdk.createGroup(title.parse(id), currency.parse(item ?? 'EUR'))
    case 'group update':
      await requireGroup(id)
      return publicGroup(await sdk.updateGroup(id, groupFields.parse(data)))
    case 'group duplicate':
      await requireGroup(id)
      return sdk.duplicateGroup(id, item ? { name: title.parse(item) } : undefined)
    case 'group archive': await requireGroup(id); return sdk.archiveGroup(id)
    case 'group restore': await requireGroup(id); return sdk.unarchiveGroup(id)
    case 'group delete':
      await requireGroup(id)
      await sdk.deleteGroup(id)
      saveStoredSyncPassphrase(id, '')
      return
    case 'member list': return (await requireGroup(id)).members.filter(member => !member.deleted)
    case 'member add': await requireGroup(id); return sdk.addMember(id, title.parse(item))
    case 'member rename': await activeMembers(id, [item]); return sdk.renameMember(id, item, title.parse(extra))
    case 'member delete': await activeMembers(id, [item]); return sdk.removeMember(id, item)
    case 'expense list': await requireGroup(id); return sdk.listExpenses(id)
    case 'expense add': {
      const expense = expenseFields.parse(data)
      await validateExpense(id, expense)
      return sdk.addExpense({ ...expense, groupId: id, computedShares: sharesFor(id, expense) })
    }
    case 'expense update':
    case 'expense delete':
    case 'expense archive':
    case 'expense restore': {
      await requireGroup(id)
      const current = (await sdk.listExpenses(id)).find(expense => expense.id === item)
      if (!current) throw new Error('Expense not found in group')
      if (command === 'expense delete') return sdk.deleteExpense(item)
      if (command === 'expense archive') return sdk.archiveExpense(item)
      if (command === 'expense restore') return sdk.unarchiveExpense(item)
      const patch = expenseFields.partial().parse(data)
      const expense = { ...current, ...patch }
      await validateExpense(id, expense)
      return sdk.updateExpense({ ...expense, computedShares: sharesFor(id, expense) })
    }
    case 'expense archive-settled': await requireGroup(id); return sdk.archiveAllSettledExpenses(id)
    case 'payment list': await requireGroup(id); return sdk.listPayments(id)
    case 'payment add': {
      const payment = paymentFields.parse(data)
      await validatePayment(id, payment)
      return sdk.addPayment({ ...payment, groupId: id })
    }
    case 'payment update':
    case 'payment delete': {
      await requireGroup(id)
      const current = (await sdk.listPayments(id)).find(payment => payment.id === item)
      if (!current) throw new Error('Payment not found in group')
      if (command === 'payment delete') return sdk.deletePayment(item)
      const patch = paymentFields.partial().parse(data)
      const payment = { ...current, ...patch }
      await validatePayment(id, payment)
      return sdk.updatePayment(payment)
    }
    case 'balance list': await requireGroup(id); return sdk.getBalances(id)
    case 'balance settlements': await requireGroup(id); return sdk.getSettlements(id)
    case 'balance netting': await requireGroup(id); return sdk.getNetting(id)
    case 'activity list': await requireGroup(id); return sdk.listActivity(id)
    case 'backup export': {
      await requireGroup(id)
      const backup = await sdk.exportGroup(id)
      return { ...backup, data: { ...backup.data, groups: backup.data.groups.map(publicGroup) } }
    }
    case 'backup import': return publicGroup(await sdk.importGroup(data))
    case 'sync join': {
      const { groupId, passphrase } = readInvitation(secret ?? '')
      return synchronize('join', groupId, passphrase, optionsSchema.optional().parse(syncConfig), timeoutMs, progress)
    }
    case 'sync host':
    case 'sync run':
    case 'sync link': {
      await requireGroup(id)
      const passphrase = secret ?? loadStoredSyncPassphrase(id)
      if (passphrase.length < 4) throw new Error('Provide a passphrase of at least four characters via --stdin')
      if (command === 'sync link') {
        const url = webUrl(appUrl ?? 'https://app.reparteix.cat/')
        url.hash = '/sync?' + new URLSearchParams({ g: id, k: encodeBase64Url(passphrase) })
        return { url: url.href }
      }
      return synchronize(command === 'sync host' ? 'host' : 'run', id, passphrase,
        optionsSchema.optional().parse(syncConfig), timeoutMs, progress)
    }
    case 'sync forget': await requireGroup(id); return saveStoredSyncPassphrase(id, '')
    default: throw new Error('Unknown command')
  }
}

// Used by the Node CLI to hydrate and commit its private local store.
export { db } from '@/infra/db'
