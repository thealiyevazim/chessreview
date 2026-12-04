import { Area, AreaChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatEvaluation, whiteShare, type Evaluation } from '../../chess/evaluation'
import type { PositionAnalysis } from '../../engine/engine.types'
import type { GameMove } from '../../types/game'
import type { Category, MoveReview } from '../../types/review'
import { CATEGORIES } from '../shared/categories'

const MARKED: Category[] = ['brilliant', 'great', 'inaccuracy', 'mistake', 'blunder', 'miss']

/**
 * Height of a point, from -1 (Black wins) to 1 (White wins). It follows the evaluation bar, so
 * differences near equality stay visible and mates sit on the edge.
 */
const chartValue = (evaluation: Evaluation) => whiteShare(evaluation) * 2 - 1

interface Props {
  moves: GameMove[]
  results: (PositionAnalysis | undefined)[]
  reviews: (MoveReview | undefined)[]
  current: number
  onSelect: (index: number) => void
}

export function EvaluationChart({ moves, results, reviews, current, onSelect }: Props) {
  const data = Array.from({ length: moves.length + 1 }, (_, index) => {
    const result = results[index]
    return { index, value: result ? chartValue(result.evaluation) : null }
  })

  const label = (index: number) => {
    const move = moves[index - 1]
    const result = results[index]
    const name = move ? `${move.moveNumber}${move.color === 'w' ? '.' : '…'} ${move.san}` : 'Start'
    return result ? `${name}  ${formatEvaluation(result.evaluation)}` : name
  }

  return (
    <div className="chart" aria-label="Evaluation graph">
      <ResponsiveContainer width="100%" height={160} initialDimension={{ width: 600, height: 160 }}>
        <AreaChart
          data={data}
          margin={{ top: 6, right: 6, bottom: 6, left: 6 }}
          onClick={(state) => {
            const index = Number(state.activeLabel)
            if (Number.isInteger(index)) onSelect(index)
          }}
        >
          <XAxis dataKey="index" type="number" domain={[0, moves.length]} hide />
          <YAxis domain={[-1, 1]} hide />
          <ReferenceLine y={0} stroke="#5a6472" />
          <Area dataKey="value" type="linear" stroke="#eef0f3" fill="#eef0f3" fillOpacity={0.22} isAnimationActive={false} />
          <ReferenceLine x={current} stroke="#2fbf9b" strokeWidth={2} />
          {reviews.map((review) => {
            const point = review && data[review.ply]
            if (!review || point?.value === null || !point || !MARKED.includes(review.category)) return null
            return <ReferenceDot key={review.ply} x={review.ply} y={point.value} r={4} fill={CATEGORIES[review.category].color} stroke="none" />
          })}
          <Tooltip content={({ active, label: index }) => (active ? <div className="tooltip">{label(Number(index))}</div> : null)} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
