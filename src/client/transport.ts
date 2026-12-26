import { HttpBridgeError, requestJsonResult, type TransportFetch } from '@miorin/dsh-http-bridge/client'

export type { TransportFetch }

export class TransportError extends Error {
  constructor(
    readonly kind: 'aborted' | 'network',
    message: string,
  ) {
    super(message)
    this.name = 'TransportError'
  }
}

/** POST one JSON body to an owner-admitted Atlas Dev route. */
export async function postJsonAt(
  path: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<{ readonly status: number; readonly payload: unknown }> {
  try {
    const result = await requestJsonResult(path, {
      method: 'POST',
      json: body,
      ...(signal !== undefined ? { signal } : {}),
    })
    return { status: result.status, payload: result.data }
  } catch (error) {
    if (error instanceof HttpBridgeError && error.kind === 'aborted') {
      throw new TransportError('aborted', 'Request aborted')
    }
    throw new TransportError('network', error instanceof Error ? error.message : String(error))
  }
}
