import { Chess } from 'chess.js'
import type { GameMove, ParsedGame } from '../types/game'

/** Position (FEN without move counters) to 0, or to [ECO code, name] where a named line ends. */
export type OpeningBook = Record<string, 0 | [string, string]>

export interface OpeningInfo {
  eco: string | null
  name: string | null
  /** Number of half-moves, from the start, that stay inside the database. */
  theoryPlies: number
  /** The first move that left theory, with the moves the database knows instead. */
  deviation: { move: GameMove; alternatives: string[] } | null
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -'
const epd = (fen: string) => fen.split(' ').slice(0, 4).join(' ')

export function bookMoves(book: OpeningBook, fen: string): string[] {
  return new Chess(fen)
    .moves({ verbose: true })
    .filter((move) => book[epd(move.after)] !== undefined)
    .map((move) => move.san)
}

export function findOpening(book: OpeningBook, game: ParsedGame): OpeningInfo {
  const info: OpeningInfo = { eco: null, name: null, theoryPlies: 0, deviation: null }
  // Theory only applies to games that start from the normal position.
  if (epd(game.startFen) !== START) return info
  for (const move of game.moves) {
    const entry = book[epd(move.fenAfter)]
    if (entry === undefined) {
      info.deviation = { move, alternatives: bookMoves(book, move.fenBefore) }
      break
    }
    info.theoryPlies = move.ply
    if (entry !== 0) [info.eco, info.name] = entry
  }
  return info
}
