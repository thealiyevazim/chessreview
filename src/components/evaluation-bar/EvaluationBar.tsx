import { formatEvaluation, whiteShare, type Evaluation } from '../../chess/evaluation'

interface Props {
  evaluation: Evaluation | undefined
  orientation: 'white' | 'black'
}

export function EvaluationBar({ evaluation, orientation }: Props) {
  const share = evaluation ? whiteShare(evaluation) : 0.5
  const label = evaluation ? formatEvaluation(evaluation) : '…'
  return (
    <div className={`evalbar ${orientation}`} role="img" aria-label={`Evaluation ${label}`}>
      <div className="evalbar-white" style={{ height: `${share * 100}%` }} />
      <span className={(share >= 0.5) === (orientation === 'white') ? 'at-bottom' : 'at-top'}>
        {label.replace(/^[+-](?=\d)/, '')}
      </span>
    </div>
  )
}
