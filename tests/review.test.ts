import { describe, expect, it } from 'vitest'
import { combineAccuracy, gameAccuracy, moveAccuracy } from '../src/chess/accuracy'
import type { Score } from '../src/chess/evaluation'
import { adviseMove, explainMove } from '../src/chess/explanation'
import { exchangeGain } from '../src/chess/material'
import { gradeLoss, reviewGame, reviewMove, type ReviewInput } from '../src/chess/move-classifier'
import { parseGame } from '../src/chess/pgn-parser'
import type { PositionAnalysis } from '../src/engine/engine.types'
import type { GameMove } from '../src/types/game'

const cp = (value: number): Score => ({ type: 'cp', value })
const mate = (value: number): Score => ({ type: 'mate', value })

/** Builds an analysis from [uci, White score] lines. */
function position(fen: string, ...lines: [string, Score][]): PositionAnalysis {
  return {
    fen,
    evaluation: lines[0]![1],
    bestMove: lines[0]![0],
    lines: lines.map(([uci, score]) => ({ depth: 12, score, pv: [uci] })),
    depth: 12,
    nodes: 1,
    timeMs: 1,
  }
}

const move = (pgn: string): GameMove => parseGame(pgn).moves.at(-1)!

/** White plays 1. e4 while the engine wanted 1. d4. */
function e4(best: Score, after: Score, extra: Partial<ReviewInput> = {}) {
  const played = move('1. e4')
  return reviewMove({ move: played, before: position(played.fenBefore, ['d2d4', best]), after: position(played.fenAfter, ['e7e5', after]), ...extra })
}

describe('thresholds', () => {
  it.each([
    [10, 'excellent'],
    [25, 'good'],
    [45, 'inaccuracy'],
    [100, 'mistake'],
    [200, 'blunder'],
  ])('a loss of %i centipawns from equality is %s', (loss, category) => {
    expect(e4(cp(0), cp(-loss)).category).toBe(category)
  })

  it('softens a large loss in a decided position', () => {
    expect(e4(cp(1500), cp(1100)).category).toBe('good')
    expect(gradeLoss(4, 0.5)).toBe('blunder')
  })

  it('can be configured', () => {
    const config = { loss: { excellent: 1, good: 2, inaccuracy: 3, mistake: 4 }, winDropCap: { good: 0.02, inaccuracy: 0.05, mistake: 0.1 } }
    expect(gradeLoss(0.9, 0.2, config as never)).toBe('excellent')
  })

  it('calculates the loss from the mover’s side for Black', () => {
    const played = move('1. e4 e5')
    const review = reviewMove({ move: played, before: position(played.fenBefore, ['c7c5', cp(20)]), after: position(played.fenAfter, ['g1f3', cp(190)]) })
    expect(review.loss).toBeCloseTo(1.7)
    expect(review.category).toBe('blunder')
  })

  it('prefers the score of the played move from the same search', () => {
    const played = move('1. e4')
    const review = reviewMove({
      move: played,
      before: position(played.fenBefore, ['d2d4', cp(40)], ['e2e4', cp(35)]),
      after: position(played.fenAfter, ['e7e5', cp(-80)]),
    })
    expect(review.loss).toBeCloseTo(0.05)
  })
})

describe('special categories', () => {
  it('marks the engine move as best', () => {
    const played = move('1. e4')
    const review = reviewMove({ move: played, before: position(played.fenBefore, ['e2e4', cp(30)], ['d2d4', cp(28)]), after: position(played.fenAfter, ['e7e5', cp(25)]) })
    expect(review).toMatchObject({ category: 'best', loss: 0, accuracy: expect.closeTo(100, 1), isBest: true })
  })

  it('marks an only good move as great', () => {
    const played = move('1. e4')
    const review = reviewMove({ move: played, before: position(played.fenBefore, ['e2e4', cp(30)], ['d2d4', cp(-200)]), after: position(played.fenAfter, ['e7e5', cp(30)]) })
    expect(review.category).toBe('great')
  })

  it('does not call a large evaluation gap brilliant without a sacrifice', () => {
    const played = move('1. e4')
    const review = reviewMove({ move: played, before: position(played.fenBefore, ['e2e4', cp(300)], ['d2d4', cp(-900)]), after: position(played.fenAfter, ['e7e5', cp(300)]) })
    expect(review.category).toBe('great')
  })

  it('marks a sound sacrifice as brilliant', () => {
    // Bxf7+ gives a bishop for a pawn.
    const played = move('1. e4 e5 2. Bc4 Nc6 3. Bxf7+')
    const review = reviewMove({ move: played, before: position(played.fenBefore, ['c4f7', cp(150)], ['g1f3', cp(20)]), after: position(played.fenAfter, ['e8f7', cp(150)]) })
    expect(review.category).toBe('brilliant')
  })

  it('leaves forced moves out of the accuracy', () => {
    const game = parseGame('[SetUp "1"]\n[FEN "7k/6Q1/8/8/8/8/8/K7 b - - 0 1"]\n\n1... Kxg7')
    const played = game.moves[0]!
    const review = reviewMove({ move: played, before: position(played.fenBefore, ['h8g7', cp(0)]), after: position(played.fenAfter, ['a1a2', cp(0)]) })
    expect(review).toMatchObject({ category: 'forced', accuracy: null })
    expect(gameAccuracy([played], [review])).toBeNull()
  })

  it('reports a missed chance after the opponent’s error', () => {
    const previous = { move: move('1. e4'), review: { ...e4(cp(0), cp(-300)), winDrop: 0.25 } }
    const played = move('1. e4 e5')
    const review = reviewMove({ move: played, before: position(played.fenBefore, ['d7d5', cp(-300)]), after: position(played.fenAfter, ['g1f3', cp(0)]), previous })
    expect(review.category).toBe('miss')
  })
})

describe('mate positions', () => {
  it('reports a missed mate that keeps the win as a miss', () => {
    const review = e4(mate(2), cp(700))
    expect(review).toMatchObject({ category: 'miss', loss: null })
  })

  it('reports a thrown-away mate as a blunder', () => {
    expect(e4(mate(2), cp(0)).category).toBe('blunder')
  })

  it('accepts a move that keeps the forced mate on schedule', () => {
    expect(e4(mate(3), mate(2))).toMatchObject({ category: 'excellent', winDrop: 0 })
    expect(e4(mate(3), mate(8)).category).toBe('inaccuracy')
  })

  it('reports walking into a mate', () => {
    expect(e4(cp(0), mate(-3)).category).toBe('blunder')
    expect(e4(cp(-1500), mate(-3)).category).toBe('mistake')
  })

  it('does not punish a player who is mated anyway', () => {
    expect(e4(mate(-4), mate(-4)).category).toBe('excellent')
    expect(e4(mate(-9), mate(-2)).category).toBe('inaccuracy')
  })

  it('treats delivering checkmate as best', () => {
    const game = parseGame('1. f3 e5 2. g4 Qh4#')
    const played = game.moves[3]!
    const after: PositionAnalysis = { fen: played.fenAfter, evaluation: { type: 'terminal', state: { winner: 'b', reason: 'checkmate' } }, bestMove: null, lines: [], depth: 0, nodes: 0, timeMs: 0 }
    const review = reviewMove({ move: played, before: position(played.fenBefore, ['d8h4', mate(-1)]), after })
    expect(review).toMatchObject({ category: 'best', loss: 0 })
  })
})

describe('accuracy', () => {
  it('falls as more winning chance is lost', () => {
    expect(moveAccuracy(0)).toBeCloseTo(100, 1)
    expect(moveAccuracy(0.1)).toBeLessThan(70)
    expect(moveAccuracy(1)).toBe(0)
  })

  it('is not decided by a single disaster', () => {
    expect(combineAccuracy([...new Array<number>(29).fill(100), 0])).toBeGreaterThan(80)
    expect(combineAccuracy([])).toBeNull()
  })
})

describe('material and explanations', () => {
  it('gives one short remark about a move', () => {
    const played = move('1. e4')
    const reply = position(played.fenAfter, ['e7e5', cp(-200)])
    expect(adviseMove(played, e4(cp(0), cp(-200)), reply, [])).toBe('Black can answer e5.')
    expect(adviseMove(played, e4(cp(0), mate(-3)), position(played.fenAfter, ['e7e5', mate(-3)]), [])).toBe('Allows mate in 3.')
  })

  it('evaluates exchanges', () => {
    expect(exchangeGain('4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1', 'd5')).toBe(9)
    expect(exchangeGain('4k3/8/4p3/3p4/8/8/8/3QK3 w - - 0 1', 'd5')).toBe(0)
  })

  it('names the better move and the reply', () => {
    const played = move('1. e4')
    const before = position(played.fenBefore, ['d2d4', cp(0)])
    const after = position(played.fenAfter, ['e7e5', cp(-200)])
    const text = explainMove(played, e4(cp(0), cp(-200)), before, after).join(' ')
    expect(text).toContain('prefers d4')
    expect(text).toContain('best reply is e5')
  })

  it('skips moves that are not analyzed yet', () => {
    const game = parseGame('1. e4 e5')
    expect(reviewGame(game, [undefined, undefined, undefined])).toEqual([undefined, undefined])
  })
})
