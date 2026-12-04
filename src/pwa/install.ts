type Listener = () => void

/** Chromium's install prompt; not part of the standard DOM types. */
interface InstallEvent extends Event {
  prompt(): Promise<unknown>
}

let pending: InstallEvent | null = null
const listeners = new Set<Listener>()
const set = (event: InstallEvent | null) => {
  pending = event
  listeners.forEach((listener) => listener())
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  set(event as InstallEvent)
})
window.addEventListener('appinstalled', () => set(null))

export const install = {
  subscribe(listener: Listener) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  },
  available: () => pending !== null,
  installed: () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
  async prompt() {
    const event = pending
    set(null)
    await event?.prompt()
  },
}
