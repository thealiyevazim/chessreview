import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { serviceWorker } from './scripts/service-worker.mjs'

// The preview server sends the same security headers as the production web server.
const headers = JSON.parse(readFileSync(new URL('./scripts/security-headers.json', import.meta.url), 'utf8')) as Record<string, string>

export default defineConfig({
  plugins: [react(), serviceWorker()],
  preview: { headers },
})
