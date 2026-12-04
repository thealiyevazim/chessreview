export interface DeviceInfo {
  cores: number
  /** Phones and tablets: less memory, and heat throttles them. */
  touch: boolean
  /** Gigabytes, where the browser reports it. */
  memory?: number
}

/**
 * How many single-threaded engines to run side by side. Each one analyzes its own positions.
 * Two cores stay free for the interface and the system.
 */
export function engineCount({ cores, touch, memory }: DeviceInfo): number {
  const limit = touch || (memory !== undefined && memory <= 4) ? 2 : 6
  return Math.max(1, Math.min(limit, cores - 2))
}

export function currentDevice(): DeviceInfo {
  return {
    cores: navigator.hardwareConcurrency || 2,
    touch: window.matchMedia('(pointer: coarse)').matches,
    memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
  }
}
