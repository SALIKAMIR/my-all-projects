import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const root = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  root: path.join(root, 'frontend'),
  plugins: [react(), tailwindcss(), cloudflare()],
  resolve: {
    alias: {
      '@': path.join(root, 'frontend', 'src'),
      '@shared': path.join(root, 'shared'),
    },
  },
  server: { port: 5327, strictPort: true },
  build: { outDir: path.join(root, 'dist'), emptyOutDir: true },
})
