import { isMajor, PHASES, type GameRecord, type Phase, type PlayerMove } from './game-record'

export interface Score {
  games: number
  wins: number
  losses: number
  draws: number
}

export interface PhaseStats {
  moves: number
  errors: number
  accuracy: number | null
}

export interface OpeningStats extends Score {
  name: string
  accuracy: number | null
}

export interface Statistics {
  total: Score
  white: Score & { accuracy: number | null }
  black: Score & { accuracy: number | null }
  analyzed: number
  accuracy: number | null
  /** Average centipawn loss; moves with mate scores are left out. */
  acpl: number | null
  perGame: { blunders: number; mistakes: number; inaccuracies: number; misses: number } | null
  phases: Record<Phase, PhaseStats>
  openings: OpeningStats[]
  missedMotifs: [string, number][]
  /** Games that reached an endgame. */
  endgames: Score & { accuracy: number | null }
  trend: { id: string; label: string; accuracy: number }[]
}

export const mean = (values: readonly (number | null)[]): number | null => {
  const known = values.filter((value): value is number => value !== null)
  return known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : null
}

export function score(records: readonly GameRecord[]): Score {
  const count = (outcome: string) => records.filter((record) => record.outcome === outcome).length
  return { games: records.length, wins: count('win'), losses: count('loss'), draws: count('draw') }
}

const accuracyOf = (records: readonly GameRecord[]) => mean(records.map((record) => record.analysis?.accuracy ?? null))

export function computeStatistics(records: readonly GameRecord[]): Statistics {
  const ordered = [...records].sort((a, b) => a.order.localeCompare(b.order))
  const analyzed = ordered.filter((record) => record.analysis)
  const moves = analyzed.flatMap((record) => record.analysis?.moves ?? [])
  const countOf = (category: PlayerMove['category']) => moves.filter((move) => move.category === category).length
  const side = (color: 'w' | 'b') => {
    const own = ordered.filter((record) => record.color === color)
    return { ...score(own), accuracy: accuracyOf(own) }
  }

  const phases = Object.fromEntries(
    PHASES.map((phase) => {
      const own = moves.filter((move) => move.phase === phase)
      return [phase, { moves: own.length, errors: own.filter((move) => isMajor(move.category)).length, accuracy: mean(own.map((move) => move.accuracy)) }]
    }),
  ) as Record<Phase, PhaseStats>

  const byOpening = new Map<string, GameRecord[]>()
  for (const record of analyzed) {
    const name = record.analysis?.opening
    if (name) byOpening.set(name, [...(byOpening.get(name) ?? []), record])
  }
  const missed = new Map<string, number>()
  for (const motif of analyzed.flatMap((record) => record.analysis?.missed ?? [])) missed.set(motif, (missed.get(motif) ?? 0) + 1)
  const reachedEnd = analyzed.filter((record) => record.analysis?.moves.some((move) => move.phase === 'endgame'))

  return {
    total: score(ordered),
    white: side('w'),
    black: side('b'),
    analyzed: analyzed.length,
    accuracy: accuracyOf(analyzed),
    acpl: mean(moves.map((move) => move.cpLoss)),
    perGame: analyzed.length
      ? {
          blunders: countOf('blunder') / analyzed.length,
          mistakes: countOf('mistake') / analyzed.length,
          inaccuracies: countOf('inaccuracy') / analyzed.length,
          misses: countOf('miss') / analyzed.length,
        }
      : null,
    phases,
    openings: [...byOpening]
      .map(([name, own]) => ({ name, ...score(own), accuracy: accuracyOf(own) }))
      .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name)),
    missedMotifs: [...missed].sort((a, b) => b[1] - a[1]),
    endgames: { ...score(reachedEnd), accuracy: mean(reachedEnd.flatMap((record) => record.analysis?.moves.filter((m) => m.phase === 'endgame').map((m) => m.accuracy) ?? [])) },
    trend: analyzed.flatMap((record) =>
      record.analysis?.accuracy == null ? [] : [{ id: record.id, label: `${record.date ?? ''} ${record.title}`.trim(), accuracy: record.analysis.accuracy }],
    ),
  }
}
