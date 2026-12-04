import { createChessComService, type ArchiveEntry } from '../../services/chesscom.service'
import { Database } from '../indexeddb'
import { createGamesRepository } from './games.repository'
import { createSettingsRepository } from './settings.repository'

export const database = new Database()

export const gamesRepository = createGamesRepository(database)
export const settingsRepository = createSettingsRepository(database)
export const chessCom = createChessComService({
  cache: { get: (url) => database.get<ArchiveEntry>('archives', url), put: (entry) => database.put('archives', entry) },
})
