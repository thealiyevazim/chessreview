import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { buildBook } from './openings.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const target = `${root}public/openings/`
mkdirSync(target, { recursive: true })
writeFileSync(`${target}book.json`, JSON.stringify(buildBook(`${root}data/openings`)))
copyFileSync(`${root}data/openings/COPYING.txt`, `${target}COPYING.txt`)
