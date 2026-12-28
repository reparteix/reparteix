import { randomUUID } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { deflateRawSync } from 'node:zlib'
import { linkForEncodedHandoff, prepareHandoff } from '../src/agent/handoff'

async function main() {
  const { values } = parseArgs({
    options: { input: { type: 'string' }, output: { type: 'string' }, link: { type: 'boolean' } },
  })
  if (!values.input || !values.output) {
    throw new Error('Usage: node prepare-reparteix.mjs --input DRAFT.json --output NAME.reparteix.json [--link]')
  }
  const draft = await readFile(values.input)
  if (draft.length > 256_000) throw new Error('Draft is too large.')
  const { envelope, backup, balances, settlements } = prepareHandoff(JSON.parse(draft.toString('utf8')), new Date(), randomUUID)
  const link = values.link
    ? linkForEncodedHandoff(deflateRawSync(JSON.stringify(envelope)).toString('base64url'))
    : null
  await writeFile(values.output, JSON.stringify(backup, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
  console.log(JSON.stringify({ currency: envelope.group.currency, balances, settlements, file: values.output, link }))
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : 'Could not prepare the split.')
  process.exitCode = 1
})
