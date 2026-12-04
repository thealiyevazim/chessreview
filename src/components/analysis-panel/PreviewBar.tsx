import { formatEvaluation } from '../../chess/evaluation'
import type { Preview } from '../../features/analysis/preview'
import type { GameMove } from '../../types/game'

interface Props {
  preview: Preview
  moves: GameMove[]
  onStep: (index: number) => void
  onExit: () => void
}

/** Shows the engine line being explored next to what was really played from the same position. */
export function PreviewBar({ preview, moves, onStep, onExit }: Props) {
  const actual = moves.slice(preview.base, preview.base + preview.steps.length)
  return (
    <div className="preview">
      <div className="preview-head">
        <strong>Exploring an engine line ({formatEvaluation(preview.evaluation)})</strong>
        <button type="button" onClick={onExit}>Back to game</button>
      </div>
      <p>
        <span className="hint">Engine: </span>
        {preview.steps.map((step, index) => (
          <button key={index} type="button" className="ply" aria-current={index === preview.index || undefined} onClick={() => onStep(index)}>
            {step.san}
          </button>
        ))}
      </p>
      <p>
        <span className="hint">In the game: </span>
        {actual.length ? actual.map((move) => move.san).join(' ') : 'the game ended here.'}
      </p>
    </div>
  )
}
