import { useEffect, useRef } from 'react'
import { formatEvaluation } from '../../chess/evaluation'
import type { PositionAnalysis } from '../../engine/engine.types'
import type { GameMove } from '../../types/game'
import type { MoveReview } from '../../types/review'
import { CategoryBadge } from '../shared/CategoryBadge'

interface Props {
  moves: GameMove[]
  results: (PositionAnalysis | undefined)[]
  reviews: (MoveReview | undefined)[]
  current: number
  onSelect: (index: number) => void
}

export function MoveList({ moves, results, reviews, current, onSelect }: Props) {
  const list = useRef<HTMLOListElement>(null)

  // Scroll only the list itself, never the page.
  useEffect(() => {
    const container = list.current
    const active = container?.querySelector<HTMLElement>('[aria-current]')
    if (!container || !active) return
    const top = active.offsetTop - container.offsetTop
    if (top < container.scrollTop) container.scrollTop = top
    else if (top + active.offsetHeight > container.scrollTop + container.clientHeight) {
      container.scrollTop = top + active.offsetHeight - container.clientHeight
    }
  }, [current])

  return (
    <ol className="moves" ref={list}>
      {moves.map((move, index) => {
        const result = results[move.ply]
        const review = reviews[index]
        return (
          <li key={move.ply} className={move.color === 'w' ? 'white-move' : 'black-move'}>
            {(move.color === 'w' || index === 0) && <span className="number">{move.moveNumber}{move.color === 'w' ? '.' : '…'}</span>}
            <button type="button" aria-current={current === move.ply || undefined} onClick={() => onSelect(move.ply)}>
              <strong>{move.san}</strong>
              {review && <CategoryBadge category={review.category} />}
              <small>{result ? formatEvaluation(result.evaluation) : ''}</small>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
