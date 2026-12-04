// Copies the Stockfish WASM build and its license out of node_modules so that
// the application serves the engine from its own origin (no CDN).
import { copyFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const source = `${root}node_modules/stockfish/`
const target = `${root}public/engines/`

mkdirSync(target, { recursive: true })
for (const file of ['bin/stockfish-19-lite-single.js', 'bin/stockfish-19-lite-single.wasm', 'Copying.txt']) {
  copyFileSync(source + file, target + file.split('/').pop())
}
