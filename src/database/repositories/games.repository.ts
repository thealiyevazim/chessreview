import type { EngineSettings, PositionAnalysis } from '../../engine/engine.types'
import type { ParsedGame } from '../../types/game'
import { gameId } from '../game-id'
import type { Database } from '../indexeddb'

export type GameSource = 'pgn' | 'chesscom' | 'lichess'

export interface SavedGame {
  id: string
  game: ParsedGame
  source: GameSource
  addedAt: number
  openedAt: number
}

export interface SavedAnalysis {
  gameId: string
  /** Identifies the engine build the results came from. */
  engineVersion: string
  engineName: string | null
  settings: EngineSettings
  results: (PositionAnalysis | null)[]
  complete: boolean
  updatedAt: number
}

export interface GameListItem extends SavedGame {
  analyzed: number
  positions: number
}

export function createGamesRepository(db: Database, now: () => number = Date.now) {
  return {
    /** Adds the game, or refreshes the stored copy when it is already there. */
    async save(game: ParsedGame, source: GameSource): Promise<SavedGame> {
      const id = gameId(game)
      const existing = await db.get<SavedGame>('games', id)
      const saved: SavedGame = existing ? { ...existing, openedAt: now() } : { id, game, source, addedAt: now(), openedAt: now() }
      await db.put('games', saved)
      return saved
    },
    load: (id: string) => db.get<SavedGame>('games', id),
    async list(): Promise<GameListItem[]> {
      const [games, analyses] = await Promise.all([db.all<SavedGame>('games'), db.all<SavedAnalysis>('analyses')])
      const byId = new Map(analyses.map((analysis) => [analysis.gameId, analysis]))
      return games
        .sort((a, b) => b.openedAt - a.openedAt)
        .map((saved) => ({
          ...saved,
          analyzed: byId.get(saved.id)?.results.filter(Boolean).length ?? 0,
          positions: saved.game.moves.length + 1,
        }))
    },
    remove: (id: string) => db.remove(['games', 'analyses'], id),
    saveAnalysis: (analysis: SavedAnalysis) => db.put('analyses', analysis),
    loadAnalysis: (id: string) => db.get<SavedAnalysis>('analyses', id),
  }
}
