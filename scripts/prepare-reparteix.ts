import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { open, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { deflateRawSync } from 'node:zlib'
import { envelopeFromBackup, linkForEncodedHandoff, prepareHandoff } from '../src/agent/handoff'

const MAX_DRAFT_BYTES = 256_000
// Backups expand participant names into IDs and include per-member computed shares.
const MAX_BACKUP_BYTES = 8 * 1024 * 1024
const FILE_FALLBACK = 'Import the existing .reparteix.json file in Reparteix instead.'

class InputTooLarge extends Error {}

async function readJson(path: string, maxBytes: number) {
  // Avoid waiting for a writer if the path points to a FIFO, even if replaced just before open().
  const file = await open(path, constants.O_RDONLY | constants.O_NONBLOCK)
  try {
    const stat = await file.stat()
    if (!stat.isFile()) throw new Error('Input must be a regular file.')
    const tooLarge = () => new InputTooLarge(`Input must be at most ${maxBytes.toLocaleString('en-US')} bytes.`)
    if (stat.size > maxBytes) throw tooLarge()
    const bytes = Buffer.alloc(maxBytes + 1)
    let offset = 0
    while (offset < bytes.length) {
      const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, offset)
      if (!bytesRead) break
      offset += bytesRead
    }
    if (offset > maxBytes) throw tooLarge()
    return JSON.parse(bytes.toString('utf8', 0, offset))
  } finally { await file.close() }
}

function makeLink(envelope: unknown) {
  return linkForEncodedHandoff(deflateRawSync(JSON.stringify(envelope)).toString('base64url'))
}

function linkResult(link: string | null, optedIn = true) {
  return !link && optedIn
    ? { link, reason: 'link-too-long', message: FILE_FALLBACK }
    : { link }
}

async function main() {
  const { values } = parseArgs({
    options: { input: { type: 'string' }, output: { type: 'string' }, link: { type: 'boolean' }, 'link-from': { type: 'string' } },
  })
  const backupPath = values['link-from']
  if (backupPath) {
    if (values.input || values.output || values.link) throw new Error('Use --link-from FILE on its own.')
    let input: unknown
    try {
      input = await readJson(backupPath, MAX_BACKUP_BYTES)
    } catch (error) {
      if (!(error instanceof InputTooLarge)) throw error
      console.log(JSON.stringify({ file: backupPath, link: null, reason: 'backup-too-large', message: FILE_FALLBACK }))
      return
    }
    const link = makeLink(envelopeFromBackup(input))
    console.log(JSON.stringify({ file: backupPath, ...linkResult(link) }))
    return
  }
  if (!values.input || !values.output) {
    throw new Error('Usage: node prepare-reparteix.mjs --input DRAFT.json --output NAME.reparteix.json [--link] or --link-from NAME.reparteix.json')
  }
  const { envelope, backup, balances, settlements } = prepareHandoff(await readJson(values.input, MAX_DRAFT_BYTES), new Date(), randomUUID)
  const link = values.link ? makeLink(envelope) : null
  await writeFile(values.output, JSON.stringify(backup, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
  console.log(JSON.stringify({ currency: envelope.group.currency, balances, settlements, file: values.output, ...linkResult(link, !!values.link) }))
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'Could not prepare the split.')
  process.exitCode = 1
})
