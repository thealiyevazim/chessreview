import { describe, expect, it } from 'vitest'
import { formatEvaluation, toWhitePerspective } from '../src/chess/evaluation'
import { replayVariation } from '../src/chess/variations'
import { parseBestMove, parseInfo } from '../src/engine/uci'

describe('UCI parsing', () => {
  it('parses a centipawn score', () => {
    const info = parseInfo('info depth 12 seldepth 18 multipv 2 score cp -34 nodes 5000 nps 1 time 40 pv e7e5 g1f3')
    expect(info).toEqual({ depth: 12, multiPv: 2, score: { type: 'cp', value: -34 }, pv: ['e7e5', 'g1f3'], nodes: 5000, timeMs: 40 })
  })

  it('parses a mate score', () => {
    expect(parseInfo('info depth 5 score mate -3 pv a1a2')?.score).toEqual({ type: 'mate', value: -3 })
  })

  it('skips bounds and lines without a variation', () => {
    expect(parseInfo('info depth 9 score cp 20 lowerbound nodes 1 pv e2e4')).toBeNull()
    expect(parseInfo('info depth 9 currmove e2e4 currmovenumber 1')).toBeNull()
    expect(parseInfo('info string NNUE enabled')).toBeNull()
  })

  it('parses best moves', () => {
    expect(parseBestMove('bestmove e2e4 ponder e7e5')).toEqual({ move: 'e2e4' })
    expect(parseBestMove('bestmove (none)')).toEqual({ move: null })
    expect(parseBestMove('info depth 1')).toBeNull()
  })
})

describe('evaluation perspective', () => {
  it('flips scores when Black is to move', () => {
    expect(toWhitePerspective({ type: 'cp', value: 120 }, 'b')).toEqual({ type: 'cp', value: -120 })
    expect(toWhitePerspective({ type: 'mate', value: 2 }, 'b')).toEqual({ type: 'mate', value: -2 })
    expect(toWhitePerspective({ type: 'cp', value: 120 }, 'w')).toEqual({ type: 'cp', value: 120 })
  })

  it('formats scores', () => {
    expect(formatEvaluation({ type: 'cp', value: 5 })).toBe('+0.05')
    expect(formatEvaluation({ type: 'cp', value: -250 })).toBe('-2.50')
    expect(formatEvaluation({ type: 'mate', value: -4 })).toBe('-M4')
  })

  it('converts engine variations to SAN', () => {
    const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
    expect(replayVariation(start, ['e2e4', 'e7e5', 'a1a8']).map((step) => step.san)).toEqual(['e4', 'e5'])
  })
})
