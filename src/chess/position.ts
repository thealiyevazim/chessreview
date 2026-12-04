import { Chess } from 'chess.js'
import type { Color, ParsedGame } from '../types/game'

export type DrawReason = 'stalemate' | 'insufficient material' | 'fifty-move rule'

export type TerminalState = { winner: Color; reason: 'checkmate' } | { winner: null; reason: DrawReason }

/** All positions of a game: the start position followed by the position after every move. */
export function gamePositions(game: ParsedGame): string[] {
  return [game.startFen, ...game.moves.map((move) => move.fenAfter)]
}

export function sideToMove(fen: string): Color {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w'
}

/**
 * Detects positions where the game is over by the rules, judged from the FEN alone.
 * Repetition needs the move history and is therefore not detected here.
 */
export function terminalState(fen: string): TerminalState | null {
  const chess = new Chess(fen)
  if (chess.isCheckmate()) return { winner: chess.turn() === 'w' ? 'b' : 'w', reason: 'checkmate' }
  if (chess.isStalemate()) return { winner: null, reason: 'stalemate' }
  if (chess.isInsufficientMaterial()) return { winner: null, reason: 'insufficient material' }
  if (Number(fen.split(' ')[4]) >= 100) return { winner: null, reason: 'fifty-move rule' }
  return null
}

export function legalMoveCount(fen: string): number {
  return new Chess(fen).moves().length
}
