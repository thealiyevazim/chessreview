import { describe, expect, it } from 'vitest'
import { analyzeGame, type AnalysisCache } from '../src/engine/analysis.controller'
import { PRESETS, type EngineTransport, type PositionAnalysis } from '../src/engine/engine.types'
import { engineCount } from '../src/engine/pool'
import { StockfishService } from '../src/engine/stockfish.service'

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1'
const MATED = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'

class FakeEngine implements EngineTransport {
  sent: string[] = []
  terminated = false
  /** When false, `go` is only answered after `stop`. */
  autoAnswer = true
  private line: (line: string) => void = () => undefined
  error: (message: string) => void = () => undefined

  send(command: string): void {
    this.sent.push(command)
    if (command === 'uci') this.reply('id name Fake 1', 'uciok')
    if (command === 'isready') this.reply('readyok')
    if (command.startsWith('go') && this.autoAnswer) this.answer()
    if (command === 'stop') this.answer()
  }
  answer() {
    this.reply('info depth 3 multipv 1 score cp 40 nodes 100 time 2 pv e2e4', 'bestmove e2e4')
  }
  reply(...lines: string[]) {
    queueMicrotask(() => lines.forEach((line) => this.line(line)))
  }
  onLine(listener: (line: string) => void) {
    this.line = listener
  }
  onError(listener: (message: string) => void) {
    this.error = listener
  }
  terminate() {
    this.terminated = true
  }
}

const setup = () => {
  const engines: FakeEngine[] = []
  const configure: ((engine: FakeEngine) => void)[] = []
  const service = new StockfishService(() => {
    const engine = new FakeEngine()
    configure.shift()?.(engine)
    engines.push(engine)
    return engine
  })
  return { service, engines, configure }
}

const settings = PRESETS.fast
const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('StockfishService', () => {
  it('waits for readiness before searching', async () => {
    const { service, engines } = setup()
    const result = await service.analyze(START, settings)
    const sent = engines[0]!.sent
    expect(sent.slice(0, 2)).toEqual(['uci', 'isready'])
    expect(sent.at(-1)).toBe('go depth 11')
    expect(sent.lastIndexOf('isready')).toBeLessThan(sent.indexOf(`position fen ${START}`))
    expect(service.name).toBe('Fake 1')
    expect(result.bestMove).toBe('e2e4')
    expect(result.lines[0]!.score).toEqual({ type: 'cp', value: 40 })
  })

  it('runs concurrent requests one after another', async () => {
    const { service, engines } = setup()
    await Promise.all([service.analyze(START, settings), service.analyze(AFTER_E4, settings)])
    const searches = engines[0]!.sent.filter((command) => /^(position|go)/.test(command))
    expect(searches.map((command) => command.split(' ')[0])).toEqual(['position', 'go', 'position', 'go'])
  })

  it('cancels a running search with stop and stays usable', async () => {
    const { service, engines, configure } = setup()
    configure.push((engine) => (engine.autoAnswer = false))
    const abort = new AbortController()
    const running = service.analyze(START, settings, { signal: abort.signal })
    await tick()
    abort.abort()
    await expect(running).rejects.toMatchObject({ name: 'AbortError' })
    expect(engines[0]!.sent).toContain('stop')
    engines[0]!.autoAnswer = true
    await expect(service.analyze(START, settings)).resolves.toMatchObject({ bestMove: 'e2e4' })
  })

  it('reports a crashed engine and starts a new one', async () => {
    const { service, engines, configure } = setup()
    configure.push((engine) => (engine.autoAnswer = false))
    const running = service.analyze(START, settings)
    await tick()
    engines[0]!.error('boom')
    await expect(running).rejects.toThrow('boom')
    expect(engines[0]!.terminated).toBe(true)
    await expect(service.analyze(START, settings)).resolves.toBeDefined()
    expect(engines).toHaveLength(2)
  })
})

describe('analyzeGame', () => {
  it('evaluates every position, from White’s point of view', async () => {
    const { service, engines } = setup()
    const results: PositionAnalysis[] = []
    await analyzeGame({
      positions: [START, AFTER_E4, MATED],
      settings,
      engines: [service],
      cache: new Map(),
      onResult: (index, analysis) => (results[index] = analysis),
    })
    expect(results.map((result) => result.evaluation)).toEqual([
      { type: 'cp', value: 40 },
      { type: 'cp', value: -40 },
      { type: 'terminal', state: { winner: 'b', reason: 'checkmate' } },
    ])
    expect(engines[0]!.sent.filter((command) => command.startsWith('go'))).toHaveLength(2)
  })

  it('reuses cached positions and skips finished ones', async () => {
    const { service, engines } = setup()
    const cache: AnalysisCache = new Map()
    const seen: number[] = []
    const run = (existing?: PositionAnalysis[]) =>
      analyzeGame({ positions: [START, START], settings, engines: [service], cache, existing, onResult: (i) => seen.push(i) })
    await run()
    expect(engines[0]!.sent.filter((command) => command.startsWith('go'))).toHaveLength(1)
    seen.length = 0
    await run([cache.values().next().value!])
    expect(seen).toEqual([1])
  })

  it('shares the positions between engines', async () => {
    const first = setup()
    const second = setup()
    const seen: number[] = []
    await analyzeGame({
      positions: [START, AFTER_E4, START.replace(' w ', ' b '), AFTER_E4.replace(' b ', ' w ').replace('4P3', '3P4')],
      settings,
      engines: [first.service, second.service],
      cache: new Map(),
      onResult: (index) => seen.push(index),
    })
    expect(seen.sort()).toEqual([0, 1, 2, 3])
    for (const { engines } of [first, second]) expect(engines[0]!.sent.filter((c) => c.startsWith('go'))).toHaveLength(2)
  })

  it('starts the engines one at a time', async () => {
    let starting = 0
    let most = 0
    const engine = () => ({
      name: 'fake',
      init: async () => {
        most = Math.max(most, ++starting)
        await new Promise((resolve) => setTimeout(resolve, 1))
        starting--
      },
      newGame: async () => undefined,
      analyze: async () => ({ bestMove: 'e2e4', lines: [{ multiPv: 1, depth: 1, score: { type: 'cp' as const, value: 0 }, pv: ['e2e4'] }], nodes: 1, timeMs: 1 }),
    })
    await analyzeGame({ positions: [START, AFTER_E4, START], settings: PRESETS.fast, engines: [engine(), engine(), engine()], cache: new Map(), onResult: () => undefined })
    expect(most).toBe(1)
  })

  it('goes on without an engine that cannot start', async () => {
    const broken = new StockfishService(() => {
      throw new Error('out of memory')
    })
    const seen: number[] = []
    await analyzeGame({ positions: [START, AFTER_E4], settings, engines: [broken, setup().service], cache: new Map(), onResult: (i) => seen.push(i) })
    expect(seen).toEqual([0, 1])
    await expect(analyzeGame({ positions: [START], settings, engines: [broken], cache: new Map(), onResult: () => undefined })).rejects.toThrow('out of memory')
  })

  it('sizes the pool to the device', () => {
    expect(engineCount({ cores: 8, touch: false })).toBe(6)
    expect(engineCount({ cores: 8, touch: true })).toBe(2)
    expect(engineCount({ cores: 2, touch: false })).toBe(1)
  })

  it('stops when cancelled', async () => {
    const { service } = setup()
    const abort = new AbortController()
    const seen: number[] = []
    await expect(
      analyzeGame({
        positions: [START, AFTER_E4],
        settings,
        engines: [service],
        cache: new Map(),
        signal: abort.signal,
        onResult: (index) => {
          seen.push(index)
          abort.abort()
        },
      }),
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(seen).toEqual([0])
  })
})
