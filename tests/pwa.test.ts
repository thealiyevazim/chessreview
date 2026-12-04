import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { writeServiceWorker } from '../scripts/service-worker.mjs'

const template = fileURLToPath(new URL('../src/pwa/sw.js', import.meta.url))
const made: string[] = []

function dist(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), 'sw-'))
  made.push(dir)
  mkdirSync(join(dir, 'engines'))
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content)
  return dir
}

const worker = (dir: string) => readFileSync(join(dir, 'sw.js'), 'utf8')
const version = (dir: string) => /VERSION = '([0-9a-f]{12})'/.exec(worker(dir))?.[1]

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })))

describe('service worker build', () => {
  it('lists every built file except itself', () => {
    const dir = dist({ 'index.html': 'a', 'engines/engine.wasm': 'b', 'sw.js': 'old' })
    expect(writeServiceWorker(dir, template)).toEqual(['/engines/engine.wasm', '/index.html'])
    expect(worker(dir)).not.toContain('__FILES__')
    expect(version(dir)).toBeDefined()
  })

  it('changes the version only when a file changes', () => {
    const first = dist({ 'index.html': 'a' })
    const same = dist({ 'index.html': 'a' })
    const changed = dist({ 'index.html': 'b' })
    for (const dir of [first, same, changed]) writeServiceWorker(dir, template)
    expect(version(same)).toBe(version(first))
    expect(version(changed)).not.toBe(version(first))
  })
})

describe('manifest', () => {
  it('points at icons that exist with the declared size', () => {
    const file = (path: string) => readFileSync(new URL(`../public${path}`, import.meta.url))
    const manifest = JSON.parse(file('/manifest.webmanifest').toString()) as { icons: { src: string; sizes: string }[] }
    for (const icon of manifest.icons) {
      const png = file(icon.src)
      expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(icon.sizes)
    }
  })
})

describe('web server configuration', () => {
  it('sends the same security headers as the preview server', () => {
    const headers = JSON.parse(readFileSync(new URL('../scripts/security-headers.json', import.meta.url), 'utf8')) as Record<string, string>
    const caddy = readFileSync(new URL('../deploy/Caddyfile', import.meta.url), 'utf8')
    for (const [name, value] of Object.entries(headers)) expect(caddy).toContain(`${name} "${value}"`)
  })
})
