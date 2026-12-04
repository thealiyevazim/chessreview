import { request, type Fetch } from './http'
import { ImportError } from './import-error'

/** The fields of the Published-Data API this application uses. */
export interface ChessComGame {
  url: string
  pgn: string
  rules: string
  endTime: number
  timeClass: string
  white: string
  black: string
}

export interface ArchiveEntry {
  url: string
  fetchedAt: number
  games: ChessComGame[]
}

export interface ArchiveCache {
  get(url: string): Promise<ArchiveEntry | undefined>
  put(entry: ArchiveEntry): Promise<void>
}

export interface ChessComOptions {
  cache: ArchiveCache
  fetcher?: Fetch
  now?: () => number
}

export interface SearchOptions {
  /** How many monthly archives, newest first, may be searched. */
  months: number
  signal?: AbortSignal
  onProgress?: (month: string) => void
}

const API = 'https://api.chess.com/pub/player/'
const USERNAME = /^[A-Za-z0-9_-]{2,40}$/
const ARCHIVE_URL = /^https:\/\/api\.chess\.com\/pub\/player\/[^/]+\/games\/(\d{4})\/(\d{2})$/
/** The API caches a running month for about a minute. */
const FRESH_MS = 60_000
/** A month that was fetched this long after it ended will not change any more. */
const SETTLED_MS = 2 * 24 * 60 * 60 * 1000

const monthOf = (url: string) => {
  const match = ARCHIVE_URL.exec(url)
  return match ? `${match[1]}-${match[2]}` : url
}

export function isFresh(entry: ArchiveEntry, now: number): boolean {
  const match = ARCHIVE_URL.exec(entry.url)
  if (!match) return false
  const monthEnd = Date.UTC(Number(match[1]), Number(match[2]), 1)
  return entry.fetchedAt > monthEnd + SETTLED_MS || now - entry.fetchedAt < FRESH_MS
}

const record = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {})
const text = (value: unknown) => (typeof value === 'string' ? value : '')

function toGame(value: unknown): ChessComGame[] {
  const game = record(value)
  const url = text(game['url'])
  if (!url) return []
  return [
    {
      url,
      pgn: text(game['pgn']),
      rules: text(game['rules']),
      endTime: Number(game['end_time']) || 0,
      timeClass: text(game['time_class']),
      white: text(record(game['white'])['username']),
      black: text(record(game['black'])['username']),
    },
  ]
}

export function createChessComService({ cache, fetcher = (url, init) => fetch(url, init), now = Date.now }: ChessComOptions) {
  async function json(url: string, username: string, signal?: AbortSignal): Promise<Record<string, unknown>> {
    const response = await request(fetcher, url, 'Chess.com', {}, signal)
    if (response.status === 404 || response.status === 410) {
      throw new ImportError('user-not-found', `Chess.com has no public data for the player “${username}”. Check the username in Settings.`)
    }
    if (!response.ok) throw new ImportError('bad-response', `Chess.com answered with error ${response.status}. Try again later.`)
    try {
      return record(await response.json())
    } catch {
      throw new ImportError('bad-response', 'Chess.com returned an unreadable answer. Try again later.')
    }
  }

  /** Monthly archive addresses, newest first. */
  async function archives(username: string, signal?: AbortSignal): Promise<string[]> {
    const name = username.trim()
    if (!name) throw new ImportError('no-username', 'Set your Chess.com username in Settings first, or paste the PGN.')
    if (!USERNAME.test(name)) throw new ImportError('user-not-found', `“${name}” is not a valid Chess.com username.`)
    const body = await json(`${API}${name.toLowerCase()}/games/archives`, name, signal)
    const list = body['archives']
    if (!Array.isArray(list)) throw new ImportError('bad-response', 'Chess.com did not return a list of archives.')
    // Only follow addresses that really are monthly archives of the official API.
    return list.filter((url): url is string => typeof url === 'string' && ARCHIVE_URL.test(url)).reverse()
  }

  async function month(url: string, username: string, signal?: AbortSignal): Promise<ChessComGame[]> {
    const cached = await cache.get(url).catch(() => undefined)
    if (cached && isFresh(cached, now())) return cached.games
    const body = await json(url, username, signal)
    const list = body['games']
    if (!Array.isArray(list)) throw new ImportError('bad-response', 'Chess.com did not return a list of games.')
    const games = list.flatMap(toGame)
    await cache.put({ url, fetchedAt: now(), games }).catch(() => undefined)
    return games
  }

  return {
    async findGame(username: string, id: string, kind: 'live' | 'daily' | null, options: SearchOptions): Promise<ChessComGame> {
      const searched = (await archives(username, options.signal)).slice(0, options.months)
      const wanted = new RegExp(`/game/${kind ?? '(?:live|daily)'}/${id}$`)
      // One request at a time, as the API asks.
      for (const url of searched) {
        options.onProgress?.(monthOf(url))
        const found = (await month(url, username, options.signal)).find((game) => wanted.test(game.url))
        if (!found) continue
        if (found.rules !== 'chess') throw new ImportError('unsupported', `This is a ${found.rules} game. Only standard chess is supported.`)
        if (!found.pgn) throw new ImportError('bad-response', 'Chess.com has this game but provides no PGN for it.')
        return found
      }
      const newest = searched[0]
      const oldest = searched.at(-1)
      const range = newest && oldest ? `from ${monthOf(oldest)} to ${monthOf(newest)}` : '(there are none)'
      throw new ImportError(
        'game-not-found',
        `Game ${id} is not in the public archives of “${username.trim()}” ${range}. ` +
          'The public API cannot open a game by its number alone, so the game must belong to this player. ' +
          'It may also be older than the searched months (see Settings) or not published yet. You can paste its PGN instead.',
      )
    },

    /** The player's latest standard games, newest first. */
    async recentGames(username: string, limit: number, options: SearchOptions): Promise<ChessComGame[]> {
      const searched = (await archives(username, options.signal)).slice(0, options.months)
      const games: ChessComGame[] = []
      for (const url of searched) {
        if (games.length >= limit) break
        options.onProgress?.(monthOf(url))
        const list = await month(url, username, options.signal)
        games.push(...list.filter((game) => game.rules === 'chess' && game.pgn).sort((a, b) => b.endTime - a.endTime))
      }
      return games.slice(0, limit)
    },
  }
}
