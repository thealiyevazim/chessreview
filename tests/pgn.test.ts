import { describe, expect, it } from 'vitest'
import { parseGame, parsePgn, splitPgn } from '../src/chess/pgn-parser'
import { gamePositions, terminalState } from '../src/chess/position'

const SCHOLAR = `[Event "Test"]
[White "Alice"]
[Black "Bob"]
[WhiteElo "1500"]
[BlackElo "?"]
[Date "2026.01.02"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6?? 4. Qxf7# 1-0`

const only = (pgn: string) => parseGame(pgn)
const sans = (pgn: string) => only(pgn).moves.map((move) => move.san)

describe('PGN parsing', () => {
  it('reads castling and results whose hyphens became dashes', () => {
    const { games, errors } = parsePgn('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O\u2013O Nf6 1\u20130')
    expect(errors).toEqual([])
    expect(games[0]?.moves[6]?.san).toBe('O-O')
  })

  it('reads headers, players and moves', () => {
    const game = only(SCHOLAR)
    expect(game.white).toEqual({ name: 'Alice', rating: 1500 })
    expect(game.black).toEqual({ name: 'Bob', rating: null })
    expect(game.date).toBe('2026.01.02')
    expect(game.result).toBe('1-0')
    expect(game.moves).toHaveLength(7)
    expect(game.moves[6]).toMatchObject({ san: 'Qxf7#', uci: 'h5f7', color: 'w', moveNumber: 4 })
    expect(gamePositions(game)).toHaveLength(8)
  })

  it('detects checkmate in the final position', () => {
    expect(terminalState(only(SCHOLAR).moves[6]!.fenAfter)).toEqual({ winner: 'w', reason: 'checkmate' })
  })

  it('detects stalemate', () => {
    const game = only('[SetUp "1"]\n[FEN "7k/8/6K1/8/8/8/8/5Q2 w - - 0 1"]\n\n1. Qf7 1/2-1/2')
    expect(game.result).toBe('1/2-1/2')
    expect(terminalState(game.moves[0]!.fenAfter)).toEqual({ winner: null, reason: 'stalemate' })
  })

  it('accepts movetext without headers', () => {
    const game = only('1. d4 d5 2. c4')
    expect(game.white.name).toBe('White')
    expect(game.date).toBeNull()
    expect(game.result).toBe('*')
  })

  it('handles castling on both sides', () => {
    const moves = sans('1. d4 d5 2. Nc3 Nf6 3. Bf4 e6 4. Qd2 Be7 5. O-O-O O-O')
    expect(moves.slice(-2)).toEqual(['O-O-O', 'O-O'])
  })

  it('handles en passant', () => {
    const game = only('1. e4 a6 2. e5 d5 3. exd6')
    expect(game.moves[4]).toMatchObject({ san: 'exd6', uci: 'e5d6' })
    expect(game.moves[4]!.fenAfter.startsWith('rnbqkbnr/1pp1pppp/p2P4/8/')).toBe(true)
  })

  it('handles promotion and underpromotion', () => {
    const fen = '[SetUp "1"]\n[FEN "8/P6k/8/8/8/8/7K/8 w - - 0 1"]\n\n'
    expect(only(`${fen}1. a8=Q`).moves[0]!.uci).toBe('a7a8q')
    expect(only(`${fen}1. a8=N`).moves[0]!.uci).toBe('a7a8n')
  })

  it('keeps comments and ignores side variations', () => {
    const game = only('1. e4 {[%clk 0:03:00] best by test} e5 (1... c5 2. Nf3) 2. Nf3 $1 Nc6 *')
    expect(game.moves.map((move) => move.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6'])
    expect(game.moves[0]!.comment).toContain('best by test')
  })

  it('splits several games, with and without headers', () => {
    const file = `${SCHOLAR}\n\n[Event "Second"]\n\n1. f3 e5 2. g4 Qh4# 0-1\n`
    expect(parsePgn(file).games.map((game) => game.moves.length)).toEqual([7, 4])
    expect(splitPgn('1. e4 e5 1-0\n\n1. d4 d5 0-1')).toHaveLength(2)
  })

  it('does not split on brackets inside a comment', () => {
    expect(splitPgn('1. e4 {a note\n[Event "not a game"]\n} e5 *')).toHaveLength(1)
  })

  it('reports illegal moves and keeps the valid games', () => {
    const result = parsePgn(`1. e4 e5 2. Ke3 *\n\n${SCHOLAR}`)
    expect(result.games).toHaveLength(1)
    expect(result.errors).toHaveLength(1)
    expect(result.errors[0]!.gameNumber).toBe(1)
    expect(result.errors[0]!.message).toContain('Ke3')
  })

  it('rejects text that is not a game', () => {
    expect(parsePgn('hello world').games).toHaveLength(0)
    expect(parsePgn('hello world').errors).toHaveLength(1)
    expect(parsePgn('')).toEqual({ games: [], errors: [] })
  })

  it('rejects other chess variants', () => {
    expect(() => only('[Variant "Crazyhouse"]\n\n1. e4 e5')).toThrow('not supported')
  })
})
