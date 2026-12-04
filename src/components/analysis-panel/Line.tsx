import { formatEvaluation } from '../../chess/evaluation'
import { replayVariation } from '../../chess/variations'
import type { AnalysisLine } from '../../engine/engine.types'
import type { Preview } from '../../features/analysis/preview'

const MAX_PLIES = 12

interface Props {
  fen: string
  base: number
  line: AnalysisLine
  preview: Preview | null
  onPreview: (preview: Preview) => void
}

/** One engine line; every move can be clicked to see the position on the board. */
export function Line({ fen, base, line, preview, onPreview }: Props) {
  const steps = replayVariation(fen, line.pv.slice(0, MAX_PLIES))
  const isShown = (index: number) =>
    preview?.base === base && preview.index === index && preview.steps[index]?.fen === steps[index]?.fen
  return (
    <li>
      <strong>{formatEvaluation(line.score)}</strong>
      <span>
        {steps.map((step, index) => (
          <button
            key={index}
            type="button"
            className="ply"
            aria-current={isShown(index) || undefined}
            onClick={() => onPreview({ base, steps, index, evaluation: line.score })}
          >
            {step.color === 'w' ? `${step.moveNumber}. ` : index === 0 ? `${step.moveNumber}… ` : ''}
            {step.san}
          </button>
        ))}
      </span>
    </li>
  )
}
