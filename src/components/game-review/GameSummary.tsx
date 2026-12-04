import { gameAccuracy } from '../../chess/accuracy'
import type { OpeningInfo } from '../../chess/openings'
import type { ParsedGame } from '../../types/game'
import type { Category, MoveReview } from '../../types/review'
import { CATEGORIES } from '../shared/categories'
import { CategoryBadge } from '../shared/CategoryBadge'

interface Props {
  game: ParsedGame
  reviews: (MoveReview | undefined)[]
  opening: OpeningInfo | null
  openingFailed: boolean
  onSelect: (index: number) => void
}

export function GameSummary({ game, reviews, opening, openingFailed, onSelect }: Props) {
  const reviewed = reviews.filter(Boolean).length
  const complete = reviewed === game.moves.length
  const percent = (value: number | null) => (value === null ? '—' : `${value.toFixed(1)}%`)
  const count = (color: 'w' | 'b', category: Category) =>
    reviews.filter((review, index) => review?.category === category && game.moves[index]?.color === color).length

  return (
    <div className="stats">
      <h2>Game summary</h2>
      <p className="hint">
        {game.result} · {game.date ?? 'date unknown'} · {Math.ceil(game.moves.length / 2)} moves
      </p>
      <Opening game={game} opening={opening} failed={openingFailed} onSelect={onSelect} />
      <table>
        <thead>
          <tr>
            <th />
            {[game.white, game.black].map((player, index) => (
              <th key={index} scope="col">{player.name}{player.rating ? ` (${player.rating})` : ''}<small>{index ? 'Black' : 'White'}</small></th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="accuracy">
            <th scope="row">ChessReview Accuracy</th>
            <td>{percent(gameAccuracy(game.moves, reviews, 'w'))}</td>
            <td>{percent(gameAccuracy(game.moves, reviews, 'b'))}</td>
          </tr>
          {(Object.keys(CATEGORIES) as Category[]).map((category) => (
            <tr key={category}>
              <th scope="row"><CategoryBadge category={category} withLabel /></th>
              <td>{count('w', category)}</td>
              <td>{count('b', category)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>Whole game accuracy: <strong>{percent(gameAccuracy(game.moves, reviews))}</strong></p>
      {!complete && <p className="hint">Partial: {reviewed} of {game.moves.length} moves reviewed so far.</p>}
      <p className="hint">ChessReview’s own estimate, not Chess.com Accuracy.</p>
    </div>
  )
}

const moveLabel = (move: ParsedGame['moves'][number]) => `${move.moveNumber}${move.color === 'w' ? '.' : '…'} ${move.san}`

function Opening({ game, opening, failed, onSelect }: { game: ParsedGame; opening: OpeningInfo | null; failed: boolean; onSelect: (index: number) => void }) {
  if (failed) return <p className="error">The opening database could not be loaded.</p>
  if (!opening) return <p className="hint">Looking up the opening…</p>
  const theory = game.moves.slice(0, opening.theoryPlies)
  const { deviation } = opening
  return (
    <div className="opening">
      <p>
        <strong>{opening.name ? `${opening.eco} · ${opening.name}` : 'Opening not recognized'}</strong>
      </p>
      {theory.length > 0 && (
        <p>
          <span className="hint">In theory ({theory.length} half-moves): </span>
          {theory.map((move, index) => (move.color === 'w' || index === 0 ? moveLabel(move) : move.san)).join(' ')}
        </p>
      )}
      {deviation && (
        <p>
          <span className="hint">First move outside theory: </span>
          <button type="button" className="ply best" onClick={() => onSelect(deviation.move.ply)}>{moveLabel(deviation.move)}</button>
          {deviation.alternatives.length > 0 && <span className="hint"> Known: {deviation.alternatives.slice(0, 6).join(', ')}</span>}
        </p>
      )}
    </div>
  )
}
