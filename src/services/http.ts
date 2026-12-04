import { ImportError } from './import-error'

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>

const TIMEOUT_MS = 20_000

/**
 * A GET request with a time limit. A browser reports a blocked (CORS) request and a missing
 * connection in the same way, so both become one `network` error that says so.
 */
export async function request(fetcher: Fetch, url: string, site: string, init: RequestInit = {}, signal?: AbortSignal): Promise<Response> {
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  let response: Response
  try {
    response = await fetcher(url, { ...init, signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
  } catch {
    if (signal?.aborted) throw new DOMException('Import was cancelled.', 'AbortError')
    throw new ImportError(
      'network',
      timeout.aborted
        ? `${site} did not answer in time. Try again, or paste the PGN instead.`
        : `Could not reach ${site}. You may be offline, or the browser blocked the request. Paste the PGN instead.`,
      )
  }
  if (response.status === 429) {
    throw new ImportError('rate-limit', `${site} is limiting requests. Wait at least a minute before trying again.`)
  }
  return response
}
