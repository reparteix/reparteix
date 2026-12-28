import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  publicDir: false,
  build: {
    lib: {
      entry: 'src/cli/runtime.ts',
      formats: ['es'],
      fileName: () => 'runtime.js',
    },
    outDir: 'cli/dist',
  },
})
