import { parseGame } from '../chess/pgn-parser'
import { gamePositions } from '../chess/position'
import type { PositionAnalysis } from '../engine/engine.types'
import { gameId } from './game-id'
import type { Database } from './indexeddb'
import type { SavedAnalysis, SavedGame } from './repositories/games.repository'
import { createSettingsRepository, type UserSettings } from './repositories/settings.repository'

const FORMAT = 'chessreview-export'

export interface ImportSummary {
  added: number
  updated: number
  /** Entries that were not valid and were left out. */
  rejected: number
}

export async function exportData(db: Database): Promise<string> {
  const [games, analyses, settings] = await Promise.all([
    db.all<SavedGame>('games'),
    db.all<SavedAnalysis>('analyses'),
    createSettingsRepository(db).load(),
  ])
  return JSON.stringify({ format: FORMAT, version: 1, games, analyses, settings })
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null
const isScore = (value: unknown) => isObject(value) && (value['type'] === 'cp' || value['type'] === 'mate') && Number.isFinite(value['value'])

function isEvaluation(value: unknown): boolean {
  if (isScore(value)) return true
  if (!isObject(value) || value['type'] !== 'terminal' || !isObject(value['state'])) return false
  const { winner, reason } = value['state']
  return (winner === 'w' || winner === 'b' || winner === null) && typeof reason === 'string'
}

function isPosition(value: unknown, fen: string): value is PositionAnalysis {
  if (!isObject(value) || value['fen'] !== fen || !isEvaluation(value['evaluation'])) return false
  const lines = value['lines']
  return (
    (value['bestMove'] === null || typeof value['bestMove'] === 'string') &&
    typeof value['depth'] === 'number' &&
    Array.isArray(lines) &&
    lines.every((line) => isObject(line) && isScore(line['score']) && Array.isArray(line['pv']) && line['pv'].every((move) => typeof move === 'string'))
  )
}

/** An analysis from a file, accepted only when it really belongs to the positions of the game. */
function readAnalysis(value: unknown, id: string, positions: string[]): SavedAnalysis | null {
  if (!isObject(value) || !Array.isArray(value['results']) || value['results'].length !== positions.length) return null
  const settings = value['settings']
  if (!isObject(settings) || typeof settings['depth'] !== 'number' || typeof settings['multiPv'] !== 'number') return null
  const results = value['results'] as unknown[]
  if (!results.every((result, index) => result === null || isPosition(result, positions[index] ?? ''))) return null
  return {
    gameId: id,
    engineVersion: String(value['engineVersion']),
    engineName: typeof value['engineName'] === 'string' ? value['engineName'] : null,
    settings: settings as unknown as SavedAnalysis['settings'],
    results: results as (PositionAnalysis | null)[],
    complete: results.every(Boolean),
    updatedAt: Number(value['updatedAt']) || 0,
  }
}

const analyzedCount = (analysis: SavedAnalysis | undefined) => analysis?.results.filter(Boolean).length ?? -1

/**
 * Merges an exported file into the local data. Games are parsed again from their PGN, existing
 * games are never removed, and a local analysis is only replaced by a more complete one.
 */
export async function importData(db: Database, text: string): Promise<ImportSummary> {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('This file is not a ChessReview export.')
  }
  if (!isObject(data) || data['format'] !== FORMAT || data['version'] !== 1 || !Array.isArray(data['games'])) {
    throw new Error('This file is not a ChessReview export.')
  }
  const analyses = new Map<unknown, unknown>(
    (Array.isArray(data['analyses']) ? data['analyses'] : []).filter(isObject).map((entry) => [entry['gameId'], entry]),
  )
  const summary: ImportSummary = { added: 0, updated: 0, rejected: 0 }

  for (const entry of data['games'] as unknown[]) {
    const stored = isObject(entry) && isObject(entry['game']) ? entry['game']['pgn'] : undefined
    let game
    try {
      game = parseGame(String(stored))
    } catch {
      summary.rejected++
      continue
    }
    const source = (entry as Record<string, unknown>)
    const id = gameId(game)
    const existing = await db.get<SavedGame>('games', id)
    if (!existing) {
      await db.put<SavedGame>('games', {
        id,
        game,
        source: source['source'] === 'chesscom' || source['source'] === 'lichess' ? source['source'] : 'pgn',
        addedAt: Number(source['addedAt']) || Date.now(),
        openedAt: Number(source['openedAt']) || Date.now(),
      })
      summary.added++
    }
    const raw = analyses.get(source['id'])
    if (!raw) continue
    const analysis = readAnalysis(raw, id, gamePositions(game))
    if (!analysis) summary.rejected++
    else if (analyzedCount(analysis) > analyzedCount(await db.get<SavedAnalysis>('analyses', id))) {
      await db.put('analyses', analysis)
      if (existing) summary.updated++
    }
  }

  // Settings of the file only fill in what has not been set here.
  const imported = data['settings']
  if (isObject(imported)) {
    const repository = createSettingsRepository(db)
    const current = await repository.load()
    const pick = (key: 'chessComUsername' | 'otherNames') => current[key] || (typeof imported[key] === 'string' ? (imported[key] as string) : '')
    const next: UserSettings = { ...current, chessComUsername: pick('chessComUsername'), otherNames: pick('otherNames') }
    await repository.save(next)
  }
  return summary
}
