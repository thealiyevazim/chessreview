type Listener = () => void

let waiting: ServiceWorker | null = null
const listeners = new Set<Listener>()

function announce(worker: ServiceWorker) {
  waiting = worker
  listeners.forEach((listener) => listener())
}

export const updates = {
  subscribe(listener: Listener) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  },
  available: () => waiting !== null,
  apply() {
    if (!waiting) return
    navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
    waiting.postMessage('skip-waiting')
  },
}

export async function registerServiceWorker(): Promise<void> {
  if (!('serviceWorker' in navigator)) return
  const registration = await navigator.serviceWorker.register('/sw.js')
  // On the very first visit there is no controller and nothing to update.
  const check = (worker: ServiceWorker | null) => {
    if (worker?.state === 'installed' && navigator.serviceWorker.controller) announce(worker)
  }
  check(registration.waiting)
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing
    worker?.addEventListener('statechange', () => check(worker))
  })
}
