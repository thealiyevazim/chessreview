import { request, type Fetch } from './http'
import { ImportError } from './import-error'

/** Documented export endpoint: https://lichess.org/api#tag/games/GET/game/export/{gameId} */
export async function fetchLichessPgn(id: string, fetcher: Fetch = (url, init) => fetch(url, init), signal?: AbortSignal): Promise<string> {
  const response = await request(fetcher, `https://lichess.org/game/export/${encodeURIComponent(id)}`, 'Lichess', { headers: { Accept: 'application/x-chess-pgn' } }, signal)
  if (response.status === 404) {
    throw new ImportError('game-not-found', 'Lichess has no public game with this id. Check the link, or paste the PGN.')
  }
  if (!response.ok) throw new ImportError('bad-response', `Lichess answered with error ${response.status}. Try again later.`)
  const pgn = await response.text()
  if (!pgn.trimStart().startsWith('[')) throw new ImportError('bad-response', 'Lichess did not return a PGN for this link.')
  return pgn
}
