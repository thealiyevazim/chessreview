import { Chess } from 'chess.js'
import type { GameMove, ParsedGame, PlayerInfo } from '../types/game'

export interface PgnError {
  /** 1-based index of the game inside the file. */
  gameNumber: number
  message: string
}

export interface PgnParseResult {
  games: ParsedGame[]
  errors: PgnError[]
}

const TAG_LINE = /^\[\s*[A-Za-z0-9_]+\s+"/
const RESULT_AT_END = /(?:^|\s)(?:1-0|0-1|1\/2-1\/2|\*)$/
const STANDARD_VARIANTS = new Set(['', 'standard', 'from position'])

/** Splits a PGN file into single games, ignoring anything that sits inside comments. */
export function splitPgn(text: string): string[] {
  const games: string[] = []
  let lines: string[] = []
  let hasMoves = false
  let finished = false
  let inComment = false

  const flush = () => {
    const game = lines.join('\n').trim()
    if (game) games.push(game)
    lines = []
    hasMoves = false
    finished = false
  }

  for (const line of text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
    const trimmed = line.trim()
    if (!inComment) {
      if (trimmed.startsWith('%')) continue
      const isTag = TAG_LINE.test(trimmed)
      if ((isTag && hasMoves) || (trimmed && finished)) flush()
      if (isTag) {
        lines.push(trimmed)
        continue
      }
    }
    // Strip comments to see what the movetext of this line really contains.
    let code = ''
    for (const char of line) {
      if (inComment) {
        if (char === '}') inComment = false
      } else if (char === '{') inComment = true
      else if (char === ';') break
      else code += char
    }
    code = code.trim()
    if (code) {
      hasMoves = true
      finished = !inComment && RESULT_AT_END.test(code)
    }
    lines.push(line)
  }
  flush()
  return games
}

/** Drops machine tags such as clock times (`[%clk 0:03:00]`) from a comment. */
function readableComment(comment: string | undefined): string | null {
  return comment?.replace(/\[%[^\]]*\]/g, '').trim() || null
}

function headerValue(headers: Record<string, string>, key: string): string | null {
  const value = headers[key]?.trim()
  if (!value || /^[?.\-*]+$/.test(value)) return null
  return value
}

function player(headers: Record<string, string>, side: 'White' | 'Black'): PlayerInfo {
  const rating = Number(headerValue(headers, `${side}Elo`))
  return {
    name: headerValue(headers, side) ?? side,
    rating: Number.isInteger(rating) && rating > 0 ? rating : null,
  }
}

/** Parses one game. Throws an Error with a readable message when it is not valid. */
export function parseGame(pgn: string): ParsedGame {
  const variant = /^\[\s*Variant\s+"([^"]*)"/im.exec(pgn)?.[1] ?? ''
  if (!STANDARD_VARIANTS.has(variant.toLowerCase())) {
    throw new Error(`The "${variant}" chess variant is not supported.`)
  }

  const chess = new Chess()
  try {
    chess.loadPgn(pgn)
  } catch (error) {
    throw new Error(describeError(error), { cause: error })
  }

  const history = chess.history({ verbose: true })
  if (history.length === 0) throw new Error('No moves were found.')

  const headers = chess.getHeaders()
  const comments = new Map(chess.getComments().map((entry) => [entry.fen, entry.comment]))
  const moves: GameMove[] = history.map((move, index) => ({
    ply: index + 1,
    moveNumber: Number(move.before.split(' ')[5]),
    color: move.color,
    san: move.san,
    uci: move.lan,
    from: move.from,
    to: move.to,
    fenBefore: move.before,
    fenAfter: move.after,
    comment: readableComment(comments.get(move.after)),
  }))

  return {
    headers,
    white: player(headers, 'White'),
    black: player(headers, 'Black'),
    result: headers['Result'] ?? '*',
    date: headerValue(headers, 'UTCDate') ?? headerValue(headers, 'Date'),
    startFen: moves[0]?.fenBefore ?? chess.fen(),
    moves,
    pgn,
  }
}

function describeError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  const illegal = /Invalid move in PGN: (.+)/.exec(message)
  if (illegal) return `Illegal or unreadable move: ${illegal[1]}`
  return `The PGN could not be read: ${message}`
}

/** Phone keyboards and word processors turn the hyphens of castling and results into dashes. */
const DASHES = /\b([O01]|1\/2)[\u2012-\u2015\u2212](?=[O01])/g

export function parsePgn(text: string): PgnParseResult {
  const result: PgnParseResult = { games: [], errors: [] }
  splitPgn(text.replace(DASHES, '$1-')).forEach((pgn, index) => {
    try {
      result.games.push(parseGame(pgn))
    } catch (error) {
      result.errors.push({ gameNumber: index + 1, message: (error as Error).message })
    }
  })
  return result
}
