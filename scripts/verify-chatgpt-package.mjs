import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { inflateRawSync } from 'node:zlib'

const root = resolve(process.argv[2])
const helper = join(root, 'skills/reparteix/scripts/prepare-reparteix.mjs')
const manifest = JSON.parse(await readFile(join(root, 'plugin.json'), 'utf8'))
const { interface: listing, publication } = manifest.extensions['com.openai']
assert.ok(publication.translations['ca-ES'].subtitle.length <= 30)
assert.ok(publication.translations['ca-ES'].description.length > 0)
assert.ok(listing.shortDescription.length <= 30)
for (const path of [listing.logo, listing.composerIcon]) assert.ok((await stat(join(root, path))).isFile())
const dir = await mkdtemp(join(tmpdir(), 'reparteix-plugin-test-'))
function cli(args) {
  return spawnSync(process.execPath, [helper, ...args], { cwd: dir, encoding: 'utf8', timeout: 5_000 })
}
try {
  const draft = { name:'Prova', currency:'EUR', members:['Anna','Pau','Gina'], expenses:[
    { description:'Sopar de prova', amount:10, payer:'Anna', participants:['Anna','Pau','Gina'], date:'2026-12-28' },
  ] }
  await writeFile(join(dir, 'draft.json'), JSON.stringify(draft))
  const made = cli(['--input','draft.json','--output','prova.reparteix.json'])
  assert.equal(made.status, 0, made.stderr)
  const report = JSON.parse(made.stdout)
  assert.equal(report.link, null)
  assert.deepEqual(report.balances.map(x => x.total), [6.66,-3.33,-3.33])
  const file = join(dir, 'prova.reparteix.json')
  const original = await readFile(file, 'utf8')
  assert.equal((await stat(file)).mode & 0o777, 0o600)
  const again = cli(['--input','draft.json','--output','prova.reparteix.json'])
  assert.notEqual(again.status, 0)
  assert.match(again.stderr, /EEXIST/)
  const linked = cli(['--link-from','prova.reparteix.json'])
  assert.equal(linked.status, 0, linked.stderr)
  const { link } = JSON.parse(linked.stdout)
  assert.equal(await readFile(file, 'utf8'), original)
  const decoded = JSON.parse(inflateRawSync(Buffer.from(link.split('g=v1.')[1], 'base64url')))
  const { data } = JSON.parse(original)
  assert.deepEqual(decoded.group, data.groups[0])
  assert.deepEqual(decoded.expenses, data.expenses)
  const secretBackup = JSON.parse(original)
  secretBackup.data.groups[0].syncPassphrase = 'fixture'
  secretBackup.data.expenses[0].receiptImage = 'fixture'
  await writeFile(join(dir, 'secret.reparteix.json'), JSON.stringify(secretBackup))
  assert.equal(JSON.parse(cli(['--link-from','secret.reparteix.json']).stdout).link, link)
  await writeFile(join(dir, 'draft-payment.json'), JSON.stringify({
    ...draft, payments: [{ from: 'Pau', to: 'Anna', amount: 1, date: '2024-02-29' }],
  }))
  const sourceWithPayment = cli(['--input', 'draft-payment.json', '--output', 'payment.reparteix.json'])
  assert.equal(sourceWithPayment.status, 0, sourceWithPayment.stderr)
  const withPayment = await readFile(join(dir, 'payment.reparteix.json'), 'utf8')
  for (const [label, change, error] of [
    ['member-id', d => d.groups[0].members.push(d.groups[0].members[0]), /duplicate member IDs/],
    ['expense-id', d => d.expenses.push({ ...d.expenses[0], amount: 20 }), /duplicate expense IDs/],
    ['payment-id', d => d.payments.push({ ...d.payments[0], amount: 2 }), /duplicate payment IDs/],
    ['participant', d => d.expenses[0].splitAmong.push(d.expenses[0].splitAmong[0]), /participant twice/],
    ['self-payment', d => { d.payments[0].toId = d.payments[0].fromId }, /different sender and receiver/],
    ['impossible-day', d => { d.expenses[0].date = '2026-02-31' }, /expense has an invalid date/],
    ['malformed-date', d => { d.payments[0].date = 'not-a-date' }, /payment has an invalid date/],
  ]) {
    const bad = JSON.parse(withPayment)
    change(bad.data)
    const name = `${label}.reparteix.json`
    await writeFile(join(dir, name), JSON.stringify(bad))
    const result = cli(['--link-from', name])
    assert.equal(result.status, 1, result.error ?? result.stderr)
    assert.match(result.stderr, error)
    assert.equal(result.stdout, '')
  }

  const members = Array.from({ length: 20 }, (_, i) => `Person ${i + 1}`)
  const largeDraft = {
    ...draft, members,
    expenses: Array.from({ length: 150 }, (_, i) => ({
      ...draft.expenses[0], description: `Expense ${i + 1}`, participants: members, payer: members[0],
    })),
  }
  await writeFile(join(dir, 'many.json'), JSON.stringify(largeDraft))
  const many = cli(['--input', 'many.json', '--output', 'many.reparteix.json', '--link'])
  assert.equal(many.status, 0, many.stderr)
  const { file: manyFile, link: manyLink, reason: manyReason } = JSON.parse(many.stdout)
  assert.equal(manyLink, null)
  assert.equal(manyReason, 'link-too-long')
  const manyBackup = await readFile(join(dir, manyFile))
  assert.ok(manyBackup.length > 256_000)
  const tooLong = cli(['--link-from', manyFile])
  assert.equal(tooLong.status, 0, tooLong.stderr)
  const tooLongResult = JSON.parse(tooLong.stdout)
  assert.equal(tooLongResult.link, null)
  assert.equal(tooLongResult.reason, 'link-too-long')
  assert.match(tooLongResult.message, /Import the existing/)
  assert.deepEqual(await readFile(join(dir, manyFile)), manyBackup)
  await writeFile(join(dir, 'huge.reparteix.json'), Buffer.alloc(8 * 1024 * 1024 + 1))
  const tooBig = cli(['--link-from', 'huge.reparteix.json'])
  assert.equal(tooBig.status, 0, tooBig.stderr)
  assert.deepEqual(JSON.parse(tooBig.stdout), {
    file: 'huge.reparteix.json', link: null, reason: 'backup-too-large',
    message: 'Import the existing .reparteix.json file in Reparteix instead.',
  })
  if (process.platform === 'linux') {
    const fifo = spawnSync('mkfifo', [join(dir, 'named-pipe')], { encoding: 'utf8' })
    assert.equal(fifo.status, 0, fifo.error ?? fifo.stderr)
    const result = cli(['--link-from', 'named-pipe'])
    assert.equal(result.status, 1, result.error ?? result.stderr)
    assert.match(result.stderr, /regular file/)
  }

  await writeFile(join(dir, 'limit.json'), JSON.stringify(draft).padEnd(256_000))
  const limit = cli(['--input', 'limit.json', '--output', 'limit.reparteix.json'])
  assert.equal(limit.status, 0, limit.stderr)
  await writeFile(join(dir, 'large.json'), ' '.repeat(256001))
  assert.match(cli(['--input','large.json','--output','no.json']).stderr, /256,000 bytes/)
  console.log(`Packaged helper verified on Node ${process.version}`)
} finally { await rm(dir, {recursive:true, force:true}) }
