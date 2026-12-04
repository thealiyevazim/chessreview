import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { gamePositions } from '../../chess/position'
import { gameId } from '../../database/game-id'
import { gamesRepository, settingsRepository } from '../../database/repositories'
import type { GameSource, SavedAnalysis } from '../../database/repositories/games.repository'
import { analyzeGame, type AnalysisCache } from '../../engine/analysis.controller'
import { ENGINE_VERSION, sameSettings, type EngineSettings, type PositionAnalysis } from '../../engine/engine.types'
import { currentDevice, engineCount } from '../../engine/pool'
import { StockfishService } from '../../engine/stockfish.service'
import { createWorkerTransport } from '../../engine/worker-transport'
import { useAnalysisGuard } from '../../pwa/analysis-guard'
import { AnalysisContext, type AnalysisApi, type AnalysisState } from '../../features/analysis/analysis-context'
import type { ParsedGame } from '../../types/game'

const EMPTY: AnalysisState = {
  game: null,
  gameId: null,
  settings: null,
  results: [],
  status: 'idle',
  error: null,
  engineName: null,
  secondsLeft: null,
  engines: 1,
  outdated: false,
  storageError: null,
}

type Results = (PositionAnalysis | undefined)[]
type Change = (previous: AnalysisState) => Partial<AnalysisState>
type Update = (change: Change) => void

/** Positions remembered across games; beyond this the memory is given back. */
const CACHE_LIMIT = 1500

const NOT_SAVED = 'This device did not allow saving. The analysis will be lost when the page is closed.'

function restore(saved: SavedAnalysis, positions: number): Results {
  return Array.from({ length: positions }, (_, index) => saved.results[index] ?? undefined)
}

export function AnalysisProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AnalysisState>(EMPTY)
  // Workers are only created when an engine is first used.
  const [services] = useState(() => Array.from({ length: engineCount(currentDevice()) }, () => new StockfishService(createWorkerTransport)))
  const cache = useRef<AnalysisCache>(new Map())
  const running = useRef<AbortController | null>(null)
  const openId = useRef<string | null>(null)

  const backgrounded = useAnalysisGuard(state.gameId, state.status === 'starting' || state.status === 'running')

  /** Replaces whatever is running. The returned update is ignored once this run has been replaced. */
  const begin = useCallback((game: ParsedGame, id: string, settings: EngineSettings | null, results: Results) => {
    running.current?.abort()
    const abort = new AbortController()
    running.current = abort
    openId.current = id
    const update: Update = (change) => {
      if (running.current !== abort) return
      setState((previous) => {
        const patch = change(previous)
        return Object.keys(patch).length > 0 ? { ...previous, ...patch } : previous
      })
    }
    setState({ ...EMPTY, game, gameId: id, settings, results, status: 'starting' })
    return { abort, update }
  }, [])

  const analyze = useCallback(
    async (game: ParsedGame, id: string, settings: EngineSettings, existing: Results, abort: AbortController, update: Update) => {
      const results = [...existing]
      const engineName = () => services[0]?.name ?? null
      const startedAt = Date.now()
      let finished = 0
      if (cache.current.size > CACHE_LIMIT) cache.current.clear()
      // Ask the browser not to evict saved games when storage runs low.
      void navigator.storage?.persist?.().catch(() => false)
      const persist = () => {
        gamesRepository
          .saveAnalysis({
            gameId: id,
            engineVersion: ENGINE_VERSION,
            engineName: engineName(),
            settings,
            results: Array.from(results, (result) => result ?? null),
            complete: Array.from(results).every(Boolean),
            updatedAt: Date.now(),
          })
          .catch(() => update(() => ({ storageError: NOT_SAVED })))
      }
      try {
        await analyzeGame({
          positions: gamePositions(game),
          settings,
          engines: services,
          cache: cache.current,
          existing,
          signal: abort.signal,
          onDepth: () => update((previous) => (previous.status === 'running' ? {} : { status: 'running', engineName: engineName() })),
          onResult: (index, analysis) => {
            if (running.current !== abort) return
            results[index] = analysis
            // Saved after every position, so an interrupted analysis can be resumed.
            persist()
            finished++
            const remaining = Array.from(results).filter((result) => !result).length
            const secondsLeft = Math.round(((Date.now() - startedAt) / finished) * remaining / 1000)
            update(() => ({ status: 'running', engineName: engineName(), results: [...results], secondsLeft }))
          },
        })
        update(() => ({ status: 'done', engineName: engineName(), secondsLeft: null }))
      } catch (error) {
        if (abort.signal.aborted) update(() => ({ status: 'cancelled', secondsLeft: null }))
        else update(() => ({ status: 'error', secondsLeft: null, error: (error as Error).message }))
      } finally {
        // Idle engines would hold their memory, which matters on phones. They restart on demand.
        if (running.current === abort) services.forEach((service) => service.dispose())
      }
    },
    [services],
  )

  /** `settings` is null when a saved game is only being looked at. */
  const load = useCallback(
    async (game: ParsedGame, source: GameSource, settings: EngineSettings | null) => {
      const id = gameId(game)
      const positions = game.moves.length + 1
      const { abort, update } = begin(game, id, settings, new Array(positions))
      let saved: SavedAnalysis | undefined
      try {
        await gamesRepository.save(game, source)
        saved = await gamesRepository.loadAnalysis(id)
      } catch {
        update(() => ({ storageError: NOT_SAVED }))
      }
      if (running.current !== abort) return
      const outdated = saved !== undefined && saved.engineVersion !== ENGINE_VERSION

      if (!settings) {
        const used = saved?.settings ?? (await settingsRepository.load().catch(() => undefined))?.engine
        const results = saved ? restore(saved, positions) : new Array(positions)
        update(() => ({
          results,
          outdated,
          settings: used ?? null,
          engineName: saved?.engineName ?? null,
          status: saved?.complete ? 'done' : 'cancelled',
        }))
        return
      }

      const reusable = saved && !outdated && sameSettings(saved.settings, settings) ? saved : undefined
      const existing: Results = reusable ? restore(reusable, positions) : new Array(positions)
      if (reusable?.complete) {
        update(() => ({ results: existing, engineName: reusable.engineName, status: 'done' }))
        return
      }
      update(() => ({ results: existing }))
      if (abort.signal.aborted) update(() => ({ status: 'cancelled' }))
      else await analyze(game, id, settings, existing, abort, update)
    },
    [begin, analyze],
  )

  useEffect(
    () => () => {
      running.current?.abort()
      services.forEach((service) => service.dispose())
    },
    [services],
  )

  const open = useCallback<AnalysisApi['open']>(
    (game, source, settings) => {
      void load(game, source, settings)
      return gameId(game)
    },
    [load],
  )

  const openSaved = useCallback<AnalysisApi['openSaved']>(
    async (id) => {
      if (openId.current === id) return true
      const saved = await gamesRepository.load(id).catch(() => undefined)
      if (!saved) return false
      if (openId.current !== id) void load(saved.game, saved.source, null)
      return true
    },
    [load],
  )

  const remove = useCallback<AnalysisApi['remove']>(async (id) => {
    if (openId.current === id) {
      running.current?.abort()
      running.current = null
      openId.current = null
      setState(EMPTY)
    }
    await gamesRepository.remove(id)
  }, [])

  const api = useMemo<AnalysisApi>(() => {
    const restart = (settings: EngineSettings, keep: Results) => {
      const { game, gameId: id } = state
      if (!game || !id) return
      const { abort, update } = begin(game, id, settings, keep)
      void analyze(game, id, settings, keep, abort, update)
    }
    return {
      ...state,
      backgrounded,
      engines: services.length,
      open,
      openSaved,
      remove,
      reanalyze: (settings) => {
        cache.current.clear()
        restart(settings, new Array(state.results.length))
      },
      cancel: () => running.current?.abort(),
      resume: () => {
        // Results of another engine build are never mixed with new ones.
        if (state.settings) restart(state.settings, state.outdated ? new Array(state.results.length) : state.results)
      },
    }
  }, [state, backgrounded, services, open, openSaved, remove, begin, analyze])

  return <AnalysisContext value={api}>{children}</AnalysisContext>
}
