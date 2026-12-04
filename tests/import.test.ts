import { describe, expect, it } from 'vitest'
import { parseGame } from '../src/chess/pgn-parser'
import { createChessComService, isFresh, type ArchiveCache, type ArchiveEntry } from '../src/services/chesscom.service'
import { parseGameUrl } from '../src/services/game-url'
import type { Fetch } from '../src/services/http'
import { fetchLichessPgn } from '../src/services/lichess.service'

const API = 'https://api.chess.com/pub/player/tester/games'
const archiveGame = (id: string, extra: object = {}) => ({
  url: `https://www.chess.com/game/live/${id}`,
  pgn: '[White "tester"]\n\n1. e4 {[%clk 0:03:00]} e5 *',
  rules: 'chess',
  end_time: Number(id),
  white: { username: 'tester' },
  black: { username: 'other' },
  ...extra,
})

function fakeApi(routes: Record<string, unknown>) {
  const calls: string[] = []
  const fetcher: Fetch = async (url) => {
    calls.push(url)
    const body = routes[url]
    return body === undefined ? new Response('{}', { status: 404 }) : new Response(JSON.stringify(body))
  }
  return { fetcher, calls }
}

const memory = (): ArchiveCache => {
  const entries = new Map<string, ArchiveEntry>()
  return { get: async (url) => entries.get(url), put: async (entry) => void entries.set(entry.url, entry) }
}

const ROUTES = {
  [`${API}/archives`]: { archives: [`${API}/2026/09`, `${API}/2026/10`, `${API}/2026/11`, 'https://evil.example/games/2026/12'] },
  [`${API}/2026/11`]: { games: [archiveGame('300'), archiveGame('301', { rules: 'chess960' })] },
  [`${API}/2026/10`]: { games: [archiveGame('200')] },
  [`${API}/2026/09`]: { games: [archiveGame('100')] },
}

const service = (routes: Record<string, unknown> = ROUTES) => {
  const api = fakeApi(routes)
  return { ...api, chessCom: createChessComService({ cache: memory(), fetcher: api.fetcher, now: () => Date.UTC(2026, 11, 4) }) }
}

describe('game links', () => {
  it.each([
    ['https://www.chess.com/game/188681729964', { site: 'chesscom', id: '188681729964', kind: null }],
    ['https://www.chess.com/live/game/188681729964', { site: 'chesscom', id: '188681729964', kind: 'live' }],
    ['chess.com/game/live/188681729964?move=3', { site: 'chesscom', id: '188681729964', kind: 'live' }],
    ['https://www.chess.com/ru/game/daily/42', { site: 'chesscom', id: '42', kind: 'daily' }],
    ['https://lichess.org/q7ZvsdUF', { site: 'lichess', id: 'q7ZvsdUF' }],
    ['https://lichess.org/q7ZvsdUF/black#12', { site: 'lichess', id: 'q7ZvsdUF' }],
    ['lichess.org/q7ZvsdUFabcd', { site: 'lichess', id: 'q7ZvsdUF' }],
  ])('reads %s', (url, expected) => {
    expect(parseGameUrl(url)).toEqual(expected)
  })

  it.each(['', 'not a link', 'https://www.chess.com/member/tester', 'https://www.chess.com/game/abc', 'https://evil.com/game/1', 'https://chess.com.evil.com/game/1', 'https://lichess.org/analysis', 'https://lichess.org/study/abcdefgh'])(
    'rejects “%s”',
    (url) => {
      expect(() => parseGameUrl(url)).toThrow(expect.objectContaining({ code: 'invalid-url' }))
    },
  )
})

describe('Chess.com import', () => {
  const options = { months: 6 }

  it('searches newest months first and stops at the match', async () => {
    const { chessCom, calls } = service()
    const game = await chessCom.findGame('Tester', '200', null, options)
    expect(parseGame(game.pgn).moves).toHaveLength(2)
    expect(parseGame(game.pgn).moves[0]!.comment).toBeNull()
    expect(calls).toEqual([`${API}/archives`, `${API}/2026/11`, `${API}/2026/10`])
  })

  it('does not search beyond the configured range', async () => {
    const { chessCom, calls } = service()
    await expect(chessCom.findGame('tester', '100', null, { months: 2 })).rejects.toMatchObject({
      code: 'game-not-found',
      message: expect.stringContaining('from 2026-10 to 2026-11'),
    })
    expect(calls).toHaveLength(3)
  })

  it('caches finished months', async () => {
    const { chessCom, calls } = service()
    await chessCom.findGame('tester', '100', null, options)
    await chessCom.findGame('tester', '100', null, options)
    expect(calls.filter((url) => url.endsWith('2026/09'))).toHaveLength(1)
  })

  it('refreshes a running month after a minute', () => {
    const now = Date.UTC(2026, 11, 4)
    expect(isFresh({ url: `${API}/2026/12`, fetchedAt: now - 120_000, games: [] }, now)).toBe(false)
    expect(isFresh({ url: `${API}/2026/12`, fetchedAt: now - 10_000, games: [] }, now)).toBe(true)
    expect(isFresh({ url: `${API}/2026/10`, fetchedAt: Date.UTC(2026, 10, 20), games: [] }, now)).toBe(true)
  })

  it('lists recent standard games', async () => {
    const games = await service().chessCom.recentGames('tester', 2, options)
    expect(games.map((game) => game.endTime)).toEqual([300, 200])
  })

  it('explains what went wrong', async () => {
    const { chessCom } = service()
    await expect(chessCom.findGame('', '1', null, options)).rejects.toMatchObject({ code: 'no-username' })
    await expect(chessCom.findGame('nobody', '1', null, options)).rejects.toMatchObject({ code: 'user-not-found' })
    await expect(chessCom.findGame('a/../b', '1', null, options)).rejects.toMatchObject({ code: 'user-not-found' })
    await expect(chessCom.findGame('tester', '301', null, options)).rejects.toMatchObject({ code: 'unsupported' })
  })

  it('reports network and CORS failures without claiming success', async () => {
    const chessCom = createChessComService({ cache: memory(), fetcher: () => Promise.reject(new TypeError('Failed to fetch')) })
    await expect(chessCom.findGame('tester', '1', null, options)).rejects.toMatchObject({ code: 'network', message: expect.stringContaining('blocked') })
  })

  it('reports rate limiting', async () => {
    const chessCom = createChessComService({ cache: memory(), fetcher: async () => new Response('', { status: 429 }) })
    await expect(chessCom.findGame('tester', '1', null, options)).rejects.toMatchObject({ code: 'rate-limit' })
  })

  it('can be cancelled', async () => {
    const abort = new AbortController()
    abort.abort()
    const chessCom = createChessComService({ cache: memory(), fetcher: () => Promise.reject(new Error('aborted')) })
    await expect(chessCom.findGame('tester', '1', null, { ...options, signal: abort.signal })).rejects.toMatchObject({ name: 'AbortError' })
  })
})

describe('Lichess import', () => {
  it('requests the documented export and returns the PGN', async () => {
    let asked = ''
    const pgn = await fetchLichessPgn('q7ZvsdUF', async (url) => {
      asked = url
      return new Response('[Event "x"]\n\n1. e4 *')
    })
    expect(asked).toBe('https://lichess.org/game/export/q7ZvsdUF')
    expect(pgn).toContain('1. e4')
  })

  it.each([
    [404, 'game-not-found'],
    [429, 'rate-limit'],
    [500, 'bad-response'],
  ])('maps status %i to %s', async (status, code) => {
    await expect(fetchLichessPgn('x', async () => new Response('', { status }))).rejects.toMatchObject({ code })
  })

  it('rejects an answer that is not PGN', async () => {
    await expect(fetchLichessPgn('x', async () => new Response('<html>'))).rejects.toMatchObject({ code: 'bad-response' })
  })
})
