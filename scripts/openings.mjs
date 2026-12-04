// Turns the opening lines into a table of positions, so that recognition needs no replaying at run time.
import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'

/** The part of a FEN that identifies a position for opening theory. */
export const epd = (fen) => fen.split(' ').slice(0, 4).join(' ')

export function buildBook(directory) {
  /** position -> 0, or [eco, name] when an opening line ends there */
  const positions = {}
  for (const letter of 'abcde') {
    const rows = readFileSync(`${directory}/${letter}.tsv`, 'utf8').trim().split('\n').slice(1)
    for (const row of rows) {
      const [eco, name, pgn] = row.trim().split('\t')
      const chess = new Chess()
      const moves = pgn.split(/\s+/).filter((token) => !/^\d+\.+$/.test(token))
      moves.forEach((san, index) => {
        chess.move(san)
        const key = epd(chess.fen())
        if (index === moves.length - 1) positions[key] = [eco, name]
        else positions[key] ??= 0
      })
    }
  }
  return positions
}
