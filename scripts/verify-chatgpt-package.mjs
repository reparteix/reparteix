import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { inflateRawSync } from 'node:zlib'

const root = resolve(process.argv[2])
const helper = join(root, 'skills/reparteix/scripts/prepare-reparteix.mjs')
const manifest = JSON.parse(await readFile(join(root, 'plugin.json'), 'utf8'))
const listing = manifest.extensions['com.openai'].interface
assert.ok(listing.shortDescription.length <= 30)
for (const path of [listing.logo, listing.composerIcon]) assert.ok((await stat(join(root, path))).isFile())
const dir = await mkdtemp(join(tmpdir(), 'reparteix-plugin-test-'))
function cli(args) {
  return spawnSync(process.execPath, [helper, ...args], { cwd: dir, encoding: 'utf8' })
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
  await writeFile(join(dir, 'large.json'), ' '.repeat(256001))
  assert.match(cli(['--input','large.json','--output','no.json']).stderr, /256,000 bytes/)
  console.log(`Packaged helper verified on Node ${process.version}`)
} finally { await rm(dir, {recursive:true, force:true}) }
