// Draws the application icons (a knight on the theme colour) into public/icons.
// The PNG files are committed; run `node scripts/make-icons.mjs` after changing the drawing.
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { crc32, deflateSync } from 'node:zlib'

const BACKGROUND = [20, 23, 28]
const FOREGROUND = [47, 191, 155]
// Outlines on a 100 × 100 grid.
const KNIGHT = [
  [30, 74], [32, 62], [40, 54], [48, 47], [47, 43], [38, 49], [30, 52], [23, 47], [24, 42], [37, 28], [43, 24],
  [45, 14], [52, 22], [62, 26], [70, 36], [73, 48], [71, 62], [68, 74],
]
const BASE = [[26, 77], [74, 77], [74, 85], [26, 85]]
const EYE = { x: 45, y: 33, r: 2.8 }

function inside(points, x, y) {
  let hit = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i]
    const [xj, yj] = points[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}

const painted = (x, y) => (inside(KNIGHT, x, y) && Math.hypot(x - EYE.x, y - EYE.y) > EYE.r) || inside(BASE, x, y)

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), body.length + 4)
  return out
}

/** `scale` shrinks the drawing towards the centre, for the safe zone of maskable icons. */
function png(size, scale) {
  const samples = 4
  const rows = Buffer.alloc(size * (size * 3 + 1))
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let covered = 0
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const x = ((px + (sx + 0.5) / samples) / size * 100 - 50) / scale + 50
          const y = ((py + (sy + 0.5) / samples) / size * 100 - 50) / scale + 50
          if (painted(x, y)) covered++
        }
      }
      const alpha = covered / samples ** 2
      const offset = py * (size * 3 + 1) + 1 + px * 3
      BACKGROUND.forEach((value, i) => (rows[offset + i] = Math.round(value + (FOREGROUND[i] - value) * alpha)))
    }
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header.set([8, 2, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])
}

const target = fileURLToPath(new URL('../public/icons/', import.meta.url))
mkdirSync(target, { recursive: true })
for (const [name, size, scale] of [['icon-192', 192, 1], ['icon-512', 512, 1], ['maskable-512', 512, 0.8], ['apple-touch-icon', 180, 0.95], ['favicon-48', 48, 1.1]]) {
  writeFileSync(`${target}${name}.png`, png(size, scale))
}
