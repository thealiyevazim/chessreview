import { describe, expect, it } from 'vitest'
import { describeIdea, isBackRankMate } from '../src/chess/tactics'

const motif = (fen: string, line: string, mate: number | null = null) => describeIdea(fen, line.split(' '), mate)?.motif ?? null

describe('tactical motifs', () => {
  it('finds a knight fork that wins material', () => {
    expect(motif('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5c7 e8d7 c7a8 d7c6 e1e2')).toBe('fork')
  })

  it('names nothing when the line wins no material', () => {
    expect(motif('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'e1e2 a8a2 e2e3 a2a3 e3e4')).toBeNull()
  })

  it('finds a hanging piece', () => {
    expect(motif('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', 'd1d5 e8e7 e1e2 e7e6 d5d1')).toBe('hanging piece')
  })

  it('does not call a recapture a tactic', () => {
    expect(describeIdea('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', ['d1d5', 'e8e7', 'e1e2', 'e7e6', 'd5d1'], null, 9)).toBeNull()
  })

  it('does not call castling a discovered attack', () => {
    expect(motif('4k3/3n4/8/8/8/8/8/R3K3 w Q - 0 1', 'e1c1 e8e7 d1d7 e7e6 d7d1')).toBe('material')
  })

  it('finds a pin', () => {
    expect(motif('4k3/8/2n5/8/8/8/5PPP/4KB2 w - - 0 1', 'f1b5 e8d8 b5c6 d8c7 c6a4')).toBe('pin')
  })

  it('finds a skewer', () => {
    expect(motif('8/8/8/q2k4/8/8/6PP/6KR w - - 0 1', 'h1h5')).toBeNull()
    expect(motif('8/8/8/1q1k4/8/8/6PP/5BK1 w - - 0 1', 'f1c4 d5c4 g1f2 c4d4 f2e2')).toBeNull()
    expect(motif('8/8/8/q2k3R/8/8/8/6K1 b - - 0 1', 'd5c4 h5a5 c4b4 a5a1 b4c3')).toBeNull()
    expect(motif('7q/8/5k2/8/8/8/1P6/B5K1 w - - 0 1', 'b2b4 f6e6 a1h8 e6d5 g1f2')).toBe('discovered attack')
    expect(motif('7q/8/8/4k3/8/8/8/2B3K1 w - - 0 1', 'c1b2 e5d5 b2h8 d5e4 g1f2')).toBe('skewer')
  })

  it('recognizes a back-rank mate', () => {
    expect(motif('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'a1a8', 1)).toBe('back-rank mate')
    expect(isBackRankMate('R5k1/5ppp/8/8/8/8/8/6K1 b - - 1 1')).toBe(true)
  })

  it('recognizes a mate threat', () => {
    expect(motif('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'a1e1 g7g6 g1f1 g8g7 f1e2')).toBe('mate threat')
    expect(motif('6k1/5ppp/8/8/8/8/N7/6K1 w - - 0 1', 'g1f1 g7g6 f1e2 g8g7 e2e3')).toBeNull()
  })

  it('finds a promotion', () => {
    expect(motif('8/P6k/8/8/8/8/7K/8 w - - 0 1', 'a7a8q h7g6 h2g3 g6f5 a8f3')).toBe('promotion')
  })

  it('reports a forced mate', () => {
    expect(motif('6k1/8/6K1/8/8/8/8/7R w - - 0 1', 'h1h2 g8f8', 2)).toBe('checkmate')
  })
})
