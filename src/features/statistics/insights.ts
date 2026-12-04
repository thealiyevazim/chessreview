import type { Motif } from '../../chess/tactics'
import { isMajor, PHASES, type GameRecord } from './game-record'
import { computeStatistics, mean } from './statistics'

export interface Insight {
  id: string
  /** What was observed, with the numbers it rests on. */
  finding: string
  training: string
  /** Games that show it. */
  games: string[]
}

/** Below this, patterns would be coincidence. */
export const MIN_GAMES = 5

const percent = (part: number, whole: number) => Math.round((part / whole) * 100)

const MOTIF_TRAINING: Partial<Record<Motif, string>> = {
  'hanging piece': 'Before every move, check which of your pieces are undefended and what your opponent can capture.',
  capture: 'Practise counting exchanges: list all attackers and defenders of a square before moving.',
  fork: 'Solve knight and pawn fork puzzles; look for two of your pieces that one enemy move can attack.',
  pin: 'Solve pin puzzles and check lines through your king and queen.',
  skewer: 'Watch for your king and queen standing on one line.',
  checkmate: 'Solve mate-in-one and mate-in-two puzzles daily; check your king’s safety before attacking.',
  'back-rank mate': 'Give your king an escape square before the back rank gets weak.',
  'mate threat': 'After each opponent move, ask what they threaten if you do nothing.',
  'discovered attack': 'Look at which piece stands behind the one your opponent is about to move.',
  material: 'Calculate your opponent’s forcing replies (checks, captures, threats) before moving.',
}

/** Rule-based observations. Each one states its own numbers; nothing is said without enough data. */
export function findInsights(records: readonly GameRecord[]): Insight[] {
  const games = records.filter((record) => record.analysis).sort((a, b) => a.order.localeCompare(b.order))
  if (games.length < MIN_GAMES) return []
  const stats = computeStatistics(games)
  const insights: Insight[] = []
  const share = (count: number) => count >= 3 && count / games.length >= 0.4

  // A phase whose rate of serious errors stands out.
  const rates = PHASES.map((phase) => ({ phase, ...stats.phases[phase] })).filter((p) => p.moves >= 20)
  const worst = [...rates].sort((a, b) => b.errors / b.moves - a.errors / a.moves)[0]
  if (worst && worst.errors >= 5 && rates.length > 1) {
    const rest = rates.filter((p) => p !== worst)
    const otherRate = rest.reduce((s, p) => s + p.errors, 0) / rest.reduce((s, p) => s + p.moves, 0)
    const rate = worst.errors / worst.moves
    if (rate >= otherRate * 1.4) {
      insights.push({
        id: `phase-${worst.phase}`,
        finding: `Serious errors are most frequent in the ${worst.phase}: ${percent(worst.errors, worst.moves)}% of your moves there, against ${Math.round(otherRate * 100)}% elsewhere (${worst.errors} errors).`,
        training: {
          opening: 'Review the first move outside theory in your games and learn one reply for each.',
          middlegame: 'Do tactics puzzles and, before moving, list your opponent’s checks, captures and threats.',
          endgame: 'Study basic king and pawn and rook endgames, then replay your own endgames against the engine line.',
        }[worst.phase],
        games: games.filter((g) => g.analysis?.moves.some((m) => m.phase === worst.phase && isMajor(m.category))).map((g) => g.id),
      })
    }
  }

  const repeated = games.filter((g) => g.analysis?.repeatedPiece)
  if (share(repeated.length)) {
    insights.push({
      id: 'repeated-piece',
      finding: `In ${repeated.length} of ${games.length} games you moved the same piece three or more times in the first twelve moves.`,
      training: 'In the opening, bring out each knight and bishop once and castle before moving a piece again, unless there is a concrete reason.',
      games: repeated.map((g) => g.id),
    })
  }

  for (const kind of ['allowed', 'missed'] as const) {
    const motifs = new Set(games.flatMap((g) => g.analysis?.[kind] ?? []))
    for (const motif of motifs) {
      const showing = games.filter((g) => g.analysis?.[kind].includes(motif))
      if (!share(showing.length)) continue
      const label = motif === 'material' ? 'a way to win material' : motif
      insights.push({
        id: `${kind}-${motif}`,
        finding:
          kind === 'allowed'
            ? `In ${showing.length} of ${games.length} games a move of yours allowed ${label}.`
            : `In ${showing.length} of ${games.length} games you missed ${label}.`,
        training: MOTIF_TRAINING[motif] ?? 'Replay these positions and find the move before looking at the engine line.',
        games: showing.map((g) => g.id),
      })
    }
  }

  const moves = games.flatMap((g) => g.analysis?.moves ?? [])
  const facing = moves.filter((m) => m.facingPasser)
  const facingErrors = facing.filter((m) => isMajor(m.category)).length
  const passerGames = games.filter((g) => g.analysis?.moves.some((m) => m.facingPasser && isMajor(m.category)))
  const overall = moves.filter((m) => isMajor(m.category)).length / (moves.length || 1)
  if (passerGames.length >= 3 && facing.length >= 15 && facingErrors / facing.length >= overall * 1.4) {
    insights.push({
      id: 'passed-pawns',
      finding: `With an advanced enemy passed pawn on the board you err more often: ${percent(facingErrors, facing.length)}% of moves against ${Math.round(overall * 100)}% overall (${passerGames.length} games).`,
      training: 'Practise stopping passed pawns: blockade them early and bring the king or a rook behind them.',
      games: passerGames.map((g) => g.id),
    })
  }

  const { white, black } = stats
  if (white.games >= 3 && black.games >= 3 && white.accuracy !== null && black.accuracy !== null && Math.abs(white.accuracy - black.accuracy) >= 8) {
    const weaker = white.accuracy < black.accuracy ? 'White' : 'Black'
    insights.push({
      id: 'color',
      finding: `Your accuracy is clearly lower with ${weaker}: ${white.accuracy.toFixed(1)}% as White, ${black.accuracy.toFixed(1)}% as Black.`,
      training: `Pick one simple opening system for ${weaker} and review each game you play with it.`,
      games: games.filter((g) => g.color === (weaker === 'White' ? 'w' : 'b')).map((g) => g.id),
    })
  }

  if (games.length >= 10) {
    const recent = mean(games.slice(-5).map((g) => g.analysis?.accuracy ?? null))
    const earlier = mean(games.slice(-10, -5).map((g) => g.analysis?.accuracy ?? null))
    if (recent !== null && earlier !== null && Math.abs(recent - earlier) >= 5) {
      insights.push({
        id: 'trend',
        finding: `Your accuracy ${recent > earlier ? 'rose' : 'fell'} from ${earlier.toFixed(1)}% to ${recent.toFixed(1)}% over your last five games compared with the five before.`,
        training: recent > earlier ? 'Keep your current routine.' : 'Slow down and review each loss the same day.',
        games: games.slice(-5).map((g) => g.id),
      })
    }
  }
  return insights
}
