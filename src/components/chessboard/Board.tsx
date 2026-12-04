import { Chessboard } from 'react-chessboard'
import type { GameMove } from '../../types/game'
import type { Category } from '../../types/review'
import { CATEGORIES } from '../shared/categories'

interface Props {
  fen: string
  orientation: 'white' | 'black'
  lastMove: Pick<GameMove, 'from' | 'to'> | undefined
  bestMove: string | null
  /** Verdict on the last move, shown on the piece that made it. */
  verdict?: Category | undefined
}

const HIGHLIGHT = { backgroundColor: 'rgba(255, 214, 10, 0.38)' }

export function Board({ fen, orientation, lastMove, bestMove, verdict }: Props) {
  return (
    <div className="board">
      <Chessboard
        options={{
          id: 'review-board',
          position: fen,
          boardOrientation: orientation,
          allowDragging: false,
          animationDurationInMs: 150,
          squareStyles: lastMove ? { [lastMove.from]: HIGHLIGHT, [lastMove.to]: HIGHLIGHT } : {},
          arrows: bestMove
            ? [{ startSquare: bestMove.slice(0, 2), endSquare: bestMove.slice(2, 4), color: '#2fbf9b' }]
            : [],
        }}
      />
      {verdict && lastMove && <VerdictMark category={verdict} square={lastMove.to} orientation={orientation} />}
    </div>
  )
}

/** Sits on the upper right corner of a square, kept inside the board. */
function VerdictMark({ category, square, orientation }: { category: Category; square: string; orientation: Props['orientation'] }) {
  const file = square.charCodeAt(0) - 'a'.charCodeAt(0)
  const rank = Number(square[1]) - 1
  const column = orientation === 'white' ? file : 7 - file
  const row = orientation === 'white' ? 7 - rank : rank
  const inside = (percent: number) => `${Math.min(96.5, Math.max(3.5, percent))}%`
  const { label, symbol, color } = CATEGORIES[category]
  return (
    <span
      className="verdict-mark"
      role="img"
      aria-label={label}
      title={label}
      style={{ left: inside((column + 1) * 12.5 - 1.5), top: inside(row * 12.5 + 1.5), background: color }}
    >
      {category === 'good' ? '✓' : symbol}
    </span>
  )
}
