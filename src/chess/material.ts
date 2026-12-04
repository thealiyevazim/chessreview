import { Chess, type PieceSymbol, type Square } from 'chess.js'
import type { Color } from '../types/game'

export const PIECE_VALUES: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

/** Material of `color` minus material of the opponent, in pawn units. */
export function materialBalance(fen: string, color: Color): number {
  let balance = 0
  for (const char of fen.split(' ')[0] ?? '') {
    const value = PIECE_VALUES[char.toLowerCase() as PieceSymbol]
    if (value === undefined) continue
    const owner = char === char.toUpperCase() ? 'w' : 'b'
    balance += owner === color ? value : -value
  }
  return balance
}

/**
 * Static exchange evaluation: what the side to move can win by capturing on `square`,
 * when both sides keep recapturing only while it pays. Only legal captures are considered.
 */
export function exchangeGain(fen: string, square: Square): number {
  const chess = new Chess(fen)
  const captures = chess
    .moves({ verbose: true })
    .filter((move) => move.to === square && move.captured)
    .sort((a, b) => PIECE_VALUES[a.piece] - PIECE_VALUES[b.piece])
  const capture = captures[0]
  if (!capture?.captured) return 0
  return Math.max(0, PIECE_VALUES[capture.captured] - exchangeGain(capture.after, square))
}
