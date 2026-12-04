import { useEffect, useRef } from 'react'
import type { GameMove } from '../../types/game'
import type { MoveReview } from '../../types/review'
import { CategoryBadge } from '../shared/CategoryBadge'
import { NOTABLE } from '../shared/categories'

interface Props {
  moves: GameMove[]
  reviews: (MoveReview | undefined)[]
  current: number
  onSelect: (index: number) => void
}

export function MoveList({ moves, reviews, current, onSelect }: Props) {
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
        const review = reviews[index]
        return (
          <li key={move.ply} className={move.color === 'w' ? 'white-move' : 'black-move'}>
            {(move.color === 'w' || index === 0) && <span className="number">{move.moveNumber}{move.color === 'w' ? '.' : '…'}</span>}
            <button type="button" aria-current={current === move.ply || undefined} onClick={() => onSelect(move.ply)}>
              <strong>{move.san}</strong>
              {review && NOTABLE.includes(review.category) && <CategoryBadge category={review.category} />}
            </button>
          </li>
        )
      })}
    </ol>
  )
}
