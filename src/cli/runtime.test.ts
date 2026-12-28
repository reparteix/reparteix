import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { encodeBase64Url } from '@/lib/base64url'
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
