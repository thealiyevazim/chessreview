import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'
import type { PositionAnalysis } from '../engine/engine.types'
import type { GameMove } from '../types/game'
import type { MoveReview } from '../types/review'
import { exchangeGain, materialBalance, PIECE_VALUES } from './material'
import { replayVariation, type VariationStep } from './variations'

export type Motif =
  | 'checkmate'
  | 'back-rank mate'
  | 'mate threat'
  | 'hanging piece'
  | 'capture'
  | 'fork'
  | 'double attack'
  | 'pin'
  | 'skewer'
  | 'discovered attack'
  | 'trapped piece'
  | 'promotion'
  | 'material'

export interface Finding {
  /** `allowed`: the opponent can now do this. `missed`: the mover could have. `played`: the mover did. */
  kind: 'allowed' | 'missed' | 'played'
  motif: Motif
  text: string
}

const NAMES: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
/** Lost winning chance from which a move is worth explaining tactically. */
const SIGNIFICANT = 0.1
const worth = (piece: PieceSymbol) => (piece === 'k' ? 100 : PIECE_VALUES[piece])
const other = (color: Color): Color => (color === 'w' ? 'b' : 'w')

const RAYS: Record<'r' | 'b', [number, number][]> = {
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
}
const directions = (piece: PieceSymbol) => (piece === 'r' ? RAYS.r : piece === 'b' ? RAYS.b : piece === 'q' ? [...RAYS.r, ...RAYS.b] : [])

function offset(square: Square, file: number, rank: number): Square | null {
  const f = square.charCodeAt(0) - 97 + file
  const r = Number(square[1]) - 1 + rank
  return f < 0 || f > 7 || r < 0 || r > 7 ? null : (`${String.fromCharCode(97 + f)}${r + 1}` as Square)
}

function pieces(chess: Chess, color: Color) {
  return chess.board().flatMap((row) => row.flatMap((cell) => (cell && cell.color === color ? [cell] : [])))
}

/** Enemy pieces a piece attacks that matter: the king, something worth more, or something undefended. */
function targets(chess: Chess, from: Square, color: Color) {
  const attacker = chess.get(from)
  if (!attacker) return []
  return pieces(chess, other(color)).filter(
    (target) =>
      target.type !== 'p' &&
      chess.attackers(target.square, color).includes(from) &&
      (target.type === 'k' || worth(target.type) > worth(attacker.type) || !chess.isAttacked(target.square, other(color))),
  )
}

/** A pin or skewer made by the slider on `from`: two enemy pieces in a row. */
function lineMotif(chess: Chess, from: Square, color: Color): { motif: 'pin' | 'skewer'; front: Square; back: Square } | null {
  const slider = chess.get(from)
  if (!slider) return null
  for (const [file, rank] of directions(slider.type)) {
    const found: { square: Square; type: PieceSymbol }[] = []
    for (let square = offset(from, file, rank); square && found.length < 2; square = offset(square, file, rank)) {
      const piece = chess.get(square)
      if (!piece) continue
      if (piece.color === color) break
      found.push({ square, type: piece.type })
    }
    const [front, back] = found
    if (!front || !back || front.type === 'p' || back.type === 'p') continue
    if (worth(back.type) > worth(front.type) && (back.type === 'k' || worth(back.type) > worth(slider.type))) {
      return { motif: 'pin', front: front.square, back: back.square }
    }
    if (worth(front.type) > worth(back.type) && worth(front.type) > worth(slider.type)) {
      return { motif: 'skewer', front: front.square, back: back.square }
    }
  }
  return null
}

/** Targets that another piece gained because `from` was vacated. */
function discovered(before: Chess, after: Chess, from: Square, to: Square, color: Color) {
  return pieces(after, other(color)).filter((target) => {
    if (target.type !== 'k' && worth(target.type) < 3) return false
    const earlier = before.attackers(target.square, color)
    return after.attackers(target.square, color).some((square) => {
      if (square === to || square === from || earlier.includes(square)) return false
      const type = after.get(square)?.type
      return type === 'q' || type === 'r' || type === 'b'
    })
  })
}

/** An enemy piece that is attacked and loses material wherever it goes. The enemy must be to move. */
function trappedPiece(chess: Chess, attackedBy: Square, color: Color) {
  if (chess.inCheck()) return null
  return (
    pieces(chess, other(color)).find((piece) => {
      if (piece.type === 'p' || piece.type === 'k') return false
      if (!chess.attackers(piece.square, color).includes(attackedBy) || exchangeGain(passTurn(chess.fen()), piece.square) < 2) return false
      const escapes = chess.moves({ square: piece.square, verbose: true })
      // A piece without any legal move is pinned, which is a different thing.
      return escapes.length > 0 && escapes.every((move) => exchangeGain(move.after, move.to) - (move.captured ? PIECE_VALUES[move.captured] : 0) >= 2)
    }) ?? null
  )
}

/** The same position with the other side to move. Only valid when nobody is in check. */
function passTurn(fen: string): string {
  const parts = fen.split(' ')
  parts[1] = parts[1] === 'w' ? 'b' : 'w'
  parts[3] = '-'
  return parts.join(' ')
}

/** True when the king is mated on its own back rank behind its own pieces by a rook or queen. */
export function isBackRankMate(fen: string): boolean {
  const chess = new Chess(fen)
  if (!chess.isCheckmate()) return false
  const loser = chess.turn()
  const king = pieces(chess, loser).find((piece) => piece.type === 'k')
  const home = loser === 'w' ? '1' : '8'
  if (!king || king.square[1] !== home) return false
  const heavy = chess.attackers(king.square, other(loser)).some((square) => {
    const type = chess.get(square)?.type
    return square[1] === home && (type === 'r' || type === 'q')
  })
  const forward = loser === 'w' ? 1 : -1
  const blocked = [-1, 0, 1].filter((file) => {
    const square = offset(king.square, file, forward)
    return square !== null && chess.get(square)?.color === loser
  })
  return heavy && blocked.length >= 2
}

/** Mate in one that `color` would have if it could move again. */
function threatenedMate(fen: string): VariationStep | null {
  const chess = new Chess(fen)
  if (chess.inCheck() || chess.isGameOver()) return null
  const mate = new Chess(passTurn(fen)).moves({ verbose: true }).find((move) => move.san.endsWith('#'))
  return mate ? { uci: mate.lan, san: mate.san, color: mate.color, fen: mate.after, moveNumber: 0 } : null
}

/** Material the first side of a line is up after it, judged only where no exchange is pending. */
function lineGain(fen: string, steps: VariationStep[]): number {
  const first = steps[0]
  if (!first) return 0
  for (let end = Math.min(5, steps.length); end <= steps.length; end++) {
    const last = steps[end - 1]
    if (!last?.san.includes('x') && !steps[end]?.san.includes('x')) {
      return materialBalance(last?.fen ?? fen, first.color) - materialBalance(fen, first.color)
    }
  }
  return 0
}

interface Idea {
  motif: Motif
  /** Completes a sentence that starts with the move. */
  detail: string
}

/**
 * What the first move of an engine line does. A material motif is only named when the line
 * itself wins at least two points; otherwise nothing is claimed. `justLost` is the material the
 * opponent took with the move before: winning it back is a recapture, not a tactic.
 */
export function describeIdea(fen: string, analysisLine: readonly string[], mate: number | null, justLost = 0): Idea | null {
  const steps = replayVariation(fen, analysisLine.slice(0, 10))
  const step = steps[0]
  if (!step) return null
  const color = step.color
  const before = new Chess(fen)
  const after = new Chess(step.fen)
  const from = step.uci.slice(0, 2) as Square
  const to = step.uci.slice(2, 4) as Square

  if (after.isCheckmate()) {
    return isBackRankMate(step.fen)
      ? { motif: 'back-rank mate', detail: 'is a back-rank checkmate' }
      : { motif: 'checkmate', detail: 'is checkmate' }
  }
  if (mate !== null && mate > 0) return { motif: 'checkmate', detail: `starts a forced mate in ${mate}` }

  const threat = threatenedMate(step.fen)
  const gain = lineGain(fen, steps) - justLost
  if (gain < 2) return threat ? { motif: 'mate threat', detail: `threatens mate with ${threat.san}` } : null

  if (step.uci.length === 5) return { motif: 'promotion', detail: 'promotes a pawn and wins material' }

  const victim = before.get(to)
  if (victim && victim.type !== 'p') {
    const net = exchangeGain(fen, to) - justLost
    if (net >= 2) {
      const free = !before.isAttacked(to, victim.color)
      return free
        ? { motif: 'hanging piece', detail: `takes the undefended ${NAMES[victim.type]} on ${to}` }
        : { motif: 'capture', detail: `wins material by capturing the ${NAMES[victim.type]} on ${to}` }
    }
  }

  // A piece that can simply be taken does not fork, pin or skewer anything.
  const safe = exchangeGain(step.fen, to) === 0
  const mover = after.get(to)?.type ?? 'p'
  const direct = safe ? targets(after, to, color) : []
  // Castling brings the rook to a new square; that is not an uncovered attack.
  const uncovered = step.san.startsWith('O-O') ? [] : discovered(before, after, from, to, color)
  const list = (found: { type: PieceSymbol; square: Square }[]) => found.map((piece) => `the ${NAMES[piece.type]} on ${piece.square}`).join(' and ')

  if (direct.length >= 2) return { motif: 'fork', detail: `forks ${list(direct.slice(0, 3))}` }
  if (uncovered.length && direct.some((target) => !uncovered.some((u) => u.square === target.square))) {
    return { motif: 'double attack', detail: `attacks ${list([...direct.slice(0, 1), ...uncovered.slice(0, 1)])} at once` }
  }
  if (uncovered.length) return { motif: 'discovered attack', detail: `uncovers an attack on ${list(uncovered.slice(0, 1))}` }
  const line = safe ? lineMotif(after, to, color) : null
  if (line) {
    const front = after.get(line.front)
    const back = after.get(line.back)
    if (front && back) {
      return line.motif === 'pin'
        ? { motif: 'pin', detail: `pins the ${NAMES[front.type]} on ${line.front} against the ${NAMES[back.type]}` }
        : { motif: 'skewer', detail: `skewers the ${NAMES[front.type]} on ${line.front} and the ${NAMES[back.type]} behind it` }
    }
  }
  const trapped = safe && mover !== 'k' ? trappedPiece(after, to, color) : null
  if (trapped) return { motif: 'trapped piece', detail: `traps the ${NAMES[trapped.type]} on ${trapped.square}` }
  if (steps.slice(0, 5).some((s) => s.color === color && s.uci.length === 5)) return { motif: 'promotion', detail: 'leads to a pawn promotion' }
  return { motif: 'material', detail: `wins about ${gain} points of material in the engine line` }
}

const materialWon = (move: GameMove) => materialBalance(move.fenAfter, move.color) - materialBalance(move.fenBefore, move.color)

/** The idea behind the first line of an analyzed position, seen by the side to move. */
function ideaOf(analysis: PositionAnalysis, previous: GameMove | undefined): (Idea & { san: string }) | null {
  const line = analysis.lines[0]
  if (!line) return null
  const turn = analysis.fen.split(' ')[1]
  const mate = line.score.type === 'mate' ? (turn === 'w' ? line.score.value : -line.score.value) : null
  const idea = describeIdea(analysis.fen, line.pv, mate, previous ? materialWon(previous) : 0)
  const san = replayVariation(analysis.fen, line.pv.slice(0, 1))[0]?.san
  return idea && san ? { ...idea, san } : null
}

/** Tactical remarks about a move. Silence means that nothing could be established with confidence. */
export function findTactics(
  move: GameMove,
  review: MoveReview,
  before: PositionAnalysis,
  after: PositionAnalysis,
  previous?: GameMove,
): Finding[] {
  if (review.category === 'forced') return []
  const findings: Finding[] = []

  if (review.isBest) {
    if (review.category === 'book') return []
    if (move.san.endsWith('#')) {
      const back = isBackRankMate(move.fenAfter)
      return [{ kind: 'played', motif: back ? 'back-rank mate' : 'checkmate', text: `${move.san} is ${back ? 'a back-rank ' : ''}checkmate.` }]
    }
    const idea = ideaOf(before, previous)
    if (idea) findings.push({ kind: 'played', motif: idea.motif, text: `${move.san} ${idea.detail}.` })
    return findings
  }
  if (review.winDrop < SIGNIFICANT) return findings

  const missed = ideaOf(before, previous)
  if (missed) findings.push({ kind: 'missed', motif: missed.motif, text: `Missed: ${missed.san} ${missed.detail}.` })
  const allowed = ideaOf(after, move)
  if (allowed) findings.push({ kind: 'allowed', motif: allowed.motif, text: `Allows: ${allowed.san} ${allowed.detail}.` })
  return findings
}
