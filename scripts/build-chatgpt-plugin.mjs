import { spawnSync } from 'node:child_process'
import { copyFile, cp, mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'vite'

const output = resolve(process.argv[2] ?? 'dist-chatgpt/reparteix-chatgpt.zip')
const stage = await mkdtemp(join(tmpdir(), 'reparteix-chatgpt-'))
try {
  const skill = join(stage, 'skills', 'reparteix')
  const bundle = join(skill, 'scripts')
  await mkdir(bundle, { recursive: true })
  await copyFile('SKILL.md', join(skill, 'SKILL.md'))
  await cp('references', join(skill, 'references'), { recursive: true })
  await mkdir(join(stage, 'assets'))
  await copyFile('public/pwa-192x192.png', join(stage, 'assets', 'logo.png'))
  await copyFile('plugins/chatgpt/plugin.json', join(stage, 'plugin.json'))
  await build({
    configFile: false,
    publicDir: false,
    resolve: { alias: { '@': resolve('src') } },
    ssr: { noExternal: ['zod'] },
    build: {
      ssr: 'scripts/prepare-reparteix.ts',
      outDir: bundle,
      emptyOutDir: false,
      target: 'node18',
      rolldownOptions: { output: { entryFileNames: 'prepare-reparteix.mjs' } },
    },
  })
  const { error, status } = spawnSync('python3', [
    '-c',
    'from pathlib import Path; import sys, zipfile\nroot, out = map(Path, sys.argv[1:]); out.parent.mkdir(parents=True, exist_ok=True)\nwith zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:\n    for path in sorted(root.rglob("*")):\n        if path.is_file(): z.write(path, path.relative_to(root))',
    stage, output,
  ], { stdio: 'inherit' })
  if (error || status !== 0) throw error ?? new Error('Plugin packaging failed')
  console.log(output)
} finally {
  await rm(stage, { recursive: true, force: true })
}
