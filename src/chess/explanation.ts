import type { PositionAnalysis } from '../engine/engine.types'
import type { GameMove } from '../types/game'
import type { MoveReview } from '../types/review'
import type { Finding } from './tactics'
import { formatEvaluation } from './evaluation'
import { materialBalance } from './material'
import { replayVariation, type VariationStep } from './variations'

const side = (color: 'w' | 'b') => (color === 'w' ? 'White' : 'Black')

/** The first part of a line that does not end in the middle of an exchange. */
function quietPrefix(steps: VariationStep[], length: number): VariationStep[] | null {
  for (let end = Math.min(length, steps.length); end <= steps.length; end++) {
    if (!steps[end]?.san.includes('x') && !steps[end - 1]?.san.includes('x')) return steps.slice(0, end)
  }
  return null
}

/** Statements that follow directly from the engine data and the rules. No guessed motives. */
export function explainMove(
  move: GameMove,
  review: MoveReview,
  before: PositionAnalysis,
  after: PositionAnalysis,
): string[] {
  const mover = side(move.color)
  const opponent = side(move.color === 'w' ? 'b' : 'w')
  if (review.category === 'forced') return ['This was the only legal move.']
  if (after.evaluation.type === 'terminal' && after.evaluation.state.winner === move.color) return ['This move is checkmate.']
  if (review.category === 'book') return ['This move is in the opening database.']
  if (review.isBest) {
    const text = [`This is the engine’s first choice.`]
    if (review.category === 'brilliant') text.push('It gives up material, and the engine still approves.')
    if (review.category === 'great') text.push('The second-best move in the search was clearly worse.')
    return text
  }

  const text: string[] = review.inBook ? ['The opening database knows this move, but the engine considers it a serious concession.'] : []
  const best = review.bestMove ? replayVariation(before.fen, [review.bestMove])[0] : undefined
  if (best) {
    const cost = review.loss === null ? '' : `, ${review.loss.toFixed(2)} pawns worse`
    text.push(
      review.loss !== null && review.loss <= 0.1
        ? `${move.san} is about as good as the engine’s choice, ${best.san}.`
        : `The engine prefers ${best.san} (${formatEvaluation(review.evalBefore)}). ${move.san} leads to ${formatEvaluation(review.evalAfter)}${cost}.`,
    )
  }

  const sign = move.color === 'w' ? 1 : -1
  const { evalBefore: was, evalAfter: now } = review
  if (was.type === 'mate' && was.value * sign > 0 && !(now.type === 'mate' && now.value * sign > 0)) {
    text.push(`${mover} had a forced mate in ${Math.abs(was.value)} and let it go.`)
  }
  if (now.type === 'mate' && now.value * sign < 0 && !(was.type === 'mate' && was.value * sign < 0)) {
    text.push(`It allows ${opponent} to force mate in ${Math.abs(now.value)}.`)
  }

  const replyLine = replayVariation(after.fen, after.lines[0]?.pv ?? [])
  const reply = replyLine[0]
  if (reply) {
    text.push(`${opponent}’s best reply is ${reply.san}.`)
    const window = quietPrefix(replyLine, 5)
    const end = window?.at(-1)
    if (end) {
      const lost = materialBalance(move.fenBefore, move.color) - materialBalance(end.fen, move.color)
      if (lost > 0 && review.winDrop >= 0.05) {
        text.push(`In the engine line ${mover} ends up ${lost} ${lost === 1 ? 'point' : 'points'} of material down compared with before the move.`)
      }
    }
  }
  return text
}

/**
 * One short remark about a move: the most important thing the engine data and the rules show.
 * Null when the verdict says enough by itself.
 */
export function adviseMove(
  move: GameMove,
  review: MoveReview,
  after: PositionAnalysis,
  findings: readonly Finding[],
): string | null {
  if (after.evaluation.type === 'terminal' && after.evaluation.state.winner === move.color) return 'Checkmate.'
  if (review.category === 'forced') return 'The only legal move.'
  if (review.category === 'book') return 'Opening theory.'
  if (review.category === 'brilliant') return 'A sound sacrifice.'
  if (review.category === 'great') return 'The other options were clearly worse.'
  if (review.isBest) return 'The engine’s first choice.'
  if (review.category === 'good' || review.category === 'excellent') return 'A reasonable move.'

  const sign = move.color === 'w' ? 1 : -1
  const { evalBefore: was, evalAfter: now } = review
  if (now.type === 'mate' && now.value * sign < 0 && !(was.type === 'mate' && was.value * sign < 0)) {
    return `Allows mate in ${Math.abs(now.value)}.`
  }
  if (was.type === 'mate' && was.value * sign > 0 && !(now.type === 'mate' && now.value * sign > 0)) {
    return `Misses mate in ${Math.abs(was.value)}.`
  }
  const finding = findings.find((item) => item.kind === 'allowed') ?? findings.find((item) => item.kind === 'missed')
  if (finding) return finding.text

  const reply = replayVariation(after.fen, after.lines[0]?.pv ?? [])[0]
  return reply ? `${side(move.color === 'w' ? 'b' : 'w')} can answer ${reply.san}.` : null
}
