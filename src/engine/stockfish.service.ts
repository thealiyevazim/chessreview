import type { EngineSettings, EngineTransport, SearchResult } from './engine.types'
import { parseBestMove, parseInfo, type InfoLine } from './uci'

export interface SearchOptions {
  signal?: AbortSignal
  onDepth?: (depth: number) => void
}

export interface ServiceTimeouts {
  /** Time allowed for the engine to load and answer. */
  startMs: number
  /** Longest silence tolerated during a search. */
  silenceMs: number
  /** Time allowed to answer `stop`. */
  stopMs: number
}

const DEFAULT_TIMEOUTS: ServiceTimeouts = { startMs: 60_000, silenceMs: 120_000, stopMs: 5_000 }

interface Waiter {
  onLine(line: string): void
  fail(error: Error): void
}

function abortError(): DOMException {
  return new DOMException('Analysis was cancelled.', 'AbortError')
}

/**
 * Speaks UCI with one engine instance. All operations are queued, so two searches
 * can never interleave their output. A broken engine is discarded and a fresh one
 * is started by the next operation.
 */
export class StockfishService {
  private transport: EngineTransport | null = null
  private waiter: Waiter | null = null
  private queue: Promise<unknown> = Promise.resolve()
  private applied = ''
  private engineName = 'unknown engine'

  constructor(
    private readonly createTransport: () => EngineTransport,
    private readonly timeouts: ServiceTimeouts = DEFAULT_TIMEOUTS,
  ) {}

  get name(): string {
    return this.engineName
  }

  init(): Promise<void> {
    return this.enqueue(() => this.start())
  }

  newGame(): Promise<void> {
    return this.enqueue(async () => {
      await this.start()
      this.send('ucinewgame')
      await this.ready()
    })
  }

  analyze(fen: string, settings: EngineSettings, options: SearchOptions = {}): Promise<SearchResult> {
    return this.enqueue(async () => {
      if (options.signal?.aborted) throw abortError()
      await this.start()
      await this.configure(settings)
      if (options.signal?.aborted) throw abortError()
      return this.search(fen, settings, options)
    })
  }

  dispose(): void {
    this.discard(new Error('The engine was shut down.'))
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task)
    this.queue = run.catch(() => undefined)
    return run
  }

  private send(command: string): void {
    if (!this.transport) throw new Error('The engine is not running.')
    this.transport.send(command)
  }

  private discard(error: Error): void {
    const waiter = this.waiter
    this.waiter = null
    this.transport?.terminate()
    this.transport = null
    this.applied = ''
    waiter?.fail(error)
  }

  private async start(): Promise<void> {
    if (this.transport) return
    const transport = this.createTransport()
    this.transport = transport
    transport.onLine((line) => {
      if (this.transport !== transport) return
      if (line.startsWith('id name ')) this.engineName = line.slice('id name '.length).trim()
      this.waiter?.onLine(line)
    })
    transport.onError((message) => {
      if (this.transport === transport) this.discard(new Error(`Engine failure: ${message}`))
    })
    await this.exchange('uci', (line) => line === 'uciok')
    await this.ready()
  }

  private ready(): Promise<void> {
    return this.exchange('isready', (line) => line === 'readyok')
  }

  /** Sends a command and waits for the line that answers it. */
  private exchange(command: string, isAnswer: (line: string) => boolean): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.discard(new Error('The engine did not respond.')), this.timeouts.startMs)
      const finish = () => {
        clearTimeout(timer)
        this.waiter = null
      }
      this.waiter = {
        onLine: (line) => {
          if (!isAnswer(line.trim())) return
          finish()
          resolve()
        },
        fail: (error) => {
          finish()
          reject(error)
        },
      }
      this.send(command)
    })
  }

  private async configure(settings: EngineSettings): Promise<void> {
    const key = `${settings.hashMb}/${settings.multiPv}`
    if (key === this.applied) return
    this.send(`setoption name Hash value ${settings.hashMb}`)
    this.send(`setoption name MultiPV value ${settings.multiPv}`)
    await this.ready()
    this.applied = key
  }

  private search(fen: string, settings: EngineSettings, options: SearchOptions): Promise<SearchResult> {
    return new Promise((resolve, reject) => {
      const lines = new Map<number, InfoLine>()
      let nodes = 0
      let timeMs = 0
      let silence: ReturnType<typeof setTimeout> | undefined
      let stopTimer: ReturnType<typeof setTimeout> | undefined

      const watch = () => {
        clearTimeout(silence)
        silence = setTimeout(() => this.discard(new Error('The engine stopped responding.')), this.timeouts.silenceMs)
      }
      const stop = () => {
        stopTimer = setTimeout(() => this.discard(abortError()), this.timeouts.stopMs)
        this.send('stop')
      }
      const finish = () => {
        clearTimeout(silence)
        clearTimeout(stopTimer)
        options.signal?.removeEventListener('abort', stop)
        this.waiter = null
      }

      this.waiter = {
        onLine: (line) => {
          watch()
          const info = parseInfo(line)
          if (info) {
            lines.set(info.multiPv, info)
            nodes = Math.max(nodes, info.nodes)
            timeMs = Math.max(timeMs, info.timeMs)
            if (info.multiPv === 1) options.onDepth?.(info.depth)
            return
          }
          const best = parseBestMove(line)
          if (!best) return
          finish()
          if (options.signal?.aborted) reject(abortError())
          else if (!lines.has(1)) reject(new Error('The engine returned no evaluation. Raise the search limits.'))
          else {
            resolve({
              bestMove: best.move,
              lines: [...lines.values()]
                .sort((a, b) => a.multiPv - b.multiPv)
                .map(({ multiPv, depth, score, pv }) => ({ multiPv, depth, score, pv })),
              nodes,
              timeMs,
            })
          }
        },
        fail: (error) => {
          finish()
          reject(error)
        },
      }

      const limits = [`depth ${settings.depth}`]
      if (settings.nodes) limits.push(`nodes ${settings.nodes}`)
      if (settings.movetimeMs) limits.push(`movetime ${settings.movetimeMs}`)
      watch()
      this.send(`position fen ${fen}`)
      this.send(`go ${limits.join(' ')}`)
      options.signal?.addEventListener('abort', stop, { once: true })
    })
  }
}
