import { ImportError } from './import-error'

export type GameReference =
  | { site: 'chesscom'; id: string; kind: 'live' | 'daily' | null }
  | { site: 'lichess'; id: string }

const CHESSCOM_PATH = /^\/(?:[a-z]{2}(?:-[A-Za-z]{2})?\/)?(?:analysis\/)?(?:game\/(?:(live|daily)\/)?|(live|daily)\/game\/)(\d{1,20})(?:\/|$)/
/** An 8-character game id, optionally followed by a player's 4-character suffix. */
const LICHESS_PATH = /^\/([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?(?:\/(?:white|black))?\/?$/
const LICHESS_PAGES = new Set(['analysis', 'training', 'practice', 'streamer', 'timeline', 'insights', 'settings', 'password', 'patron'])

const EXAMPLES = 'Use a link like https://www.chess.com/game/live/123456789 or https://lichess.org/abcdefgh.'

export function parseGameUrl(input: string): GameReference {
  const text = input.trim()
  let url: URL
  try {
    url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    throw new ImportError('invalid-url', `This is not a link. ${EXAMPLES}`)
  }
  const host = url.hostname.replace(/^www\./, '')

  if (host === 'chess.com') {
    const match = CHESSCOM_PATH.exec(url.pathname)
    const id = match?.[3]
    if (!id) throw new ImportError('invalid-url', `This Chess.com link does not point to a game. ${EXAMPLES}`)
    return { site: 'chesscom', id, kind: (match[1] ?? match[2] ?? null) as 'live' | 'daily' | null }
  }
  if (host === 'lichess.org') {
    const id = LICHESS_PATH.exec(url.pathname)?.[1]
    if (!id || LICHESS_PAGES.has(id.toLowerCase())) {
      throw new ImportError('invalid-url', `This Lichess link does not point to a game. ${EXAMPLES}`)
    }
    return { site: 'lichess', id }
  }
  throw new ImportError('invalid-url', `Only Chess.com and Lichess links are supported. ${EXAMPLES}`)
}
