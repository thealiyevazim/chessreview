import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { MAX_SEARCH_MONTHS, type UserSettings } from '../../database/repositories/settings.repository'
import { Backup } from './Backup'
import { Install } from './Install'
import { useSettings } from './useSettings'

export function SettingsPage() {
  const { settings, save, error } = useSettings()
  return (
    <main className="import">
      <Link to="/">← Back</Link>
      {settings && <SettingsForm initial={settings} save={save} />}
      <Backup onImported={() => window.setTimeout(() => window.location.reload(), 1500)} />
      <Install />
      {error && <p className="error" role="alert">{error}</p>}
    </main>
  )
}

function SettingsForm({ initial, save }: { initial: UserSettings; save: (next: UserSettings) => Promise<boolean> }) {
  const [username, setUsername] = useState(initial.chessComUsername)
  const [others, setOthers] = useState(initial.otherNames)
  const [months, setMonths] = useState(String(initial.searchMonths))
  const [saved, setSaved] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const searchMonths = Math.min(MAX_SEARCH_MONTHS, Math.max(1, Math.round(Number(months)) || initial.searchMonths))
    setMonths(String(searchMonths))
    setSaved(await save({ ...initial, chessComUsername: username.trim(), otherNames: others.trim(), searchMonths }))
  }

  return (
    <form className="card" onSubmit={(event) => void submit(event)} onChange={() => setSaved(false)}>
      <h2>Settings</h2>
      <label className="field">
        <span>Chess.com username</span>
        <input type="text" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={username} onChange={(event) => setUsername(event.target.value)} />
      </label>
      <label className="field">
        <span>Other names you play under (Lichess, PGN), separated by commas</span>
        <input type="text" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={others} onChange={(event) => setOthers(event.target.value)} />
      </label>
      <label className="field">
        <span>Months of archives to search (1–{MAX_SEARCH_MONTHS})</span>
        <input type="number" inputMode="numeric" min={1} max={MAX_SEARCH_MONTHS} value={months} onChange={(event) => setMonths(event.target.value)} />
      </label>
      <p className="hint">Kept on this device. The username is sent only to api.chess.com, when you import from Chess.com.</p>
      <button type="submit" className="primary">Save</button>
      {saved && <p role="status">Saved.</p>}
    </form>
  )
}
