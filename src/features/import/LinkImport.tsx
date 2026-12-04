import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { parseGame } from '../../chess/pgn-parser'
import { chessCom } from '../../database/repositories'
import type { GameSource } from '../../database/repositories/games.repository'
import type { UserSettings } from '../../database/repositories/settings.repository'
import type { ChessComGame } from '../../services/chesscom.service'
import { parseGameUrl } from '../../services/game-url'
import { ImportError } from '../../services/import-error'
import { fetchLichessPgn } from '../../services/lichess.service'
import type { ParsedGame } from '../../types/game'

const LIST_LENGTH = 20

interface Props {
  settings: UserSettings
  onGame: (game: ParsedGame, source: GameSource) => void
}

export function LinkImport({ settings, onGame }: Props) {
  const [url, setUrl] = useState('')
  const [progress, setProgress] = useState<string | null>(null)
  const [error, setError] = useState<ImportError | Error | null>(null)
  const [games, setGames] = useState<ChessComGame[] | null>(null)
  const running = useRef<AbortController | null>(null)
  const username = settings.chessComUsername

  useEffect(() => () => running.current?.abort(), [])

  const run = async (task: (signal: AbortSignal) => Promise<void>) => {
    running.current?.abort()
    const abort = new AbortController()
    running.current = abort
    setError(null)
    setProgress('Connecting…')
    try {
      await task(abort.signal)
    } catch (failure) {
      if (!abort.signal.aborted) setError(failure as Error)
    } finally {
      if (running.current === abort) setProgress(null)
    }
  }

  const search = (signal: AbortSignal) => ({
    months: settings.searchMonths,
    signal,
    onProgress: (month: string) => setProgress(`Searching ${month}…`),
  })

  const importLink = (event: FormEvent) => {
    event.preventDefault()
    void run(async (signal) => {
      const reference = parseGameUrl(url)
      let pgn: string
      if (reference.site === 'lichess') {
        setProgress('Downloading from Lichess…')
        pgn = await fetchLichessPgn(reference.id, undefined, signal)
      } else {
        pgn = (await chessCom.findGame(username, reference.id, reference.kind, search(signal))).pgn
      }
      const game = parseGame(pgn)
      if (!signal.aborted) onGame(game, reference.site)
    })
  }

  const listGames = () =>
    void run(async (signal) => {
      const list = await chessCom.recentGames(username, LIST_LENGTH, search(signal))
      if (!signal.aborted) setGames(list)
    })

  const pick = (entry: ChessComGame) => {
    try {
      onGame(parseGame(entry.pgn), 'chesscom')
    } catch (failure) {
      setError(failure as Error)
    }
  }

  const needsSettings = error instanceof ImportError && ['no-username', 'user-not-found', 'game-not-found'].includes(error.code)

  return (
    <section className="card">
      <form onSubmit={importLink}>
        <label htmlFor="url">Chess.com or Lichess game link</label>
        <div className="url-row">
          <input id="url" type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={url} placeholder="https://lichess.org/…" onChange={(event) => setUrl(event.target.value)} />
          <button type="submit" className="primary" disabled={!url.trim() || progress !== null}>Import</button>
        </div>
      </form>
      {username ? (
        <button type="button" disabled={progress !== null} onClick={listGames}>Show recent Chess.com games of {username}</button>
      ) : (
        <p className="hint">For Chess.com links, first <Link to="/settings">set your Chess.com username</Link>.</p>
      )}
      {progress && (
        <div className="url-row">
          <span role="status">{progress}</span>
          <button type="button" onClick={() => { running.current?.abort(); setProgress(null) }}>Cancel</button>
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error.message} {needsSettings && <Link to="/settings">Open Settings</Link>}
        </p>
      )}
      {games && games.length === 0 && <p className="hint">No standard games in the searched months.</p>}
      {games && games.length > 0 && (
        <ul className="games">
          {games.map((entry) => (
            <li key={entry.url}>
              <button type="button" onClick={() => pick(entry)}>
                <strong>{entry.white} – {entry.black}</strong>
                <span>{entry.timeClass} · {new Date(entry.endTime * 1000).toLocaleDateString()}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
