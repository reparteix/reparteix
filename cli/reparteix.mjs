#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { chmod, mkdir, readFile, readdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const origin = 'http://reparteix.localhost'
const runtimePath = fileURLToPath(new URL('./dist/runtime.js', import.meta.url))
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

  browser install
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
  --data-dir DIR      Use a separate persistent profile (or REPARTEIX_DATA_DIR)
  --browser PATH      Use an installed Chromium (or REPARTEIX_BROWSER)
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
      browser: { type: 'string' },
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
  if (command === 'browser install' && args.length === 0) {
    const require = createRequire(import.meta.url)
    const cli = join(dirname(require.resolve('playwright-core/package.json')), 'cli.js')
    const result = spawnSync(process.execPath, [cli, 'install', 'chromium', '--only-shell'], { stdio: 'inherit' })
    if (result.error) throw result.error
    process.exitCode = result.status ?? 1
    return
  }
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
  const profile = join(dataDir, 'chromium')
  const assets = new Map(await Promise.all((await readdir(dirname(runtimePath)))
    .filter(name => name.endsWith('.js'))
    .map(async name => ['/' + name, await readFile(join(dirname(runtimePath), name))])))
  if (!assets.has('/runtime.js')) throw new Error('Missing CLI build: run npm run build:cli before packing')
  await mkdir(profile, { recursive: true, mode: 0o700 })
  await chmod(profile, 0o700)
  const { chromium } = await import('playwright-core')
  const browserPath = values.browser ?? process.env.REPARTEIX_BROWSER
  let context
  try {
    context = await chromium.launchPersistentContext(profile, {
      executablePath: browserPath || undefined,
      headless: true,
      // Do not silently downgrade sandboxing to make a host work.
      chromiumSandbox: true,
      serviceWorkers: 'block',
    })
  } catch (error) {
    if (error.message.includes("Executable doesn't exist")) throw new Error('Run reparteix browser install or pass --browser PATH')
    if (/ProcessSingleton|profile.*in use/i.test(error.message)) throw new Error('Another command is using this profile. Wait for it to finish or use --data-dir.')
    throw error
  }
  try {
    // The virtual origin has no network address. An explicitly configured
    // signalling host may be on LAN/loopback, so grant only this page origin
    // the browser permission for that invocation.
    if (options.syncConfig?.peerJs?.host) {
      await context.grantPermissions(['local-network-access'], { origin })
    }
    await context.route(origin + '/**', async route => {
      const url = route.request().url()
      if (url === origin + '/') {
        await route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>Reparteix CLI</title>' })
      } else if (assets.has(new URL(url).pathname)) {
        await route.fulfill({ contentType: 'text/javascript', body: assets.get(new URL(url).pathname) })
      } else await route.abort()
    })
    const page = context.pages()[0] ?? await context.newPage()
    await page.exposeFunction('reparteixProgress', state => {
      if (state === 'waiting-for-peer') console.error('Waiting for a peer. Start sync on the other device.')
    })
    await page.goto(origin)
    const response = await page.evaluate(async opts => {
      try {
        const { execute } = await import('/runtime.js')
        return { result: (await execute(opts, globalThis.reparteixProgress)) ?? { ok: true } }
      } catch (error) {
        return { error: error instanceof Error ? error.message : 'Command failed' }
      }
    }, options)
    if (response.error) throw new Error(response.error)
    console.log(JSON.stringify(response.result))
  } finally {
    await context.close()
  }
}

main().catch(error => {
  console.error('reparteix: ' + error.message)
  process.exitCode ||= 1
})
