/** Every number the classification depends on. See docs/classification.md. */
export interface ReviewConfig {
  /** Largest evaluation loss, in pawns, for each category. Anything above `mistake` is a blunder. */
  loss: { excellent: number; good: number; inaccuracy: number; mistake: number }
  /** A category is softened when the lost winning chance stays below these values. */
  winDropCap: { good: number; inaccuracy: number; mistake: number }
  great: { minGapToSecond: number; minWinAfter: number }
  brilliant: { minSacrifice: number; minWinAfter: number; maxWinOfSecond: number }
  miss: { minOpponentDrop: number; minWinAvailable: number; minOwnDrop: number; minWinAfter: number }
  /** A missed forced mate is a miss while the evaluation stays at least this good (centipawns). */
  missedMateStillWinningCp: number
}

export const DEFAULT_REVIEW_CONFIG: ReviewConfig = {
  loss: { excellent: 0.1, good: 0.25, inaccuracy: 0.6, mistake: 1.5 },
  winDropCap: { good: 0.02, inaccuracy: 0.05, mistake: 0.1 },
  great: { minGapToSecond: 0.15, minWinAfter: 0.4 },
  brilliant: { minSacrifice: 2, minWinAfter: 0.5, maxWinOfSecond: 0.97 },
  miss: { minOpponentDrop: 0.1, minWinAvailable: 0.65, minOwnDrop: 0.1, minWinAfter: 0.35 },
  missedMateStillWinningCp: 300,
}
