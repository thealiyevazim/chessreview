import { Chess, type Square } from 'chess.js'
import type { PositionAnalysis } from '../engine/engine.types'
import type { Color, GameMove, ParsedGame } from '../types/game'
import type { Category, MoveReview } from '../types/review'
import { moveAccuracy, winChance } from './accuracy'
import type { Evaluation, Score } from './evaluation'
import { exchangeGain, PIECE_VALUES } from './material'
import { legalMoveCount } from './position'
import { DEFAULT_REVIEW_CONFIG, type ReviewConfig } from './review-config'

/** A score seen by the player who is moving, counted from the position before the move. */
export function forMover(score: Score, color: Color): Score {
  return color === 'w' || score.value === 0 ? score : { type: score.type, value: -score.value }
}

/**
 * The evaluation after a move, expressed like an engine line of the position before it:
 * a mating side still counts the move just made.
 */
export function outcomeAfter(evaluation: Evaluation, color: Color): Score {
  if (evaluation.type === 'terminal') {
    if (evaluation.state.winner === null) return { type: 'cp', value: 0 }
    return { type: 'mate', value: evaluation.state.winner === color ? 1 : -1 }
  }
  const score = forMover(evaluation, color)
  if (score.type === 'mate' && score.value > 0) return { type: 'mate', value: score.value + 1 }
  return score
}

export function scoreWinChance(score: Score): number {
  if (score.type === 'mate') return score.value > 0 ? 1 : 0
  return winChance(score.value)
}

const SEVERITY = ['excellent', 'good', 'inaccuracy', 'mistake', 'blunder'] as const
type Graded = (typeof SEVERITY)[number]

/** Grades an ordinary centipawn loss. */
export function gradeLoss(loss: number, winDrop: number, config: ReviewConfig = DEFAULT_REVIEW_CONFIG): Graded {
  const { loss: limit, winDropCap: cap } = config
  // A tiny tolerance keeps values that sit exactly on a threshold on the lenient side.
  const within = (max: number) => loss <= max + 1e-9
  const byLoss: Graded = within(limit.excellent)
    ? 'excellent'
    : within(limit.good)
      ? 'good'
      : within(limit.inaccuracy)
        ? 'inaccuracy'
        : within(limit.mistake)
          ? 'mistake'
          : 'blunder'
  // In positions that are already decided, a large pawn loss changes little.
  const worst: Graded =
    winDrop < cap.good ? 'good' : winDrop < cap.inaccuracy ? 'inaccuracy' : winDrop < cap.mistake ? 'mistake' : 'blunder'
  return SEVERITY[Math.min(SEVERITY.indexOf(byLoss), SEVERITY.indexOf(worst))] ?? byLoss
}

/** Grades a move when a forced mate appears before or after it. */
function gradeMate(best: Score, played: Score, config: ReviewConfig): Category {
  if (best.type === 'mate' && best.value > 0) {
    if (played.type === 'mate' && played.value > 0) {
      const delay = played.value - best.value
      return delay <= 0 ? 'excellent' : delay <= 2 ? 'good' : 'inaccuracy'
    }
    return played.type === 'cp' && played.value >= config.missedMateStillWinningCp ? 'miss' : 'blunder'
  }
  if (best.type === 'mate') {
    // Being mated whatever happens: only hurrying it counts against the player.
    if (played.type !== 'mate') return 'excellent'
    const hurried = Math.abs(best.value) - Math.abs(played.value)
    return hurried <= 0 ? 'excellent' : hurried <= 2 ? 'good' : 'inaccuracy'
  }
  if (played.type === 'mate') {
    if (played.value > 0) return 'excellent'
    // Allowing a mate in a position that was already lost matters less.
    return scoreWinChance(best) < config.winDropCap.inaccuracy ? 'mistake' : 'blunder'
  }
  throw new Error('gradeMate needs a mate score.')
}

/** True when the move gives up material that the opponent can actually take. */
export function isSacrifice(move: GameMove, minimum: number): boolean {
  const chess = new Chess(move.fenBefore)
  const made = chess.move(move.san)
  if (made.piece === 'p' || made.piece === 'k' || made.promotion) return false
  const gained = made.captured ? PIECE_VALUES[made.captured] : 0
  return exchangeGain(made.after, made.to as Square) - gained >= minimum
}

export interface ReviewInput {
  move: GameMove
  before: PositionAnalysis
  after: PositionAnalysis
  previous?: { move: GameMove; review: MoveReview }
  inBook?: boolean
}

export function reviewMove(input: ReviewInput, config: ReviewConfig = DEFAULT_REVIEW_CONFIG): MoveReview {
  const { move, before, after, previous } = input
  const first = before.lines[0]
  if (!first) throw new Error('The position before the move has no engine line.')

  const second = before.lines[1] ? forMover(before.lines[1].score, move.color) : undefined
  const best = forMover(first.score, move.color)
  const isBest = move.uci === before.bestMove
  // A line from the same search compares better than the separate search of the next position.
  const sameSearch = before.lines.find((line) => line.pv[0] === move.uci)
  const played = isBest ? best : sameSearch ? forMover(sameSearch.score, move.color) : outcomeAfter(after.evaluation, move.color)
  const forced = legalMoveCount(move.fenBefore) === 1
  const delivered = after.evaluation.type === 'terminal' && after.evaluation.state.winner === move.color

  const winBest = scoreWinChance(best)
  const winPlayed = scoreWinChance(played)
  const winDrop = isBest || forced || delivered ? 0 : Math.max(0, winBest - winPlayed)
  const loss =
    isBest || forced || delivered
      ? 0
      : best.type === 'cp' && played.type === 'cp'
        ? Math.max(0, best.value - played.value) / 100
        : null

  const classify = (): Category => {
    if (forced) return 'forced'
    // Theory is no excuse: the database also holds traps, so a costly move keeps its engine grade.
    if (input.inBook && winDrop < config.winDropCap.mistake) return 'book'
    if (isBest || delivered) {
      // Giving checkmate is simply the best move.
      if (delivered || !second) return 'best'
      const winSecond = scoreWinChance(second)
      const secondAlsoMates = second.type === 'mate' && second.value > 0
      const { brilliant, great } = config
      if (
        !secondAlsoMates &&
        winSecond <= brilliant.maxWinOfSecond &&
        winPlayed >= brilliant.minWinAfter &&
        isSacrifice(move, brilliant.minSacrifice)
      ) {
        return 'brilliant'
      }
      // Taking back on the same square is rarely hard to find.
      const recapture = previous?.move.to === move.to && previous.move.san.includes('x')
      if (!recapture && winPlayed - winSecond >= great.minGapToSecond && winPlayed >= great.minWinAfter) return 'great'
      return 'best'
    }
    const grade = loss === null ? gradeMate(best, played, config) : gradeLoss(loss, winDrop, config)
    const { miss } = config
    if (
      (grade === 'mistake' || grade === 'blunder') &&
      previous &&
      previous.review.winDrop >= miss.minOpponentDrop &&
      winBest >= miss.minWinAvailable &&
      winDrop >= miss.minOwnDrop &&
      winPlayed >= miss.minWinAfter
    ) {
      return 'miss'
    }
    return grade
  }

  return {
    ply: move.ply,
    category: classify(),
    loss,
    winDrop,
    accuracy: forced ? null : moveAccuracy(winDrop),
    isBest: isBest || delivered,
    inBook: input.inBook ?? false,
    bestMove: before.bestMove,
    evalBefore: before.evaluation,
    evalAfter: after.evaluation,
  }
}

/** Reviews every move whose two positions have been analyzed. Index 0 is the first move. */
export function reviewGame(
  game: ParsedGame,
  results: readonly (PositionAnalysis | undefined)[],
  config: ReviewConfig = DEFAULT_REVIEW_CONFIG,
  /** Half-moves from the start that the opening database knows. */
  theoryPlies = 0,
): (MoveReview | undefined)[] {
  const reviews: (MoveReview | undefined)[] = []
  game.moves.forEach((move, index) => {
    const before = results[index]
    const after = results[index + 1]
    const earlierMove = game.moves[index - 1]
    const earlier = reviews[index - 1]
    reviews[index] =
      before && after
        ? reviewMove(
            {
              move,
              before,
              after,
              previous: earlierMove && earlier ? { move: earlierMove, review: earlier } : undefined,
              inBook: move.ply <= theoryPlies,
            },
            config,
          )
        : undefined
  })
  return reviews
}
