import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { encodeBase64Url } from '@/lib/base64url'
import { reparteix as sdk } from '@/sdk'
import { execute, readInvitation } from './runtime'

function run(command: string, args: string[] = [], data?: unknown) {
  return execute({ command, args, data, timeoutMs: 1_000 }, async () => {})
}

describe('CLI runtime', () => {
  it('accepts the sync link used by the webapp, without fetching the URL', () => {
    const passphrase = 'prova amb àccent'
    expect(readInvitation('https://staging.reparteix.cat/pr-12/#/sync?g=legacy-id&k=' + encodeBase64Url(passphrase)))
      .toEqual({ groupId: 'legacy-id', passphrase })
    expect(() => readInvitation('https://app.reparteix.cat/#/import?g=group')).toThrow()
  })

  it('records and edits expenses, computes shares and checks group membership', async () => {
    const group = await run('group create', ['Dinar'])
    if (!group || typeof group !== 'object' || !('id' in group)) throw new Error('Expected group')
    const anna = await run('member add', [group.id, 'Anna'])
    const bernat = await run('member add', [group.id, 'Bernat'])
    if (!anna || typeof anna !== 'object' || !('id' in anna) || !bernat || typeof bernat !== 'object' || !('id' in bernat)) throw new Error('Expected members')
    const data = { amount: 30, date: '2026-12-28', description: 'Pizza', payerId: anna.id, splitAmong: [anna.id, bernat.id] }
    await expect(run('expense add', [group.id], { ...data, payerId: 'not-a-member' })).rejects.toThrow('Unknown or removed group member')
    await expect(run('expense add', [group.id], { ...data, date: '2026-02-31' })).rejects.toThrow()
    const exp = await run('expense add', [group.id], data)
    if (!exp || typeof exp !== 'object' || !('id' in exp)) throw new Error('Expected expense')
    await expect(run('expense update', [group.id, exp.id], { amount: 40 }))
      .resolves.toMatchObject({ computedShares: { [anna.id]: 20, [bernat.id]: 20 } })
    await expect(run('balance settlements', [group.id]))
      .resolves.toEqual([{ fromId: bernat.id, toId: anna.id, amount: 20 }])
  })
})

vi.stubGlobal('window', { localStorage: new class {
  private store = new Map<string, string>()
  getItem(key: string) { return this.store.get(key) ?? null }
  setItem(key: string, value: string) { this.store.set(key, value) }
  removeItem(key: string) { this.store.delete(key) }
}() })

describe('CLI workflow', () => {
  it('manages groups, members, payments and backups', async () => {
    const { id } = await sdk.createGroup('Viatge')
    const anna = await sdk.addMember(id, 'Anna')
    const bernat = await sdk.addMember(id, 'Bernat')
    const unused = await sdk.addMember(id, 'Temporal')
    await run('member rename', [id, unused.id, 'De pas'])
    await run('member delete', [id, unused.id])
    await expect(run('member list', [id])).resolves.toHaveLength(2)
    await run('group update', [id], { description: 'Estiu' })
    await expect(run('group show', [id])).resolves.toMatchObject({ description: 'Estiu' })
    await expect(run('group list')).resolves.toEqual(expect.arrayContaining([expect.objectContaining({ id })]))
    await expect(run('group duplicate', [id, 'Còpia'])).resolves.toMatchObject({ name: 'Còpia' })
    await run('group archive', [id])
    await expect(run('group show', [id])).resolves.toMatchObject({ archived: true })
    await run('group restore', [id])
    const data = { fromId: bernat.id, toId: anna.id, date: '2026-12-29', amount: 10 }
    await expect(run('payment add', [id], { ...data, toId: bernat.id })).rejects.toThrow('two different members')
    await run('payment add', [id], data)
    const [payment] = await sdk.listPayments(id)
    await expect(run('payment list', [id])).resolves.toHaveLength(1)
    await run('payment update', [id, payment.id], { amount: 12 })
    await expect(run('payment list', [id])).resolves.toMatchObject([{ amount: 12 }])
    await expect(run('balance list', [id])).resolves.toHaveLength(2)
    await expect(run('balance netting', [id])).resolves.toBeTruthy()
    await expect(run('activity list', [id])).resolves.toEqual(expect.any(Array))
    await sdk.updateGroup(id, { syncPassphrase: 'never print me' })
    const backup = await run('backup export', [id])
    expect(JSON.stringify(backup)).not.toContain('never print me')
    await expect(run('backup import', [], backup)).resolves.toMatchObject({ id })
    await run('payment delete', [id, payment.id])
    await expect(run('payment list', [id])).resolves.toEqual([])
    await run('group delete', [id])
    await expect(run('group show', [id])).rejects.toThrow('Group not found')
  })

  it('handles fixed and proportional splits and archiving', async () => {
    const { id } = await sdk.createGroup('Dinar')
    const a = await sdk.addMember(id, 'Anna')
    const b = await sdk.addMember(id, 'Bernat')
    const data = { amount: 32, date: '2026-12-28', description: 'Dinar', payerId: a.id, splitAmong: [a.id, b.id] }
    await expect(run('expense add', [id], { ...data, splitAmong: [a.id, a.id] })).rejects.toThrow('twice')
    await expect(run('expense add', [id], { ...data, splitType: 'proportional' })).rejects.toThrow('positive splitProportions')
    await expect(run('expense add', [id], { ...data, splitType: 'fixed', splitFixedAmounts: { [a.id]: 16 } })).rejects.toThrow('Fixed shares')
    await run('expense add', [id], { ...data, splitType: 'fixed', splitFixedAmounts: { [a.id]: 12, [b.id]: 20 } })
    const [expense] = await sdk.listExpenses(id)
    expect(expense.computedShares).toEqual({ [a.id]: 12, [b.id]: 20 })
    await run('expense archive', [id, expense.id])
    await expect(run('expense list', [id])).resolves.toMatchObject([{ archived: true }])
    await run('expense restore', [id, expense.id])
    await expect(run('expense list', [id])).resolves.toMatchObject([{ archived: false }])
    await run('expense archive-settled', [id])
    await run('expense delete', [id, expense.id])
    await expect(run('expense list', [id])).resolves.toEqual([])
  })

  it('generates a valid invitation and waits for host and join completion', async () => {
    const { id } = await sdk.createGroup('Demo')
    const passphrase = 'només local'
    const progress = vi.fn(async () => {})
    const opts = { args: [id], timeoutMs: 200, secret: passphrase }
    const link = await execute({ ...opts, command: 'sync link', appUrl: 'https://staging.reparteix.cat/pr-12/' }, progress)
    if (!link || typeof link !== 'object' || !('url' in link) || typeof link.url !== 'string') throw new Error('Expected invite')
    expect(readInvitation(link.url)).toEqual({ groupId: id, passphrase })
    await expect(execute({ ...opts, command: 'sync host' }, progress)).resolves.toMatchObject({ groupId: id })
    expect(progress).toHaveBeenCalledWith('waiting-for-peer')
    await expect(execute({ ...opts, command: 'sync join', secret: link.url }, progress)).resolves.toMatchObject({ groupId: id })
    await expect(execute({ ...opts, command: 'sync run' }, progress)).resolves.toMatchObject({ groupId: id })
    await expect(run('sync link', [id])).resolves.toHaveProperty('url')
    await run('sync forget', [id])
    await expect(run('sync link', [id])).rejects.toThrow('Provide a passphrase')
    await expect(execute({ ...opts, command: 'sync run', syncConfig: { peerJs: { port: 0 } } }, progress)).rejects.toThrow()
    await expect(execute({ ...opts, command: 'sync host', secret: 'wrong-password' }, progress)).rejects.toThrow('Connection rejected')
    await expect(execute({ ...opts, command: 'sync run', secret: 'hang', timeoutMs: 5 }, progress)).rejects.toThrow('deadline')
    await expect(run('noop')).rejects.toThrow('Unknown command')
  })
})

vi.mock('@/infra/sync/sync-session', () => ({
  createSyncSession: (groupId: string, passphrase: string) => {
    type Status = { state: string; error: string | null; message: string; report: object | null }
    const callbacks = new Set<(status: Status) => void>()
    let status: Status = { state: 'idle', error: null, message: '', report: null }
    const emit = (next: Partial<Status>) => {
      status = { ...status, ...next }
      for (const listener of callbacks) listener(status)
    }
    const publish = () => {
      if (passphrase !== 'hang') queueMicrotask(() => emit({ state: 'completed', message: groupId }))
    }
    return {
      get status() { return status },
      subscribe(listener: (status: Status) => void) {
        callbacks.add(listener)
        return () => callbacks.delete(listener)
      },
      async startAsHost() {
        if (passphrase === 'wrong-password') {
          emit({ state: 'error', error: 'Connection rejected' })
          throw new Error('Failed to connect')
        }
        emit({ state: 'waiting-for-peer' })
        publish()
      },
      async joinSession() { publish() },
      async startSync() { publish() },
      destroy() { callbacks.clear() },
    }
  },
}))
