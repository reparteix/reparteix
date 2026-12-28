import { randomUUID } from 'node:crypto'
import { open, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { deflateRawSync } from 'node:zlib'
import { envelopeFromBackup, linkForEncodedHandoff, prepareHandoff } from '../src/agent/handoff'

const MAX_BYTES = 256_000
async function readJson(path: string) {
  const file = await open(path, 'r')
  try {
    const stat = await file.stat()
    if (!stat.isFile() || stat.size > MAX_BYTES) throw new Error('Input must be a regular file of at most 256,000 bytes.')
    const bytes = Buffer.alloc(MAX_BYTES + 1)
    let offset = 0
    while (offset < bytes.length) {
      const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, offset)
      if (!bytesRead) break
      offset += bytesRead
    }
    if (offset > MAX_BYTES) throw new Error('Input file is too large.')
    return JSON.parse(bytes.toString('utf8', 0, offset))
  } finally { await file.close() }
}

function makeLink(envelope: unknown) {
  return linkForEncodedHandoff(deflateRawSync(JSON.stringify(envelope)).toString('base64url'))
}

async function main() {
  const { values } = parseArgs({
    options: { input: { type: 'string' }, output: { type: 'string' }, link: { type: 'boolean' }, 'link-from': { type: 'string' } },
  })
  if (values['link-from']) {
    if (values.input || values.output || values.link) throw new Error('Use --link-from FILE on its own.')
    const link = makeLink(envelopeFromBackup(await readJson(values['link-from'])))
    console.log(JSON.stringify({ file: values['link-from'], link }))
    return
  }
  if (!values.input || !values.output) {
    throw new Error('Usage: node prepare-reparteix.mjs --input DRAFT.json --output NAME.reparteix.json [--link] or --link-from NAME.reparteix.json')
  }
  const { envelope, backup, balances, settlements } = prepareHandoff(await readJson(values.input), new Date(), randomUUID)
  const link = values.link ? makeLink(envelope) : null
  await writeFile(values.output, JSON.stringify(backup, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
  console.log(JSON.stringify({ currency: envelope.group.currency, balances, settlements, file: values.output, link }))
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'Could not prepare the split.')
  process.exitCode = 1
})
