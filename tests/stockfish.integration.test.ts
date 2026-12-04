// Runs the real Stockfish WASM build from node_modules in a child process.
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { createInterface } from 'node:readline'
import { afterAll, describe, expect, it } from 'vitest'
import { gameAccuracy } from '../src/chess/accuracy'
import { reviewGame } from '../src/chess/move-classifier'
import { parseGame } from '../src/chess/pgn-parser'
import { gamePositions } from '../src/chess/position'
import { analyzeGame } from '../src/engine/analysis.controller'
import { PRESETS, type EngineTransport, type PositionAnalysis } from '../src/engine/engine.types'
import { StockfishService } from '../src/engine/stockfish.service'

const enginePath = createRequire(import.meta.url).resolve('stockfish/bin/stockfish-19-lite-single.js')

function processTransport(): EngineTransport {
  const child = spawn(process.execPath, [enginePath], { stdio: 'pipe' })
  return {
    send: (command) => child.stdin.write(`${command}\n`),
    onLine: (listener) => createInterface({ input: child.stdout }).on('line', listener),
    onError: (listener) => child.on('error', (error) => listener(error.message)),
    terminate: () => child.kill(),
  }
}

describe('real Stockfish engine', () => {
  const service = new StockfishService(processTransport)
  afterAll(() => service.dispose())

  it('analyzes a complete game', { timeout: 60_000 }, async () => {
    const game = parseGame('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0')
    const results: PositionAnalysis[] = []
    await analyzeGame({
      positions: gamePositions(game),
      settings: PRESETS.fast,
      engines: [service],
      cache: new Map(),
      onResult: (index, analysis) => (results[index] = analysis),
    })
    expect(service.name).toContain('Stockfish')
    expect(results).toHaveLength(8)
    // After 3...Nf6 White mates in one with Qxf7.
    expect(results[6]!.evaluation).toEqual({ type: 'mate', value: 1 })
    expect(results[6]!.bestMove).toBe('h5f7')
    expect(results[7]!.evaluation.type).toBe('terminal')
    const reviews = reviewGame(game, results)
    expect(reviews[5]!.category).toBe('blunder')
    expect(reviews[6]!.category).toBe('best')
    expect(gameAccuracy(game.moves, reviews, 'w')!).toBeGreaterThan(gameAccuracy(game.moves, reviews, 'b')!)
  })

  it('can be cancelled mid-search', { timeout: 30_000 }, async () => {
    const abort = new AbortController()
    const running = service.analyze(
      'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      { ...PRESETS.fast, depth: 60 },
      { signal: abort.signal, onDepth: (depth) => depth >= 5 && abort.abort() },
    )
    await expect(running).rejects.toMatchObject({ name: 'AbortError' })
  })
})
