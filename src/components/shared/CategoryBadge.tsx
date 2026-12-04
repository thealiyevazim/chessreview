import type { Category } from '../../types/review'
import { CATEGORIES } from './categories'

export function CategoryBadge({ category, withLabel }: { category: Category; withLabel?: boolean }) {
  const { label, symbol, color } = CATEGORIES[category]
  return (
    <span className="badge" style={{ color }} title={label}>
      <b aria-hidden="true">{symbol}</b>
      {withLabel ? ` ${label}` : <span className="sr-only">{label}</span>}
    </span>
  )
}
