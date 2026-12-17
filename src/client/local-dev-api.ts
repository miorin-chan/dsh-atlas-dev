import {
  LOCAL_DEV_ROUTE,
  type BundleLocalDevStatus,
  type LocalDevErrorCode,
  type LocalDevOverview,
  type LocalDevRequest,
  type LocalDevResponse,
} from '../lib/local-dev-types.js'
import { postJsonAt, TransportError } from './transport.js'

export async function requestLocalDev<T>(
  request: LocalDevRequest,
  signal?: AbortSignal,
): Promise<LocalDevResponse<T>> {
  try {
    const { status, payload } = await postJsonAt(LOCAL_DEV_ROUTE, request, signal)
    const responsePayload = payload as LocalDevResponse<T> | undefined
    if (responsePayload && typeof responsePayload === 'object' && 'ok' in responsePayload) {
      return responsePayload
    }
    return { ok: false, error: 'switch-failed', detail: `HTTP ${status}` }
  } catch (error) {
    if (error instanceof TransportError && error.kind === 'aborted') {
      return { ok: false, error: 'busy' }
    }
    return {
      ok: false,
      error: 'switch-failed' satisfies LocalDevErrorCode,
      detail: error instanceof Error ? error.message : String(error),
    }
  }
}

export function fetchLocalDevOverview(signal?: AbortSignal): Promise<LocalDevResponse<LocalDevOverview>> {
  return requestLocalDev<LocalDevOverview>({ action: 'overview' }, signal)
}

export function inspectBundleLocalDev(packageName: string, signal?: AbortSignal): Promise<LocalDevResponse<BundleLocalDevStatus>> {
  return requestLocalDev<BundleLocalDevStatus>({ action: 'inspect', packageName }, signal)
}
