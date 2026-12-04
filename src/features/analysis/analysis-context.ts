import { createContext, useContext } from 'react'
import type { GameSource } from '../../database/repositories/games.repository'
import type { EngineSettings, PositionAnalysis } from '../../engine/engine.types'
import type { ParsedGame } from '../../types/game'

export type AnalysisStatus = 'idle' | 'starting' | 'running' | 'done' | 'cancelled' | 'error'

export interface AnalysisState {
  game: ParsedGame | null
  gameId: string | null
  settings: EngineSettings | null
  /** One slot per position; empty slots are not analyzed yet. */
  results: (PositionAnalysis | undefined)[]
  status: AnalysisStatus
  error: string | null
  engineName: string | null
  /** Estimate from the speed of the current run. */
  secondsLeft: number | null
  /** Number of engines working side by side. */
  engines: number
  /** The saved results come from another engine build. */
  outdated: boolean
  storageError: string | null
}

export interface AnalysisApi extends AnalysisState {
  /** The page was hidden during the running analysis, which the system may have paused. */
  backgrounded: boolean
  /** Saves the game and analyzes it, reusing saved results made with the same settings. Returns its id. */
  open(game: ParsedGame, source: GameSource, settings: EngineSettings): string
  /** Shows a saved game without starting the engine. Resolves to false when there is no such game. */
  openSaved(id: string): Promise<boolean>
  reanalyze(settings: EngineSettings): void
  cancel(): void
  resume(): void
  remove(id: string): Promise<void>
}

export const AnalysisContext = createContext<AnalysisApi | null>(null)

export function useAnalysis(): AnalysisApi {
  const api = useContext(AnalysisContext)
  if (!api) throw new Error('useAnalysis needs an AnalysisProvider.')
  return api
}
