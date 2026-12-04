import { formatEvaluation } from '../../chess/evaluation'
import { adviseMove, explainMove } from '../../chess/explanation'
import type { OpeningInfo } from '../../chess/openings'
import { findTactics } from '../../chess/tactics'
import { replayVariation } from '../../chess/variations'
import type { PositionAnalysis } from '../../engine/engine.types'
import type { Preview } from '../../features/analysis/preview'
import type { GameMove, PlayerInfo } from '../../types/game'
import type { MoveReview } from '../../types/review'
import { CategoryBadge } from '../shared/CategoryBadge'
import { Line } from './Line'

const DRAWS = { stalemate: 'Stalemate', 'insufficient material': 'Insufficient material', 'fifty-move rule': 'Fifty-move rule' }

interface Props {
  /** Index of the selected position. */
  current: number
  analysis: PositionAnalysis | undefined
  previousAnalysis: PositionAnalysis | undefined
  played: GameMove | undefined
  review: MoveReview | undefined
  player: PlayerInfo | undefined
  /** Set when the selected move is the first one outside opening theory. */
  deviation: OpeningInfo['deviation']
  previousMove: GameMove | undefined
  preview: Preview | null
  onPreview: (preview: Preview) => void
}

export function AnalysisPanel({ current, analysis, previousAnalysis, played, review, player, deviation, previousMove, preview, onPreview }: Props) {
  const title = played ? `${played.moveNumber}${played.color === 'w' ? '.' : '…'} ${played.san}` : 'Starting position'

  const lines = (source: PositionAnalysis, base: number) => (
    <ol className="lines">
      {source.lines.map((line, index) => (
        <Line key={index} fen={source.fen} base={base} line={line} preview={preview} onPreview={onPreview} />
      ))}
    </ol>
  )

  const reviewed = played && review && analysis && previousAnalysis
  const findings = reviewed ? findTactics(played, review, previousAnalysis, analysis, previousMove) : []
  const advice = reviewed ? adviseMove(played, review, analysis, findings) : null
  const over = analysis?.evaluation.type === 'terminal' ? analysis.evaluation.state : null

  return (
    <div className="analysis">
      <h2>{title}</h2>

      {reviewed ? (
        <>
          <p className="verdict"><CategoryBadge category={review.category} withLabel /></p>
          {advice && <p className="advice">{advice}</p>}
          {!review.isBest && !['book', 'forced'].includes(review.category) && review.bestMove && (
            <p className="advice">Better: <BestMove source={previousAnalysis} base={current - 1} onPreview={onPreview} /></p>
          )}
        </>
      ) : (
        <p className="hint">{played ? 'This move has not been analyzed yet.' : 'Select a move to see advice.'}</p>
      )}
      {over && !reviewed && <p>{over.reason === 'checkmate' ? 'Checkmate' : DRAWS[over.reason]}. The game is over.</p>}

      {analysis && (
        <details key={current}>
          <summary>Details</summary>
          {played && <p className="hint">{played.color === 'w' ? 'White' : 'Black'} · {player?.name}</p>}
          {deviation && (
            <p className="deviation">
              First move outside the opening database.
              {deviation.alternatives.length > 0 && ` Known here: ${deviation.alternatives.slice(0, 6).join(', ')}.`}
            </p>
          )}
          {reviewed && (
            <>
              <dl>
                <dt>Evaluation before</dt>
                <dd>{formatEvaluation(review.evalBefore)}</dd>
                <dt>Evaluation after</dt>
                <dd>{formatEvaluation(review.evalAfter)}</dd>
                <dt>Evaluation loss</dt>
                <dd>{review.loss === null ? 'mate score, not measured in pawns' : `${review.loss.toFixed(2)} pawns`}</dd>
              </dl>
              {explainMove(played, review, previousAnalysis, analysis).map((sentence) => (
                <p key={sentence}>{sentence}</p>
              ))}
              <Tactics findings={findings} />
              <h3>Engine choices instead of {played.san} · depth {previousAnalysis.depth}</h3>
              {lines(previousAnalysis, current - 1)}
            </>
          )}
          {over ? (
            <p>{over.reason === 'checkmate' ? 'Checkmate' : DRAWS[over.reason]}. The game is over.</p>
          ) : (
            <>
              <h3>{played ? 'Best continuation from here' : 'Engine lines'} · depth {analysis.depth}</h3>
              {lines(analysis, current)}
            </>
          )}
          {played?.comment && <p className="comment">PGN comment: {played.comment}</p>}
        </details>
      )}
    </div>
  )
}

function Tactics({ findings }: { findings: ReturnType<typeof findTactics> }) {
  if (findings.length === 0) return null
  return (
    <>
      <h3>Tactics</h3>
      <ul className="tactics">
        {findings.map((finding) => (
          <li key={finding.text}>
            <span className={`tag ${finding.kind}`}>{finding.motif}</span> {finding.text}
          </li>
        ))}
      </ul>
    </>
  )
}

function BestMove({ source, base, onPreview }: { source: PositionAnalysis; base: number; onPreview: (preview: Preview) => void }) {
  const line = source.lines[0]
  if (!line) return null
  // The reported best move can differ from the first line when a search was cut short.
  const pv = line.pv[0] === source.bestMove || !source.bestMove ? line.pv : [source.bestMove]
  const steps = replayVariation(source.fen, pv.slice(0, 12))
  const first = steps[0]
  if (!first) return null
  return (
    <button type="button" className="ply best" onClick={() => onPreview({ base, steps, index: 0, evaluation: line.score })}>
      {first.san}
    </button>
  )
}
