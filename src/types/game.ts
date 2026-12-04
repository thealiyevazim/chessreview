export type Color = 'w' | 'b'

export interface PlayerInfo {
  name: string
  rating: number | null
}

export interface GameMove {
  /** 1-based half-move number. */
  ply: number
  moveNumber: number
  color: Color
  san: string
  uci: string
  from: string
  to: string
  fenBefore: string
  fenAfter: string
  comment: string | null
}

export interface ParsedGame {
  headers: Record<string, string>
  white: PlayerInfo
  black: PlayerInfo
  result: string
  date: string | null
  startFen: string
  moves: GameMove[]
  pgn: string
}
