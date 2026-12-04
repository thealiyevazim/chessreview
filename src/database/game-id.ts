import type { ParsedGame } from '../types/game'

function fnv1a(text: string, seed: number): string {
  let hash = seed
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

/** The same game gets the same id however it was imported, so it is stored only once. */
export function gameId(game: ParsedGame): string {
  const identity = [game.white.name, game.black.name, game.date, game.headers['UTCTime'], game.startFen, ...game.moves.map((move) => move.uci)].join('|')
  return fnv1a(identity, 0x811c9dc5) + fnv1a(identity, 0x01234567)
}
