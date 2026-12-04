import { useCallback, useEffect, useState } from 'react'
import { settingsRepository } from '../../database/repositories'
import { DEFAULT_SETTINGS, type UserSettings } from '../../database/repositories/settings.repository'

export function useSettings() {
  const [settings, setSettings] = useState<UserSettings | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    settingsRepository.load().then(setSettings, () => {
      setSettings(DEFAULT_SETTINGS)
      setError('Settings cannot be saved on this device.')
    })
  }, [])

  const save = useCallback(async (next: UserSettings) => {
    setSettings(next)
    try {
      await settingsRepository.save(next)
      setError(null)
      return true
    } catch {
      setError('Settings cannot be saved on this device.')
      return false
    }
  }, [])

  return { settings, save, error }
}
