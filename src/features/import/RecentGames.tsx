import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { gamesRepository } from '../../database/repositories'
import type { GameListItem } from '../../database/repositories/games.repository'
import { useAnalysis } from '../analysis/analysis-context'

const SHOWN = 15

export function RecentGames() {
  const { remove, status } = useAnalysis()
  const [games, setGames] = useState<GameListItem[]>([])
  const [error, setError] = useState<string | null>(null)
  const [all, setAll] = useState(false)

  const refresh = useCallback(() => {
    gamesRepository.list().then(setGames, () => setError('Saved games cannot be read on this device.'))
  }, [])
  // Refreshed again when a running analysis ends.
  useEffect(refresh, [refresh, status])

  if (error) return <p className="error" role="alert">{error}</p>
  if (games.length === 0) return null

  const erase = async (item: GameListItem) => {
    if (!window.confirm(`Delete ${item.game.white.name} – ${item.game.black.name} and its analysis from this device?`)) return
    try {
      await remove(item.id)
    } catch {
      setError('The game could not be deleted.')
    }
    refresh()
  }

  return (
    <section className="card">
      <h2>Recent games</h2>
      <ul className="games recent">
        {(all ? games : games.slice(0, SHOWN)).map((item) => (
          <li key={item.id}>
            <Link to={`/review/${item.id}`}>
              <strong>{item.game.white.name} – {item.game.black.name}</strong>
              <span>
                {item.game.result}{item.game.date ? ` · ${item.game.date}` : ''} ·{' '}
                {item.analyzed === item.positions ? 'analyzed' : `analyzed ${item.analyzed} of ${item.positions}`}
              </span>
            </Link>
            <button type="button" aria-label={`Delete ${item.game.white.name} – ${item.game.black.name}`} onClick={() => void erase(item)}>✕</button>
          </li>
        ))}
      </ul>
      {!all && games.length > SHOWN && <button type="button" onClick={() => setAll(true)}>Show all {games.length}</button>}
    </section>
  )
}
