import type { EngineLine } from './engine.types'

export interface InfoLine extends EngineLine {
  nodes: number
  timeMs: number
}

/**
 * Parses an `info` line that carries an exact score and a principal variation.
 * Lower and upper bound reports are skipped because they are not evaluations.
 */
export function parseInfo(line: string): InfoLine | null {
  const tokens = line.trim().split(/\s+/)
  if (tokens[0] !== 'info') return null
  if (tokens.includes('lowerbound') || tokens.includes('upperbound')) return null

  const numberAfter = (key: string): number | null => {
    const index = tokens.indexOf(key)
    if (index < 0) return null
    const value = Number(tokens[index + 1])
    return Number.isFinite(value) ? value : null
  }

  const scoreIndex = tokens.indexOf('score')
  const pvIndex = tokens.indexOf('pv')
  const depth = numberAfter('depth')
  if (scoreIndex < 0 || pvIndex < 0 || depth === null) return null

  const type = tokens[scoreIndex + 1]
  const value = Number(tokens[scoreIndex + 2])
  if ((type !== 'cp' && type !== 'mate') || !Number.isFinite(value)) return null

  return {
    depth,
    multiPv: numberAfter('multipv') ?? 1,
    score: { type, value },
    pv: tokens.slice(pvIndex + 1),
    nodes: numberAfter('nodes') ?? 0,
    timeMs: numberAfter('time') ?? 0,
  }
}

export function parseBestMove(line: string): { move: string | null } | null {
  const match = /^bestmove\s+(\S+)/.exec(line.trim())
  if (!match?.[1]) return null
  return { move: match[1] === '(none)' || match[1] === '0000' ? null : match[1] }
}
