import type { TerminalState } from './position'
import type { Color } from '../types/game'

/**
 * Engine score. `cp` is in centipawns; `mate` is the number of moves until mate,
 * positive when the side of reference is mating. A mate is never converted to centipawns.
 */
export type Score = { type: 'cp'; value: number } | { type: 'mate'; value: number }

/** Evaluation of a position, always from White's point of view. */
export type Evaluation = Score | { type: 'terminal'; state: TerminalState }

/** UCI scores are relative to the side to move; this normalizes them to White. */
export function toWhitePerspective(score: Score, turn: Color): Score {
  if (turn === 'w' || score.value === 0) return score
  return { type: score.type, value: -score.value }
}

export function formatEvaluation(evaluation: Evaluation): string {
  if (evaluation.type === 'terminal') {
    const { winner } = evaluation.state
    if (winner === null) return '½-½'
    return winner === 'w' ? '1-0' : '0-1'
  }
  const sign = evaluation.value > 0 ? '+' : evaluation.value < 0 ? '-' : ''
  if (evaluation.type === 'mate') return `${sign}M${Math.abs(evaluation.value)}`
  return `${sign}${(Math.abs(evaluation.value) / 100).toFixed(2)}`
}

/** Share of the evaluation bar that belongs to White, from 0 to 1. Used for display only. */
export function whiteShare(evaluation: Evaluation): number {
  if (evaluation.type === 'terminal') {
    const { winner } = evaluation.state
    return winner === null ? 0.5 : winner === 'w' ? 1 : 0
  }
  if (evaluation.type === 'mate') return evaluation.value > 0 ? 1 : 0
  return 1 / (1 + Math.exp(-evaluation.value / 270))
}
