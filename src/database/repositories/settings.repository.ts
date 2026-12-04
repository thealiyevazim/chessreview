import { PRESETS, type EngineSettings } from '../../engine/engine.types'
import type { Database } from '../indexeddb'

export interface UserSettings {
  chessComUsername: string
  /** Further names the user plays under, separated by commas. */
  otherNames: string
  /** Monthly archives that may be searched for a game, newest first. */
  searchMonths: number
  /** The engine settings used last. */
  engine: EngineSettings
}

export const DEFAULT_SETTINGS: UserSettings = { chessComUsername: '', otherNames: '', searchMonths: 6, engine: PRESETS.fast }
export const MAX_SEARCH_MONTHS = 36

export function playerNames(settings: UserSettings): string[] {
  return [settings.chessComUsername, ...settings.otherNames.split(',')].map((name) => name.trim()).filter(Boolean)
}

export function createSettingsRepository(db: Database) {
  return {
    async load(): Promise<UserSettings> {
      const stored = await db.get<{ key: string; value: Partial<UserSettings> }>('settings', 'user')
      return { ...DEFAULT_SETTINGS, ...stored?.value }
    },
    save: (value: UserSettings) => db.put('settings', { key: 'user', value }),
  }
}
