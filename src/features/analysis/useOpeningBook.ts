import { useEffect, useState } from 'react'
import type { OpeningBook } from '../../chess/openings'

let loading: Promise<OpeningBook> | null = null

/** The opening database is served by the application itself and loaded once. */
function load(): Promise<OpeningBook> {
  loading ??= fetch(`${import.meta.env.BASE_URL}openings/book.json`)
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return response.json() as Promise<OpeningBook>
    })
    .catch((error: unknown) => {
      loading = null
      throw error
    })
  return loading
}

export function useOpeningBook(): { book: OpeningBook | null; failed: boolean } {
  const [book, setBook] = useState<OpeningBook | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    load().then(setBook, () => setFailed(true))
  }, [])
  return { book, failed }
}
