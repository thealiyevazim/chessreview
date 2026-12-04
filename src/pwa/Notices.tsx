import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { gamesRepository } from '../database/repositories'
import { useAnalysis } from '../features/analysis/analysis-context'
import { analyzingElsewhere, marker } from './analysis-guard'
import { updates } from './register'

interface Interrupted {
  id: string
  title: string
  done: number
  total: number
}

async function findInterrupted(): Promise<Interrupted | null> {
  const id = await marker.read()
  if (!id || (await analyzingElsewhere())) return null
  const [saved, analysis] = await Promise.all([gamesRepository.load(id), gamesRepository.loadAnalysis(id)])
  if (!saved || analysis?.complete) {
    await marker.clear()
    return null
  }
  const { game } = saved
  return {
    id,
    title: `${game.white.name} – ${game.black.name}`,
    done: analysis?.results.filter(Boolean).length ?? 0,
    total: game.moves.length + 1,
  }
}

export function Notices() {
  const { status } = useAnalysis()
  const active = status === 'starting' || status === 'running'
  const update = useSyncExternalStore(updates.subscribe, updates.available)
  const [interrupted, setInterrupted] = useState<Interrupted | null>(null)

  // Read once, before any analysis of this visit has replaced the marker.
  useEffect(() => {
    findInterrupted().then(setInterrupted, () => undefined)
  }, [])
  if (active && interrupted) setInterrupted(null)

  const dismiss = () => {
    void marker.clear()
    setInterrupted(null)
  }

  return (
    <>
      {interrupted && !active && (
        <div className="notice warning" role="alert">
          <span>
            Analysis of {interrupted.title} was interrupted at {interrupted.done} of {interrupted.total} positions because the app was closed.
            Finished positions are saved.
          </span>
          <Link to={`/review/${interrupted.id}`} onClick={dismiss}>Open to resume</Link>
          <button type="button" onClick={dismiss}>Dismiss</button>
        </div>
      )}
      {update && (
        <div className="notice" role="status">
          <span>A new version is ready.</span>
          <button type="button" disabled={active} onClick={updates.apply}>{active ? 'Update after analysis' : 'Update now'}</button>
        </div>
      )}
    </>
  )
}
