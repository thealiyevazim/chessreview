import { Chess } from 'chess.js'
import { gameAccuracy } from '../../chess/accuracy'
import { PIECE_VALUES } from '../../chess/material'
import { reviewGame } from '../../chess/move-classifier'
import { findOpening, type OpeningBook } from '../../chess/openings'
import { DEFAULT_REVIEW_CONFIG } from '../../chess/review-config'
import { findTactics, type Motif } from '../../chess/tactics'
import type { PositionAnalysis } from '../../engine/engine.types'
import type { Color, ParsedGame } from '../../types/game'
import type { Category } from '../../types/review'
import type { Evaluation } from '../../chess/evaluation'

export type Phase = 'opening' | 'middlegame' | 'endgame'
export const PHASES: Phase[] = ['opening', 'middlegame', 'endgame']
export type Outcome = 'win' | 'loss' | 'draw'

export interface PlayerMove {
  phase: Phase
  category: Category
  accuracy: number | null
  /** Centipawns lost; null when a mate score is involved. */
  cpLoss: number | null
  /** The opponent had a passed pawn on its fifth rank or further. */
  facingPasser: boolean
}

/** One saved game seen by the player. */
export interface GameRecord {
  id: string
  title: string
  date: string | null
  /** For ordering: the game date, or when it was added. */
  order: string
  color: Color
  outcome: Outcome | null
  /** Set only when every position has been analyzed. */
  analysis: {
    accuracy: number | null
    moves: PlayerMove[]
    opening: string | null
    missed: Motif[]
    allowed: Motif[]
    /** A knight, bishop, rook or queen moved three or more times in the first twelve moves. */
    repeatedPiece: boolean
  } | null
}

export interface SavedInput {
  id: string
  game: ParsedGame
  addedAt: number
  results: readonly (PositionAnalysis | null | undefined)[] | null
}

const MAJOR: Category[] = ['mistake', 'blunder', 'miss']
export const isMajor = (category: Category) => MAJOR.includes(category)

export function playerColor(game: ParsedGame, names: readonly string[]): Color | null {
  const wanted = new Set(names.map((name) => name.trim().toLowerCase()).filter(Boolean))
  if (wanted.has(game.white.name.toLowerCase())) return 'w'
  return wanted.has(game.black.name.toLowerCase()) ? 'b' : null
}

function outcome(result: string, color: Color): Outcome | null {
  if (result === '1/2-1/2') return 'draw'
  if (result !== '1-0' && result !== '0-1') return null
  return (result === '1-0') === (color === 'w') ? 'win' : 'loss'
}

/** Endgame once the pieces other than pawns and kings are worth 13 points or less in total. */
export function gamePhase(fen: string, moveNumber: number): Phase {
  let pieces = 0
  for (const char of (fen.split(' ')[0] ?? '').toLowerCase()) {
    if (char === 'n' || char === 'b' || char === 'r' || char === 'q') pieces += PIECE_VALUES[char]
  }
  if (pieces <= 13) return 'endgame'
  return moveNumber <= 10 ? 'opening' : 'middlegame'
}

export function hasAdvancedPasser(fen: string, color: Color): boolean {
  const board = new Chess(fen).board()
  const pawns = board.flatMap((row, r) => row.flatMap((cell, file) => (cell?.type === 'p' ? [{ color: cell.color, file, rank: 8 - r }] : [])))
  return pawns.some((pawn) => {
    if (pawn.color !== color) return false
    const relative = color === 'w' ? pawn.rank : 9 - pawn.rank
    if (relative < 5) return false
    return !pawns.some(
      (enemy) => enemy.color !== color && Math.abs(enemy.file - pawn.file) <= 1 && (color === 'w' ? enemy.rank > pawn.rank : enemy.rank < pawn.rank),
    )
  })
}

export function repeatsAPiece(game: ParsedGame, color: Color): boolean {
  /** Moves made so far by the piece now standing on a square. */
  const moved = new Map<string, number>()
  for (const move of game.moves) {
    if (move.moveNumber > 12) break
    if (move.color !== color) {
      moved.delete(move.to)
      continue
    }
    const count = (moved.get(move.from) ?? 0) + 1
    moved.delete(move.from)
    if (!/^[NBRQ]/.test(move.san)) continue
    if (count >= 3) return true
    moved.set(move.to, count)
  }
  return false
}

const clampedCp = (evaluation: Evaluation) => (evaluation.type === 'cp' ? Math.max(-1000, Math.min(1000, evaluation.value)) : null)

export function buildRecord(input: SavedInput, names: readonly string[], book: OpeningBook): GameRecord | null {
  const { game, results } = input
  const color = playerColor(game, names)
  if (!color) return null
  const opponent = color === 'w' ? game.black : game.white
  const record: GameRecord = {
    id: input.id,
    title: `vs ${opponent.name}`,
    date: game.date,
    order: `${game.date?.replaceAll('.', '-') ?? new Date(input.addedAt).toISOString().slice(0, 10)} ${game.headers['UTCTime'] ?? ''}`,
    color,
    outcome: outcome(game.result, color),
    analysis: null,
  }
  const positions = game.moves.length + 1
  if (!results || results.length !== positions || !Array.from(results).every(Boolean)) return record

  const complete = results as PositionAnalysis[]
  const opening = findOpening(book, game)
  const reviews = reviewGame(game, complete, DEFAULT_REVIEW_CONFIG, opening.theoryPlies)
  const moves: PlayerMove[] = []
  const missed: Motif[] = []
  const allowed: Motif[] = []
  game.moves.forEach((move, index) => {
    const review = reviews[index]
    const before = complete[index]
    const after = complete[index + 1]
    if (move.color !== color || !review || !before || !after) return
    const was = clampedCp(review.evalBefore)
    const now = clampedCp(review.evalAfter)
    const sign = color === 'w' ? 1 : -1
    moves.push({
      phase: gamePhase(move.fenBefore, move.moveNumber),
      category: review.category,
      accuracy: review.accuracy,
      cpLoss: review.isBest || review.category === 'forced' ? 0 : was === null || now === null ? null : Math.max(0, (was - now) * sign),
      facingPasser: hasAdvancedPasser(move.fenBefore, color === 'w' ? 'b' : 'w'),
    })
    if (review.isBest) return
    for (const finding of findTactics(move, review, before, after, game.moves[index - 1])) {
      if (finding.kind === 'missed') missed.push(finding.motif)
      if (finding.kind === 'allowed') allowed.push(finding.motif)
    }
  })
  record.analysis = {
    accuracy: gameAccuracy(game.moves, reviews, color),
    moves,
    opening: opening.name ? (opening.name.split(':')[0] ?? opening.name) : null,
    missed,
    allowed,
    repeatedPiece: repeatsAPiece(game, color),
  }
  return record
}
