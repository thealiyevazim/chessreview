import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { gamesRepository, settingsRepository } from '../../database/repositories'
import { playerNames } from '../../database/repositories/settings.repository'
import { useOpeningBook } from '../analysis/useOpeningBook'
import { buildRecord, PHASES, type GameRecord } from './game-record'
import { findInsights, MIN_GAMES } from './insights'
import { computeStatistics, type Score, type Statistics } from './statistics'

interface Loaded {
  records: GameRecord[]
  names: string[]
  saved: number
}

const percent = (value: number | null) => (value === null ? '—' : `${value.toFixed(1)}%`)
const wdl = (score: Score) => `${score.wins} / ${score.draws} / ${score.losses}`

export function StatisticsPage() {
  const { book, failed } = useOpeningBook()
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!book) return
    let stopped = false
    const load = async () => {
      const names = playerNames(await settingsRepository.load())
      const games = await gamesRepository.list()
      const records: GameRecord[] = []
      for (const saved of games) {
        const analysis = await gamesRepository.loadAnalysis(saved.id)
        const record = buildRecord({ id: saved.id, game: saved.game, addedAt: saved.addedAt, results: analysis?.results ?? null }, names, book)
        if (record) records.push(record)
        // Let the page stay responsive between games.
        await new Promise((resolve) => setTimeout(resolve, 0))
        if (stopped) return
      }
      setData({ records, names, saved: games.length })
    }
    load().catch(() => setError('Saved games cannot be read on this device.'))
    return () => {
      stopped = true
    }
  }, [book])

  return (
    <main className="import statistics">
      <Link to="/">← Back</Link>
      {(error || failed) && <p className="error" role="alert">{error ?? 'The opening database could not be loaded.'}</p>}
      {!data && !error && !failed && <p role="status">Reading your games…</p>}
      {data && <Content data={data} />}
    </main>
  )
}

function Content({ data }: { data: Loaded }) {
  const stats = useMemo(() => computeStatistics(data.records), [data])
  const insights = useMemo(() => findInsights(data.records), [data])
  const titles = new Map(data.records.map((record) => [record.id, record.title]))

  if (data.names.length === 0) {
    return <p className="card">To know which side is yours, add your player names in <Link to="/settings">Settings</Link>.</p>
  }
  if (data.records.length === 0) {
    return (
      <p className="card">
        None of the {data.saved} saved games has a player called {data.names.join(' or ')}. Import your games, or check the names in <Link to="/settings">Settings</Link>.
      </p>
    )
  }

  return (
    <>
      <section className="card">
        <h2>Your games</h2>
        <p className="hint">
          Players: {data.names.join(', ')}. {data.records.length} of {data.saved} saved games are yours; {stats.analyzed} are fully analyzed.
        </p>
        <table>
          <thead>
            <tr><th /><th scope="col">Games</th><th scope="col">Win / draw / loss</th><th scope="col">Accuracy</th></tr>
          </thead>
          <tbody>
            <Row label="All" score={stats.total} accuracy={stats.accuracy} />
            <Row label="White" score={stats.white} accuracy={stats.white.accuracy} />
            <Row label="Black" score={stats.black} accuracy={stats.black.accuracy} />
            <Row label="With an endgame" score={stats.endgames} accuracy={stats.endgames.accuracy} />
          </tbody>
        </table>
        <p className="hint">Accuracy in the last row covers endgame moves only.</p>
      </section>

      <section className="card">
        <h2>Recurring patterns</h2>
        {stats.analyzed < MIN_GAMES ? (
          <p className="hint">Patterns need at least {MIN_GAMES} fully analyzed games of yours. You have {stats.analyzed}.</p>
        ) : insights.length === 0 ? (
          <p className="hint">No pattern stands out in these games.</p>
        ) : (
          <ul className="insights">
            {insights.map((insight) => (
              <li key={insight.id}>
                <p><strong>{insight.finding}</strong></p>
                <p>Training: {insight.training}</p>
                <p className="hint examples">
                  Examples:
                  {insight.games.slice(-3).map((id) => (
                    <Link key={id} to={`/review/${id}`}>{titles.get(id)}</Link>
                  ))}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {stats.analyzed > 0 && <Details stats={stats} />}
    </>
  )
}

function Row({ label, score, accuracy }: { label: string; score: Score; accuracy: number | null }) {
  return (
    <tr><th scope="row">{label}</th><td>{score.games}</td><td>{wdl(score)}</td><td>{percent(accuracy)}</td></tr>
  )
}

function Details({ stats }: { stats: Statistics }) {
  const { perGame } = stats
  return (
    <>
      {stats.trend.length > 1 && (
        <section className="card">
          <h2>Accuracy over time</h2>
          <ResponsiveContainer width="100%" height={180} initialDimension={{ width: 300, height: 180 }}>
            <LineChart data={stats.trend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <XAxis dataKey="id" hide />
              <YAxis domain={[0, 100]} width={32} stroke="#9aa4b2" />
              <Tooltip
                content={({ active, payload }) => {
                  const point = payload?.[0]?.payload as Statistics['trend'][number] | undefined
                  return active && point ? <div className="tooltip">{`${point.label}\n${point.accuracy.toFixed(1)}%`}</div> : null
                }}
              />
              <Line dataKey="accuracy" stroke="#2fbf9b" strokeWidth={2} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </section>
      )}

      <section className="card">
        <h2>Errors</h2>
        {perGame && (
          <p>
            Per game: {perGame.blunders.toFixed(1)} blunders, {perGame.mistakes.toFixed(1)} mistakes, {perGame.inaccuracies.toFixed(1)} inaccuracies, {perGame.misses.toFixed(1)} misses.
            <br />Average centipawn loss: {stats.acpl === null ? '—' : Math.round(stats.acpl)}.
          </p>
        )}
        <table>
          <thead><tr><th /><th scope="col">Moves</th><th scope="col">Serious errors</th><th scope="col">Accuracy</th></tr></thead>
          <tbody>
            {PHASES.map((phase) => {
              const row = stats.phases[phase]
              return <tr key={phase}><th scope="row">{phase}</th><td>{row.moves}</td><td>{row.errors}</td><td>{percent(row.accuracy)}</td></tr>
            })}
          </tbody>
        </table>
        <p>
          <span className="hint">Missed tactical chances: </span>
          {stats.missedMotifs.length ? stats.missedMotifs.map(([motif, count]) => `${motif} ${count}`).join(', ') : 'none established'}
        </p>
      </section>

      {stats.openings.length > 0 && (
        <section className="card">
          <h2>Openings</h2>
          <table>
            <thead><tr><th /><th scope="col">Games</th><th scope="col">W / D / L</th><th scope="col">Accuracy</th></tr></thead>
            <tbody>
              {stats.openings.slice(0, 12).map((opening) => <Row key={opening.name} label={opening.name} score={opening} accuracy={opening.accuracy} />)}
            </tbody>
          </table>
        </section>
      )}
    </>
  )
}
