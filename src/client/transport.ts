export type TransportFetch = (input: string, init?: RequestInit) => Promise<Response>

export class TransportError extends Error {
  constructor(
    readonly kind: 'aborted' | 'network',
    message: string,
  ) {
    super(message)
    this.name = 'TransportError'
  }
}

function resolveFetch(): TransportFetch {
  const hostWindow = globalThis as { __DSH_TRANSPORT__?: { fetch?: TransportFetch }; fetch?: TransportFetch }
  const transportFetch = hostWindow.__DSH_TRANSPORT__?.fetch
  if (typeof transportFetch === 'function') return transportFetch
  if (typeof hostWindow.fetch === 'function') return hostWindow.fetch.bind(globalThis)
  throw new TransportError('network', 'Fetch transport unavailable')
}

async function parseResponseJson(response: Response): Promise<unknown> {
  if (typeof response.text === 'function') {
    const rawText = await response.text()
    if (rawText.trim() === '') return undefined
    try {
      return JSON.parse(rawText)
    } catch {
      return undefined
    }
  }
  return await response.json()
}

/** POST one JSON body to an owner-admitted Atlas Dev route. */
export async function postJsonAt(
  path: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<{ readonly status: number; readonly payload: unknown }> {
  let fetchImpl: TransportFetch
  try {
    fetchImpl = resolveFetch()
  } catch (error) {
    throw new TransportError('network', error instanceof Error ? error.message : String(error))
  }
  try {
    const response = await fetchImpl(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      ...(signal !== undefined ? { signal } : {}),
    })
    return { status: response.status, payload: await parseResponseJson(response) }
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new TransportError('aborted', 'Request aborted')
    }
    throw new TransportError('network', error instanceof Error ? error.message : String(error))
  }
}
