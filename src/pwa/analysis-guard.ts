import { useEffect, useState } from 'react'
import { database } from '../database/repositories'

const KEY = 'running'
const LOCK = 'chessreview-analysis'

/** The id of a game whose analysis was running when the page was last closed or killed. */
// Kept in IndexedDB: Android loses recent localStorage writes when it kills the browser.
export const marker = {
  read: async () => (await database.get<{ key: string; value: string }>('settings', KEY))?.value,
  set: (gameId: string) => database.put('settings', { key: KEY, value: gameId }).catch(() => undefined),
  clear: () => database.remove(['settings'], KEY).catch(() => undefined),
}

/** True while another tab of the application is analyzing. */
export async function analyzingElsewhere(): Promise<boolean> {
  const state = await navigator.locks?.query()
  return state?.held?.some((lock) => lock.name === LOCK) ?? false
}

/**
 * Protects a running analysis: keeps the screen on, asks before the page is left, remembers the game
 * in case the system kills the page, and reports whether the page has been in the background.
 */
export function useAnalysisGuard(gameId: string | null, active: boolean): boolean {
  const [backgrounded, setBackgrounded] = useState<string | null>(null)

  useEffect(() => {
    if (!active || !gameId) return
    void marker.set(gameId)

    let release = () => {}
    void navigator.locks?.request(LOCK, { mode: 'shared' }, () => new Promise<void>((resolve) => (release = resolve)))

    let ended = false
    let screen: WakeLockSentinel | undefined
    const keepAwake = () => {
      navigator.wakeLock?.request('screen').then(
        (sentinel) => {
          if (ended) void sentinel.release()
          else screen = sentinel
        },
        // Refused, for example in power saving mode. Analysis works without it.
        () => undefined,
      )
    }
    keepAwake()

    const visibility = () => {
      if (document.visibilityState === 'hidden') setBackgrounded(gameId)
      else keepAwake()
    }
    const leaving = (event: BeforeUnloadEvent) => event.preventDefault()
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('beforeunload', leaving)

    return () => {
      ended = true
      setBackgrounded(null)
      release()
      void screen?.release()
      void marker.clear()
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('beforeunload', leaving)
    }
  }, [active, gameId])

  return backgrounded !== null && backgrounded === gameId
}
