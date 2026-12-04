import { describe, expect, it } from 'vitest'
import { buildBook } from '../scripts/openings.mjs'
import { reviewMove } from '../src/chess/move-classifier'
import { findOpening } from '../src/chess/openings'
import { parseGame } from '../src/chess/pgn-parser'
import type { PositionAnalysis } from '../src/engine/engine.types'

const book = buildBook('data/openings')

describe('opening database', () => {
  it('covers every ECO code from A00 to E99', () => {
    const codes = new Set(Object.values(book).flatMap((entry) => (entry ? [entry[0]] : [])))
    const wanted = [...'ABCDE'].flatMap((letter) => Array.from({ length: 100 }, (_, i) => `${letter}${String(i).padStart(2, '0')}`))
    expect(wanted.filter((code) => !codes.has(code))).toEqual([])
  })

  it('names an opening and finds the first move outside theory', () => {
    const info = findOpening(book, parseGame('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 h5 5. h3 *'))
    expect(info.eco).toMatch(/^C/)
    expect(info.name).toContain('Ruy Lopez')
    expect(info.deviation?.move.san).toBeDefined()
    expect(info.theoryPlies).toBe(info.deviation!.move.ply - 1)
    expect(info.deviation!.alternatives).toContain('Nf6')
  })

  it('claims nothing for a game from a custom position', () => {
    const info = findOpening(book, parseGame('[SetUp "1"]\n[FEN "7k/8/8/8/8/8/P7/K7 w - - 0 1"]\n\n1. a3'))
    expect(info).toEqual({ eco: null, name: null, theoryPlies: 0, deviation: null })
  })

  it('marks a sound theory move as Book but not a costly one', () => {
    const move = parseGame('1. e4').moves[0]!
    const position = (fen: string, uci: string, value: number): PositionAnalysis => ({
      fen, evaluation: { type: 'cp', value }, bestMove: uci, lines: [{ depth: 10, score: { type: 'cp', value }, pv: [uci] }], depth: 10, nodes: 1, timeMs: 1,
    })
    const review = (after: number) =>
      reviewMove({ move, before: position(move.fenBefore, 'd2d4', 30), after: position(move.fenAfter, 'e7e5', after), inBook: true })
    expect(review(25).category).toBe('book')
    expect(review(-300)).toMatchObject({ category: 'blunder', inBook: true })
  })
})
