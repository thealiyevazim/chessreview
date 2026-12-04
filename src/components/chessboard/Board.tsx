import { Chessboard } from 'react-chessboard'
import type { GameMove } from '../../types/game'

interface Props {
  fen: string
  orientation: 'white' | 'black'
  lastMove: Pick<GameMove, 'from' | 'to'> | undefined
  bestMove: string | null
}

const HIGHLIGHT = { backgroundColor: 'rgba(255, 214, 10, 0.38)' }

export function Board({ fen, orientation, lastMove, bestMove }: Props) {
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
    </div>
  )
}
