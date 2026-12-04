import type { Evaluation } from '../chess/evaluation'

export type Category =
  | 'brilliant'
  | 'great'
  | 'book'
  | 'best'
  | 'excellent'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'miss'
  | 'forced'

export interface MoveReview {
  ply: number
  category: Category
  /** Evaluation loss in pawns for the player who moved. Null when a mate score is involved. */
  loss: number | null
  /** Lost winning chance, 0 to 1. */
  winDrop: number
  /** 0 to 100. Null for forced moves, which say nothing about the player. */
  accuracy: number | null
  isBest: boolean
  /** The move is part of the opening database. */
  inBook: boolean
  bestMove: string | null
  evalBefore: Evaluation
  evalAfter: Evaluation
}
