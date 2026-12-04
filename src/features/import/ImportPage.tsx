import { useState, type DragEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { parsePgn, type PgnParseResult } from '../../chess/pgn-parser'
import { EngineOptions } from '../../components/game-import/EngineOptions'
import type { GameSource } from '../../database/repositories/games.repository'
import type { ParsedGame } from '../../types/game'
import { useAnalysis } from '../analysis/analysis-context'
import { useSettings } from '../settings/useSettings'
import { LinkImport } from './LinkImport'
import { RecentGames } from './RecentGames'

const MAX_FILE_BYTES = 5 * 1024 * 1024

export function ImportPage() {
  const analysis = useAnalysis()
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const { settings, save, error: settingsError } = useSettings()
  const [parsed, setParsed] = useState<PgnParseResult | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)

  const open = (game: ParsedGame, source: GameSource = 'pgn') => {
    if (settings) navigate(`/review/${analysis.open(game, source, settings.engine)}`)
  }

  const submit = (pgn: string) => {
    const result = parsePgn(pgn)
    setParsed(result)
    const [first] = result.games
    if (first && result.games.length === 1 && result.errors.length === 0) open(first)
  }

  const load = async (file: File | undefined) => {
    setFileError(null)
    setParsed(null)
    if (!file) return
    if (file.size > MAX_FILE_BYTES) {
      setFileError('The file is larger than 5 MB. Split it into smaller files.')
      return
    }
    try {
      setText(await file.text())
    } catch {
      setFileError('The file could not be read.')
    }
  }

  const drop = (event: DragEvent) => {
    event.preventDefault()
    setDragging(false)
    void load(event.dataTransfer.files[0])
  }

  return (
    <main className="import">
      <p className="lead">Review your chess games with Stockfish, running entirely on this device.</p>

      {settingsError && <p className="error" role="alert">{settingsError}</p>}

      {settings && (
        <>
          <section className="card">
            <h2>Analysis depth</h2>
            <EngineOptions settings={settings.engine} onChange={(engine) => void save({ ...settings, engine })} />
          </section>
          <LinkImport settings={settings} onGame={open} />
        </>
      )}

      <section
        className={dragging ? 'card dragging' : 'card'}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={drop}
      >
        <label htmlFor="pgn">Paste PGN, or drop a .pgn file here</label>
        <textarea
          id="pgn"
          rows={10}
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          value={text}
          placeholder={'[White "…"]\n[Black "…"]\n\n1. e4 e5 2. Nf3 …'}
          onChange={(event) => {
            setText(event.target.value)
            setParsed(null)
          }}
        />
        <label className="file">
          Choose .pgn file
          <input
            type="file"
            accept=".pgn,application/x-chess-pgn,text/plain"
            onChange={(event) => {
              void load(event.target.files?.[0])
              event.target.value = ''
            }}
          />
        </label>
        <button type="button" className="primary" disabled={!text.trim() || !settings} onClick={() => submit(text)}>
          Analyze game
        </button>
      </section>

      {fileError && <p className="error" role="alert">{fileError}</p>}

      {parsed && parsed.games.length === 0 && parsed.errors.length === 0 && (
        <p className="error" role="alert">No game was found in this text.</p>
      )}

      {parsed && parsed.errors.length > 0 && (
        <ul className="error" role="alert">
          {parsed.errors.map((error) => (
            <li key={error.gameNumber}>Game {error.gameNumber}: {error.message}</li>
          ))}
        </ul>
      )}

      {parsed && parsed.games.length > 0 && (
        <section className="card">
          <h2>Choose a game</h2>
          <ul className="games">
            {parsed.games.map((game, index) => (
              <li key={index}>
                <button type="button" onClick={() => open(game)}>
                  <strong>{game.white.name} – {game.black.name}</strong>
                  <span>{game.result} · {Math.ceil(game.moves.length / 2)} moves{game.date ? ` · ${game.date}` : ''}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <RecentGames />
    </main>
  )
}
