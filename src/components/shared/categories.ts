import type { Category } from '../../types/review'

export const CATEGORIES: Record<Category, { label: string; symbol: string; color: string }> = {
  brilliant: { label: 'Brilliant', symbol: '!!', color: '#2fd9c4' },
  great: { label: 'Great', symbol: '!', color: '#4fc3e8' },
  book: { label: 'Book', symbol: '≡', color: '#8aa9d6' },
  best: { label: 'Best', symbol: '★', color: '#2fbf9b' },
  excellent: { label: 'Excellent', symbol: '✓', color: '#6fcf6a' },
  good: { label: 'Good', symbol: '·', color: '#aab4c0' },
  inaccuracy: { label: 'Inaccuracy', symbol: '?!', color: '#f2cc4d' },
  mistake: { label: 'Mistake', symbol: '?', color: '#f29a4a' },
  blunder: { label: 'Blunder', symbol: '??', color: '#ff6b62' },
  miss: { label: 'Miss', symbol: '✗', color: '#e87fb4' },
  forced: { label: 'Forced', symbol: '□', color: '#8b95a3' },
}

/** Categories worth pointing out in the move list; ordinary moves stay unmarked. */
export const NOTABLE: readonly Category[] = ['brilliant', 'great', 'book', 'best', 'inaccuracy', 'mistake', 'blunder', 'miss']
