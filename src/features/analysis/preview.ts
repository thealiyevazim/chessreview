import type { Evaluation } from '../../chess/evaluation'
import type { VariationStep } from '../../chess/variations'

/** An engine line being played through on the board, away from the game. */
export interface Preview {
  /** Index of the game position the line starts from. */
  base: number
  steps: VariationStep[]
  index: number
  evaluation: Evaluation
}
