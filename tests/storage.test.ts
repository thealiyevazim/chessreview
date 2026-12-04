import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { parseGame } from '../src/chess/pgn-parser'
import { Database } from '../src/database/indexeddb'
import { createGamesRepository, type SavedAnalysis } from '../src/database/repositories/games.repository'
import { createSettingsRepository, DEFAULT_SETTINGS } from '../src/database/repositories/settings.repository'
import { PRESETS } from '../src/engine/engine.types'

let counter = 0
const open = () => {
  const name = `test-${counter++}`
  let time = 0
  const connect = () => new Database(() => indexedDB, name)
  return { connect, games: createGamesRepository(connect(), () => ++time) }
}

const game = parseGame('[White "A"]\n[Black "B"]\n\n1. e4 e5 *')
const other = parseGame('[White "A"]\n[Black "B"]\n\n1. d4 d5 *')

const analysis = (gameId: string): SavedAnalysis => ({
  gameId,
  engineVersion: 'v',
  engineName: 'Stockfish',
  settings: PRESETS.fast,
  results: [{ fen: game.startFen, evaluation: { type: 'cp', value: 20 }, bestMove: 'e2e4', lines: [], depth: 11, nodes: 1, timeMs: 1 }, null, null],
  complete: false,
  updatedAt: 1,
})

describe('storage', () => {
  it('saves and loads a game across connections', async () => {
    const { games, connect } = open()
    const saved = await games.save(game, 'pgn')
    await games.saveAnalysis(analysis(saved.id))
    const reopened = createGamesRepository(connect())
    expect((await reopened.load(saved.id))?.game.moves).toHaveLength(2)
    expect((await reopened.loadAnalysis(saved.id))?.results[0]?.bestMove).toBe('e2e4')
    expect((await reopened.list())[0]).toMatchObject({ analyzed: 1, positions: 3 })
  })

  it('does not store the same game twice', async () => {
    const { games } = open()
    const first = await games.save(game, 'pgn')
    const again = await games.save(parseGame(`${game.pgn}\n`), 'lichess')
    expect(again.id).toBe(first.id)
    expect(again.source).toBe('pgn')
    await games.save(other, 'pgn')
    expect(await games.list()).toHaveLength(2)
  })

  it('lists the most recently opened game first', async () => {
    const { games } = open()
    await games.save(game, 'pgn')
    await games.save(other, 'pgn')
    await games.save(game, 'pgn')
    expect((await games.list())[0]!.game.moves[0]!.san).toBe('e4')
  })

  it('deletes a game together with its analysis', async () => {
    const { games } = open()
    const saved = await games.save(game, 'pgn')
    await games.saveAnalysis(analysis(saved.id))
    await games.remove(saved.id)
    expect(await games.load(saved.id)).toBeUndefined()
    expect(await games.loadAnalysis(saved.id)).toBeUndefined()
  })

  it('keeps user settings', async () => {
    const { connect } = open()
    const settings = createSettingsRepository(connect())
    expect(await settings.load()).toEqual(DEFAULT_SETTINGS)
    await settings.save({ chessComUsername: 'tester', otherNames: '', searchMonths: 3, engine: PRESETS.deep })
    expect(await createSettingsRepository(connect()).load()).toEqual({ chessComUsername: 'tester', otherNames: '', searchMonths: 3, engine: PRESETS.deep })
  })
})
