import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import './pwa/install'
import { registerServiceWorker } from './pwa/register'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element.')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.PROD) void registerServiceWorker().catch((error: unknown) => console.warn('Offline support is unavailable.', error))
