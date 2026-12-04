import type { MoveReview } from '../types/review'
import type { Color, GameMove } from '../types/game'

/** Winning chance (0 to 1) for a centipawn score, using the logistic curve published by Lichess. */
export function winChance(cp: number): number {
  return 1 / (1 + Math.exp(-0.00368208 * cp))
}

/** Accuracy of one move from the winning chance it gave away (curve published by Lichess). */
export function moveAccuracy(winDrop: number): number {
  const value = 103.1668 * Math.exp(-0.04354 * Math.max(0, winDrop) * 100) - 3.1669
  return Math.min(100, Math.max(0, value))
}

/** Lowest value a single move contributes to the harmonic mean. */
const HARMONIC_FLOOR = 10

/**
 * ChessReview Accuracy of a set of moves: halfway between the arithmetic and the harmonic mean.
 * The harmonic part makes serious errors count; its floor stops one disaster from deciding everything.
 */
export function combineAccuracy(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const arithmetic = values.reduce((sum, value) => sum + value, 0) / values.length
  const harmonic = values.length / values.reduce((sum, value) => sum + 1 / Math.max(HARMONIC_FLOOR, value), 0)
  return (arithmetic + harmonic) / 2
}

export function gameAccuracy(
  moves: readonly GameMove[],
  reviews: readonly (MoveReview | undefined)[],
  color?: Color,
): number | null {
  const values = moves.flatMap((move, index) => {
    const accuracy = reviews[index]?.accuracy
    return (color && move.color !== color) || accuracy === null || accuracy === undefined ? [] : [accuracy]
  })
  return combineAccuracy(values)
}
