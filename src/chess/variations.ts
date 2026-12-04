import { Chess } from 'chess.js'

export interface VariationStep {
  uci: string
  san: string
  moveNumber: number
  color: 'w' | 'b'
  fen: string
}

/** Replays an engine line (UCI moves) from a position. Stops at the first move that is not legal. */
export function replayVariation(fen: string, uciMoves: readonly string[]): VariationStep[] {
  const chess = new Chess(fen)
  const steps: VariationStep[] = []
  for (const uci of uciMoves) {
    const moveNumber = chess.moveNumber()
    try {
      const move = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      steps.push({ uci, san: move.san, moveNumber, color: move.color, fen: move.after })
    } catch {
      break
    }
  }
  return steps
}
