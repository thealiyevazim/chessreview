import type { EngineTransport } from './engine.types'

/**
 * The single-threaded lite build of Stockfish.js is itself a Web Worker script.
 * It loads the .wasm file that sits next to it; both are served by this application.
 */
export const ENGINE_URL = `${import.meta.env.BASE_URL}engines/stockfish-19-lite-single.js`

export function createWorkerTransport(): EngineTransport {
  const worker = new Worker(ENGINE_URL)
  return {
    send: (command) => worker.postMessage(command),
    onLine: (listener) => {
      worker.onmessage = (event: MessageEvent<unknown>) => {
        if (typeof event.data === 'string') event.data.split('\n').forEach(listener)
      }
    },
    onError: (listener) => {
      worker.onerror = (event) => listener(event.message || 'the engine files could not be loaded')
    },
    terminate: () => worker.terminate(),
  }
}
