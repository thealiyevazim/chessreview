import type { Evaluation, Score } from '../chess/evaluation'

export interface EngineSettings {
  depth: number
  /** Optional limit per position in milliseconds. */
  movetimeMs: number | null
  /** Optional node limit per position. */
  nodes: number | null
  multiPv: number
  hashMb: number
}

export type PresetName = 'fast' | 'balanced' | 'deep'

export const PRESETS: Record<PresetName, EngineSettings> = {
  fast: { depth: 11, movetimeMs: null, nodes: null, multiPv: 2, hashMb: 16 },
  balanced: { depth: 16, movetimeMs: null, nodes: null, multiPv: 2, hashMb: 32 },
  deep: { depth: 20, movetimeMs: null, nodes: null, multiPv: 2, hashMb: 32 },
}

export interface EngineLine {
  multiPv: number
  depth: number
  /** As reported by the engine: relative to the side to move. */
  score: Score
  pv: string[]
}

export interface SearchResult {
  bestMove: string | null
  lines: EngineLine[]
  nodes: number
  timeMs: number
}

export interface AnalysisLine {
  depth: number
  /** White's point of view. */
  score: Score
  pv: string[]
}

export interface PositionAnalysis {
  fen: string
  /** White's point of view. */
  evaluation: Evaluation
  bestMove: string | null
  lines: AnalysisLine[]
  depth: number
  nodes: number
  timeMs: number
}

/** The part of a Web Worker the engine service relies on. */
export interface EngineTransport {
  send(command: string): void
  onLine(listener: (line: string) => void): void
  onError(listener: (message: string) => void): void
  terminate(): void
}

/** Stored analyses made by another engine build are marked as outdated. */
export const ENGINE_VERSION = 'stockfish-19.0.1-lite-single'

export function sameSettings(a: EngineSettings, b: EngineSettings): boolean {
  return (Object.keys(PRESETS.fast) as (keyof EngineSettings)[]).every((key) => a[key] === b[key])
}
