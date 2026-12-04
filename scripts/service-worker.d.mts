import type { Plugin } from 'vite'

export function writeServiceWorker(dist: string, template: string): string[]
export function serviceWorker(): Plugin
