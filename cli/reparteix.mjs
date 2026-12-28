#!/usr/bin/env node
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const commands = new Map(Object.entries({
  'group list': [0], 'group show': [1], 'group create': [1, 2], 'group update': [1, 1, true],
  'group duplicate': [1, 2], 'group archive': [1], 'group restore': [1], 'group delete': [1],
  'member list': [1], 'member add': [2], 'member rename': [3], 'member delete': [2],
  'expense list': [1], 'expense add': [1, 1, true], 'expense update': [2, 2, true],
  'expense delete': [2], 'expense archive': [2], 'expense restore': [2], 'expense archive-settled': [1],
  'payment list': [1], 'payment add': [1, 1, true], 'payment update': [2, 2, true], 'payment delete': [2],
  'balance list': [1], 'balance settlements': [1], 'balance netting': [1], 'activity list': [1],
  'backup export': [1], 'backup import': [0, 0, true],
  'sync join': [0], 'sync host': [1], 'sync run': [1], 'sync link': [1], 'sync forget': [1],
}))

function printHelp() {
  console.log(`Usage: reparteix <resource> <action> [arguments] [options]

  group    list | show GROUP | create NAME [EUR] | update GROUP --json FILE
           duplicate GROUP [NAME] | archive GROUP | restore GROUP | delete GROUP
  member   list GROUP | add GROUP NAME | rename GROUP MEMBER NAME | delete GROUP MEMBER
  expense  list GROUP | add GROUP --json FILE | update GROUP EXPENSE --json FILE
           delete GROUP EXPENSE | archive GROUP EXPENSE | restore GROUP EXPENSE | archive-settled GROUP
  payment  list GROUP | add GROUP --json FILE | update GROUP PAYMENT --json FILE | delete GROUP PAYMENT
  balance  list GROUP | settlements GROUP | netting GROUP
  activity list GROUP
  backup   export GROUP | import --json FILE
  sync     join --stdin | host GROUP [--stdin] | run GROUP [--stdin]
           link GROUP [--stdin] [--app-url URL] | forget GROUP

  --json FILE         Read the JSON payload (use - for stdin)
  --stdin             Read a sync invitation or passphrase, not command-line arguments
  --data-dir DIR      Use a separate local store (or REPARTEIX_DATA_DIR)
  --sync-config FILE  Override PeerJS / ICE configuration
  --timeout SECONDS   Sync deadline (default: 180)

Writes JSON to stdout and errors/status to stderr. See the package README for examples.`)
}

async function input() {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  return Buffer.concat(chunks).toString('utf8')
}

async function json(path) {
  const value = path === '-' ? await input() : await readFile(path, 'utf8')
  try { return JSON.parse(value) } catch { throw new Error('Invalid JSON input') }
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
      stdin: { type: 'boolean' },
      json: { type: 'string' },
      'data-dir': { type: 'string' },
      'sync-config': { type: 'string' },
      'app-url': { type: 'string' },
      timeout: { type: 'string' },
    },
  })
  if (values.version) {
    console.log(JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8')).version)
    return
  }
  if (values.help || positionals.length === 0) return printHelp()
  const [resource, action, ...args] = positionals
  const command = resource + ' ' + action
  const spec = commands.get(command)
  if (!spec) throw new Error('Unknown command. Run reparteix --help')
  const [min, max = min, needsData = false] = spec
  if (args.length < min || args.length > max) throw new Error('Wrong number of arguments. Run reparteix --help')
  if (needsData !== Boolean(values.json)) throw new Error(needsData ? 'Provide a payload with --json FILE' : '--json is not valid for this command')
  const transfer = resource === 'sync' && ['join', 'run', 'host'].includes(action)
  if ((values['sync-config'] || values.timeout) && !transfer) throw new Error('--sync-config and --timeout are only for WebRTC transfers')
  if (values['app-url'] && command !== 'sync link') throw new Error('--app-url is only for sync link')
  if (values.stdin && !transfer && command !== 'sync link') throw new Error('--stdin is only for sync invitations or passphrases')
  if (command === 'sync join' && !values.stdin) throw new Error('Pipe an invitation to sync join --stdin')
  const seconds = Number(values.timeout ?? 180)
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 3600) throw new Error('Timeout must be between 1 and 3600 seconds')
  let secret
  if (values.stdin) {
    // Drop the input line ending but leave spaces in a passphrase intact.
    secret = (await input()).replace(/\r?\n$/, '')
    if (command === 'sync join') secret = secret.trim()
  }
  const options = {
    command, args, secret, timeoutMs: seconds * 1000, appUrl: values['app-url'],
    data: values.json ? await json(values.json) : undefined,
    syncConfig: values['sync-config'] ? await json(values['sync-config']) : undefined,
  }
  const dataDir = resolve(values['data-dir'] ?? process.env.REPARTEIX_DATA_DIR
    ?? join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), 'reparteix-cli'))
  await mkdir(dataDir, { recursive: true, mode: 0o700 })
  const { default: lockfile } = await import('proper-lockfile')
  let unlock
  try {
    unlock = await lockfile.lock(dataDir)
  } catch (error) {
    if (error.code === 'ELOCKED') throw new Error('Another command is using this data directory. Wait for it to finish or use --data-dir.')
    throw error
  }
  let native
  try {
    await import('fake-indexeddb/auto')
    if (transfer) {
      // PeerJS uses standards APIs. Node supplies WebSocket and Web Crypto;
      // libdatachannel supplies RTCDataChannel and RTCPeerConnection.
      const rtc = await import('node-datachannel/polyfill')
      native = await import('node-datachannel')
      Object.assign(globalThis, rtc.default, { location: new URL('http://localhost/') })
    }
    const path = join(dataDir, 'state.json')
    let state
    try { state = JSON.parse(await readFile(path, 'utf8')) }
    catch (error) {
      if (error.code !== 'ENOENT') throw new Error('Could not read the CLI store: ' + error.message)
    }
    if (state && (state.version !== 1 || !state.secrets || typeof state.secrets !== 'object')) {
      throw new Error('Unsupported CLI store format')
    }
    const secrets = new Map(Object.entries(state?.secrets ?? {}))
    // Storage bridge for the shared passphrase helper. No browser process,
    // rendering engine, server, or DOM is involved.
    globalThis.window = { localStorage: {
      getItem: key => secrets.get(key) ?? null,
      setItem: (key, value) => secrets.set(key, value),
      removeItem: key => secrets.delete(key),
    } }
    const { db, execute } = await import('./dist/runtime.js')
    if (state) {
      await db.transaction('rw', db.tables, async () => {
        for (const table of db.tables) {
          if (!Array.isArray(state.tables?.[table.name])) throw new Error('Invalid CLI store table: ' + table.name)
          await table.bulkAdd(state.tables[table.name])
        }
      })
    }
    const result = await execute(options, async status => {
      if (status === 'waiting-for-peer') console.error('Waiting for a peer. Start sync on the other device.')
    })
    if (!/^(.* (list|show|settlements|netting)|backup export|sync link)$/.test(command)) {
      const tables = Object.fromEntries(await Promise.all(db.tables.map(async table => [table.name, await table.toArray()])))
      await writeState(path, { version: 1, tables, secrets: Object.fromEntries(secrets) })
    }
    db.close()
    console.log(JSON.stringify(result ?? { ok: true }))
  } finally {
    try { native?.cleanup() } finally { await unlock() }
  }
}

async function writeState(path, state) {
  const temp = path + '.' + randomUUID() + '.tmp'
  try {
    const file = await open(temp, 'wx', 0o600)
    try {
      await file.writeFile(JSON.stringify(state) + '\n')
      await file.sync()
    } finally { await file.close() }
    await rename(temp, path)
  } finally {
    await unlink(temp).catch(error => { if (error.code !== 'ENOENT') throw error })
  }
}

main().catch(error => {
  console.error('reparteix: ' + error.message)
  process.exitCode ||= 1
})
