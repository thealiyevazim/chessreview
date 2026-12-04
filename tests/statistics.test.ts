import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { parseGame } from '../src/chess/pgn-parser'
import { gamePositions } from '../src/chess/position'
import { exportData, importData } from '../src/database/backup'
import { Database } from '../src/database/indexeddb'
import { createGamesRepository } from '../src/database/repositories/games.repository'
import { PRESETS, type PositionAnalysis } from '../src/engine/engine.types'
import { buildRecord, gamePhase, hasAdvancedPasser, repeatsAPiece, type GameRecord, type PlayerMove } from '../src/features/statistics/game-record'
import { findInsights } from '../src/features/statistics/insights'
import { computeStatistics } from '../src/features/statistics/statistics'

const game = parseGame('[White "Me"]\n[Black "Other"]\n[Result "1-0"]\n[Date "2026.01.01"]\n\n1. e4 e5 2. Nf3 Nc6 1-0')

/** A flat analysis in which White’s second move throws away three pawns. */
const results: PositionAnalysis[] = gamePositions(game).map((fen, index) => {
  const value = index >= 3 ? -300 : 0
  return { fen, evaluation: { type: 'cp', value }, bestMove: 'a2a3', lines: [{ depth: 10, score: { type: 'cp', value }, pv: [] }], depth: 10, nodes: 1, timeMs: 1 }
})

describe('game records', () => {
  it('reads a game from the player’s side', () => {
    const record = buildRecord({ id: '1', game, addedAt: 0, results }, ['me'], {})!
    expect(record).toMatchObject({ color: 'w', outcome: 'win', title: 'vs Other' })
    expect(record.analysis!.moves.map((m) => [m.category, m.cpLoss])).toEqual([['excellent', 0], ['blunder', 300]])
    expect(buildRecord({ id: '1', game, addedAt: 0, results }, ['other'], {})).toMatchObject({ color: 'b', outcome: 'loss' })
    expect(buildRecord({ id: '1', game, addedAt: 0, results }, ['nobody'], {})).toBeNull()
  })

  it('counts an unfinished analysis only as a game', () => {
    const record = buildRecord({ id: '1', game, addedAt: 0, results: [results[0]!, null, null, null, null] }, ['Me'], {})!
    expect(record.analysis).toBeNull()
    expect(computeStatistics([record])).toMatchObject({ analyzed: 0, accuracy: null, perGame: null, total: { games: 1, wins: 1 } })
  })

  it('tells the phases apart', () => {
    expect(gamePhase(game.startFen, 1)).toBe('opening')
    expect(gamePhase(game.startFen, 20)).toBe('middlegame')
    expect(gamePhase('4k3/8/8/8/8/8/4P3/R3K3 w - - 0 30', 30)).toBe('endgame')
  })

  it('sees advanced passed pawns', () => {
    expect(hasAdvancedPasser('4k3/8/8/8/8/p7/8/4K3 w - - 0 1', 'b')).toBe(true)
    expect(hasAdvancedPasser('4k3/8/8/8/8/p7/1P6/4K3 w - - 0 1', 'b')).toBe(false)
  })

  it('notices one piece moving again and again', () => {
    expect(repeatsAPiece(parseGame('1. Nf3 a6 2. Ne5 a5 3. Nc4 *'), 'w')).toBe(true)
    expect(repeatsAPiece(parseGame('1. Nf3 a6 2. Nc3 a5 3. Ne5 *'), 'w')).toBe(false)
  })
})

const move = (extra: Partial<PlayerMove> = {}): PlayerMove => ({ phase: 'middlegame', category: 'good', accuracy: 90, cpLoss: 10, facingPasser: false, ...extra })
const record = (id: number, extra: Partial<NonNullable<GameRecord['analysis']>> = {}): GameRecord => ({
  id: String(id), title: `vs ${id}`, date: null, order: String(id).padStart(3, '0'), color: id % 2 ? 'w' : 'b', outcome: 'loss',
  analysis: { accuracy: 80, moves: Array.from({ length: 10 }, () => move()), opening: 'Italian Game', missed: [], allowed: [], repeatedPiece: false, ...extra },
})

describe('recurring patterns', () => {
  const endgameTrouble = {
    moves: [...Array.from({ length: 10 }, () => move()), ...Array.from({ length: 6 }, (_, i) => move({ phase: 'endgame', category: i < 2 ? 'blunder' : 'good' }))],
    allowed: ['fork' as const],
  }

  it('says nothing with too few games', () => {
    expect(findInsights([1, 2, 3, 4].map((id) => record(id, endgameTrouble)))).toEqual([])
  })

  it('says nothing when nothing stands out', () => {
    expect(findInsights([1, 2, 3, 4, 5].map((id) => record(id)))).toEqual([])
  })

  it('derives findings and their numbers from the games', () => {
    const insights = findInsights([1, 2, 3, 4, 5].map((id) => record(id, endgameTrouble)))
    expect(insights.map((i) => i.id)).toEqual(['phase-endgame', 'allowed-fork'])
    expect(insights[0]!.finding).toContain('33% of your moves')
    expect(insights[1]!.finding).toContain('5 of 5')
  })

  it('sums results and openings', () => {
    const stats = computeStatistics([record(1), record(2)])
    expect(stats.openings).toEqual([{ name: 'Italian Game', games: 2, wins: 0, losses: 2, draws: 0, accuracy: 80 }])
    expect(stats.acpl).toBe(10)
  })
})

describe('export and import', () => {
  it('restores games and analyses, without duplicates', async () => {
    const source = new Database(() => indexedDB, 'backup-a')
    const repository = createGamesRepository(source)
    const saved = await repository.save(game, 'lichess')
    await repository.saveAnalysis({ gameId: saved.id, engineVersion: 'v', engineName: 'S', settings: PRESETS.fast, results, complete: true, updatedAt: 1 })
    const file = await exportData(source)

    const target = new Database(() => indexedDB, 'backup-b')
    expect(await importData(target, file)).toEqual({ added: 1, updated: 0, rejected: 0 })
    expect(await importData(target, file)).toEqual({ added: 0, updated: 0, rejected: 0 })
    const restored = createGamesRepository(target)
    expect((await restored.list())[0]).toMatchObject({ id: saved.id, source: 'lichess', analyzed: 5 })
  })

  it('rejects foreign files and analyses that do not fit the game', async () => {
    const target = new Database(() => indexedDB, 'backup-c')
    await expect(importData(target, 'nonsense')).rejects.toThrow('not a ChessReview export')
    await expect(importData(target, '{"games":[]}')).rejects.toThrow()
    const file = JSON.stringify({
      format: 'chessreview-export', version: 1,
      games: [{ id: 'x', game: { pgn: game.pgn } }, { game: { pgn: 'junk' } }],
      analyses: [{ gameId: 'x', settings: PRESETS.fast, results: [{ fen: 'wrong' }, null, null, null, null] }],
    })
    expect(await importData(target, file)).toEqual({ added: 1, updated: 0, rejected: 2 })
  })
})
