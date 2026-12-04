import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { reviewGame } from '../../chess/move-classifier'
import { findOpening } from '../../chess/openings'
import { DEFAULT_REVIEW_CONFIG } from '../../chess/review-config'
import { gamePositions } from '../../chess/position'
import { PRESETS, sameSettings, type PresetName } from '../../engine/engine.types'
import { AnalysisPanel } from '../../components/analysis-panel/AnalysisPanel'
import { PreviewBar } from '../../components/analysis-panel/PreviewBar'
import { Board } from '../../components/chessboard/Board'
import { EvaluationBar } from '../../components/evaluation-bar/EvaluationBar'
import { EvaluationChart } from '../../components/evaluation-chart/EvaluationChart'
import { GameSummary } from '../../components/game-review/GameSummary'
import { MoveList } from '../../components/move-list/MoveList'
import type { ParsedGame, PlayerInfo } from '../../types/game'
import { useAnalysis, type AnalysisApi } from './analysis-context'
import type { Preview } from './preview'
import { useOpeningBook } from './useOpeningBook'

type Tab = 'board' | 'moves' | 'analysis'
const TABS: Tab[] = ['board', 'moves', 'analysis']

const playerLabel = (player: PlayerInfo) => (player.rating ? `${player.name} (${player.rating})` : player.name)

export function ReviewPage() {
  const { id = '' } = useParams()
  const analysis = useAnalysis()
  const [missing, setMissing] = useState<string | null>(null)
  const { openSaved, gameId, game } = analysis

  // After a reload, or from the list of recent games, the game comes from storage.
  useEffect(() => {
    if (gameId !== id) void openSaved(id).then((found) => !found && setMissing(id))
  }, [id, gameId, openSaved])

  if (missing === id) return <Navigate to="/" replace />
  if (!game || gameId !== id) return <main className="import"><p role="status">Opening the game…</p></main>
  return <Review key={id} game={game} analysis={analysis} />
}

function Reanalyze({ analysis }: { analysis: AnalysisApi }) {
  const names = Object.keys(PRESETS) as PresetName[]
  const used = names.find((name) => analysis.settings && sameSettings(analysis.settings, PRESETS[name]))
  const [preset, setPreset] = useState<PresetName>(used ?? 'balanced')
  return (
    <div className="reanalyze">
      <select aria-label="Depth for reanalysis" value={preset} onChange={(event) => setPreset(event.target.value as PresetName)}>
        {names.map((name) => (
          <option key={name} value={name}>{name} · depth {PRESETS[name].depth}</option>
        ))}
      </select>
      <button type="button" onClick={() => analysis.reanalyze(PRESETS[preset])}>Reanalyze</button>
    </div>
  )
}

function Progress({ analysis }: { analysis: AnalysisApi }) {
  const total = analysis.results.length
  const done = analysis.results.filter(Boolean).length
  const { status, secondsLeft, engines } = analysis
  const left = secondsLeft === null ? '' : secondsLeft < 60 ? ` · about ${Math.max(1, secondsLeft)} s left` : ` · about ${Math.ceil(secondsLeft / 60)} min left`
  const active = status === 'starting' || status === 'running'
  const message = {
    idle: '',
    starting: 'Loading the engine…',
    running: `Analyzing: ${done} of ${total} positions${left}`,
    done: `Analysis complete: ${total} positions`,
    cancelled: `Analysis not finished: ${done} of ${total} positions`,
    error: `Analysis failed: ${analysis.error}`,
  }[status]

  return (
    <div className={status === 'error' ? 'progress error' : 'progress'}>
      <div>
        <span role="status">{message}</span>
        {analysis.engineName && <small>{analysis.engineName}{active && engines > 1 ? ` × ${engines}` : ''}</small>}
      </div>
      {active && <button type="button" onClick={analysis.cancel}>Cancel</button>}
      {(status === 'cancelled' || status === 'error') && <button type="button" onClick={analysis.resume}>Resume</button>}
      <progress max={total} value={done} aria-label="Analyzed positions" />
      {active && (
        <p className={analysis.backgrounded ? 'note warning' : 'note'} role={analysis.backgrounded ? 'alert' : undefined}>
          {analysis.backgrounded
            ? 'The app was in the background, where the system may pause or stop analysis. Finished positions are saved.'
            : 'Keep ChessReview open until the analysis ends. Phones pause apps in the background.'}
        </p>
      )}
      {(status === 'cancelled' || status === 'error') && done > 0 && <p className="note">Finished positions are saved. Resume continues from there.</p>}
      {analysis.outdated && <p className="note">These results come from another engine version. Reanalyze to update them.</p>}
      {analysis.storageError && <p className="note error" role="alert">{analysis.storageError}</p>}
      {!active && <Reanalyze analysis={analysis} />}
    </div>
  )
}

function Review({ game, analysis }: { game: ParsedGame; analysis: AnalysisApi }) {
  const [current, setCurrent] = useState(0)
  const [orientation, setOrientation] = useState<'white' | 'black'>('white')
  const [showBest, setShowBest] = useState(true)
  const [tab, setTab] = useState<Tab>('board')
  const last = game.moves.length
  const [preview, setPreview] = useState<Preview | null>(null)
  const go = useCallback(
    (index: number) => {
      setPreview(null)
      setCurrent(Math.min(last, Math.max(0, index)))
    },
    [last],
  )
  const { book, failed: bookFailed } = useOpeningBook()
  const opening = useMemo(() => (book ? findOpening(book, game) : null), [book, game])
  const reviews = useMemo(
    () => reviewGame(game, analysis.results, DEFAULT_REVIEW_CONFIG, opening?.theoryPlies ?? 0),
    [game, analysis.results, opening],
  )

  const board = useRef<HTMLElement>(null)
  const showPreview = (next: Preview) => {
    setPreview(next)
    setTab('board')
    // The line may have been clicked far below the board; wait until the board tab is visible.
    requestAnimationFrame(() => board.current?.scrollIntoView({ block: 'nearest' }))
  }
  // Inside an engine line, previous and next walk the line; stepping off its start returns to the game.
  const step = useCallback(
    (delta: number) => {
      if (!preview) return go(current + delta)
      const index = preview.index + delta
      if (index < 0) return setPreview(null)
      setPreview({ ...preview, index: Math.min(preview.steps.length - 1, index) })
    },
    [preview, current, go],
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      const action = { ArrowLeft: () => step(-1), ArrowRight: () => step(1), Home: () => go(0), End: () => go(last), Escape: () => setPreview(null) }[event.key]
      if (!action) return
      event.preventDefault()
      action()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [last, go, step])

  const result = analysis.results[current]
  const shown = preview?.steps[preview.index]
  const fen = shown?.fen ?? gamePositions(game)[current] ?? game.startFen
  const played = game.moves[current - 1]
  const highlight = shown ? { from: shown.uci.slice(0, 2), to: shown.uci.slice(2, 4) } : played
  const atStart = !preview && current === 0
  const atEnd = preview ? preview.index === preview.steps.length - 1 : current === last
  const [top, bottom] = orientation === 'white' ? [game.black, game.white] : [game.white, game.black]

  return (
    <main className="review" data-tab={tab}>
      <div className="summary">
        <Link to="/">← New game</Link>
        <strong>{playerLabel(game.white)} – {playerLabel(game.black)}</strong>
        <span>{game.result}{game.date ? ` · ${game.date}` : ''}</span>
      </div>
      <Progress analysis={analysis} />

      <nav className="tabs" aria-label="Review sections">
        {TABS.map((name) => (
          <button key={name} type="button" aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>
        ))}
      </nav>

      <section className="board-column" ref={board}>
        <div className="player">{playerLabel(top)}</div>
        <div className="board-row">
          <EvaluationBar evaluation={preview ? preview.evaluation : result?.evaluation} orientation={orientation} />
          <Board fen={fen} orientation={orientation} lastMove={highlight} bestMove={showBest && !preview ? (result?.bestMove ?? null) : null} verdict={preview ? undefined : reviews[current - 1]?.category} />
        </div>
        <div className="player">{playerLabel(bottom)}</div>
      </section>

      <div className="controls">
        <button type="button" aria-label="First position" disabled={atStart} onClick={() => go(0)}>⏮</button>
        <button type="button" aria-label="Previous move" disabled={atStart} onClick={() => step(-1)}>◀</button>
        <button type="button" aria-label="Next move" disabled={atEnd} onClick={() => step(1)}>▶</button>
        <button type="button" aria-label="Last position" disabled={current === last} onClick={() => go(last)}>⏭</button>
        <button type="button" onClick={() => setOrientation(orientation === 'white' ? 'black' : 'white')}>Flip</button>
        <button type="button" aria-pressed={showBest} onClick={() => setShowBest(!showBest)}>Best move</button>
      </div>

      <section className="moves-column">
        <MoveList moves={game.moves} reviews={reviews} current={current} onSelect={go} />
      </section>
      <section className="analysis-column">
        {preview && <PreviewBar preview={preview} moves={game.moves} onStep={(index) => setPreview({ ...preview, index })} onExit={() => setPreview(null)} />}
        <AnalysisPanel
          current={current}
          analysis={result}
          previousAnalysis={analysis.results[current - 1]}
          played={played}
          review={reviews[current - 1]}
          deviation={opening?.deviation?.move.ply === current ? opening.deviation : null}
          previousMove={game.moves[current - 2]}
          player={played && (played.color === 'w' ? game.white : game.black)}
          preview={preview}
          onPreview={showPreview}
        />
      </section>
      <section className="chart-row">
        <EvaluationChart moves={game.moves} results={analysis.results} reviews={reviews} current={current} onSelect={go} />
      </section>
      <section className="stats-row">
        <GameSummary game={game} reviews={reviews} opening={opening} openingFailed={bookFailed} onSelect={go} />
      </section>
    </main>
  )
}
