import { toWhitePerspective } from '../chess/evaluation'
import { legalMoveCount, sideToMove, terminalState } from '../chess/position'
import type { EngineSettings, PositionAnalysis } from './engine.types'
import type { StockfishService } from './stockfish.service'

export type AnalysisEngine = Pick<StockfishService, 'init' | 'newGame' | 'analyze' | 'name'>

export type AnalysisCache = Map<string, PositionAnalysis>

export interface AnalyzeGameOptions {
  positions: readonly string[]
  settings: EngineSettings
  /** One or more independent engines that share the work. */
  engines: readonly AnalysisEngine[]
  cache: AnalysisCache
  /** Results of an earlier, interrupted run with the same settings. */
  existing?: readonly (PositionAnalysis | undefined)[]
  signal?: AbortSignal
  onResult: (index: number, analysis: PositionAnalysis) => void
  onDepth?: (index: number, depth: number) => void
}

/** The full-move counter does not change the evaluation, so it is left out of the key. */
export function cacheKey(fen: string, engineName: string, settings: EngineSettings): string {
  const { depth, movetimeMs, nodes, multiPv, hashMb } = settings
  return [engineName, depth, movetimeMs, nodes, multiPv, hashMb, fen.split(' ').slice(0, 5).join(' ')].join('|')
}

async function analyzePosition(
  engine: AnalysisEngine,
  index: number,
  fen: string,
  options: AnalyzeGameOptions,
): Promise<PositionAnalysis> {
  const state = terminalState(fen)
  if (state) {
    // The rules decide these positions; there is nothing to search.
    return { fen, evaluation: { type: 'terminal', state }, bestMove: null, lines: [], depth: 0, nodes: 0, timeMs: 0 }
  }

  const { settings, cache, signal } = options
  const key = cacheKey(fen, engine.name, settings)
  const cached = cache.get(key)
  if (cached) return { ...cached, fen }

  const multiPv = Math.min(settings.multiPv, legalMoveCount(fen))
  const search = await engine.analyze(fen, { ...settings, multiPv }, {
    signal,
    onDepth: (depth) => options.onDepth?.(index, depth),
  })
  const turn = sideToMove(fen)
  const lines = search.lines.map((line) => ({
    depth: line.depth,
    score: toWhitePerspective(line.score, turn),
    pv: line.pv,
  }))
  const first = lines[0]
  if (!first) throw new Error('The engine returned no evaluation.')

  const analysis: PositionAnalysis = {
    fen,
    evaluation: first.score,
    bestMove: search.bestMove,
    lines,
    depth: first.depth,
    nodes: search.nodes,
    timeMs: search.timeMs,
  }
  cache.set(key, analysis)
  return analysis
}

/**
 * Analyzes every position. The engines take positions from one queue in game order, so early moves
 * are ready first. Engines that cannot start (for example for lack of memory) are left out.
 * Rejects with an AbortError when cancelled.
 */
export async function analyzeGame(options: AnalyzeGameOptions): Promise<void> {
  const { engines, positions, existing, signal } = options
  signal?.throwIfAborted()
  const queue = positions.map((fen, index) => ({ fen, index })).filter(({ index }) => !existing?.[index])
  if (queue.length === 0) return

  // One at a time: without a network, Safari never answers the second of two engine workers that are
  // started together.
  const ready: AnalysisEngine[] = []
  let startFailure: unknown
  for (const engine of engines.slice(0, queue.length)) {
    signal?.throwIfAborted()
    try {
      await engine.init()
      await engine.newGame()
      ready.push(engine)
    } catch (error) {
      startFailure ??= error
    }
  }
  signal?.throwIfAborted()
  if (ready.length === 0) throw startFailure ?? new Error('No engine is available.')

  // The first failure stops the other engines too.
  const failed = new AbortController()
  const combined = signal ? AbortSignal.any([signal, failed.signal]) : failed.signal
  let failure: unknown
  let next = 0

  const work = async (engine: AnalysisEngine) => {
    try {
      for (let job = queue[next++]; job; job = queue[next++]) {
        combined.throwIfAborted()
        const analysis = await analyzePosition(engine, job.index, job.fen, { ...options, signal: combined })
        combined.throwIfAborted()
        options.onResult(job.index, analysis)
      }
    } catch (error) {
      if (!combined.aborted) {
        failure = error
        failed.abort()
      }
    }
  }
  // Every engine has stopped before this returns.
  await Promise.all(ready.map(work))
  if (failure) throw failure
  signal?.throwIfAborted()
}
