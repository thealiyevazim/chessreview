import { useSyncExternalStore } from 'react'
import { install } from '../../pwa/install'

export function Install() {
  const available = useSyncExternalStore(install.subscribe, install.available)
  return (
    <section className="card">
      <h2>Install</h2>
      {install.installed() ? (
        <p className="hint">ChessReview is installed on this device.</p>
      ) : (
        <>
          <p className="hint">An installed ChessReview opens like an app. Analysis and saved games work without a network.</p>
          {available && <button type="button" className="primary" onClick={() => void install.prompt()}>Install ChessReview</button>}
          <p className="hint">iPhone and iPad: in Safari, tap Share, then “Add to Home Screen”. Android: in the browser menu, choose “Install app” or “Add to Home screen”.</p>
          <p className="hint">On iPhone the installed app keeps its own storage: export your data first and import it there.</p>
        </>
      )}
    </section>
  )
}
