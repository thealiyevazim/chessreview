import { useState } from 'react'
import { exportData, importData } from '../../database/backup'
import { database } from '../../database/repositories'

export function Backup({ onImported }: { onImported: () => void }) {
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async (task: () => Promise<string>) => {
    setBusy(true)
    setMessage(null)
    try {
      setMessage({ text: await task() })
    } catch (error) {
      setMessage({ text: (error as Error).message, error: true })
    } finally {
      setBusy(false)
    }
  }

  const download = () =>
    run(async () => {
      const url = URL.createObjectURL(new Blob([await exportData(database)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `chessreview-${new Date().toISOString().slice(0, 10)}.json`
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
      return 'The export file has been created.'
    })

  const upload = (file: File | undefined) => {
    if (!file) return
    void run(async () => {
      const result = await importData(database, await file.text())
      onImported()
      return `Imported: ${result.added} new games, ${result.updated} analyses updated${result.rejected ? `, ${result.rejected} invalid entries skipped` : ''}.`
    })
  }

  return (
    <section className="card">
      <h2>Your data</h2>
      <p className="hint">Games and analyses stay on this device. Export them to keep a copy or move to another device.</p>
      <button type="button" disabled={busy} onClick={() => void download()}>Export data</button>
      <label className="file">
        Import an export file
        <input type="file" accept=".json,application/json" disabled={busy} onChange={(event) => { upload(event.target.files?.[0]); event.target.value = '' }} />
      </label>
      {message && <p className={message.error ? 'error' : undefined} role="status">{message.text}</p>}
    </section>
  )
}
