// Vite plugin: writes dist/sw.js with the list of built files and a version derived from their contents.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'

const list = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? list(join(dir, entry.name)) : [join(dir, entry.name)]))

export function writeServiceWorker(dist, template) {
  const files = list(dist)
    .filter((path) => !path.endsWith(`${sep}sw.js`) && !path.endsWith('.DS_Store'))
    .sort()
  const source = readFileSync(template, 'utf8')
  const hash = createHash('sha256').update(source)
  const urls = files.map((path) => {
    const url = `/${relative(dist, path).split(sep).join('/')}`
    hash.update(url).update(readFileSync(path))
    return url
  })
  writeFileSync(join(dist, 'sw.js'), source.replace("'__VERSION__'", `'${hash.digest('hex').slice(0, 12)}'`).replace('__FILES__', JSON.stringify(urls)))
  return urls
}

export function serviceWorker() {
  let root
  let dist
  return {
    name: 'chessreview-service-worker',
    apply: 'build',
    configResolved(config) {
      root = config.root
      dist = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      writeServiceWorker(dist, resolve(root, 'src/pwa/sw.js'))
    },
  }
}
