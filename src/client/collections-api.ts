import {
  COLLECTIONS_ROUTE,
  type CollectionCommand,
  type CollectionsErrorCode,
  type CollectionsRequest,
  type CollectionsResponse,
  type CollectionsSnapshot,
  type CollectionOperation,
  type SaveCollectionInput,
} from '../lib/collection-types.js'
import { postJsonAt, TransportError } from './transport.js'

async function requestCollections<T>(
  request: CollectionsRequest,
  signal?: AbortSignal,
): Promise<CollectionsResponse<T>> {
  try {
    const { status, payload } = await postJsonAt(COLLECTIONS_ROUTE, request, signal)
    const response = payload as CollectionsResponse<T> | undefined
    if (response !== null && typeof response === 'object' && 'ok' in response) {
      return response
    }
    return {
      ok: false,
      error: 'operation-failed' satisfies CollectionsErrorCode,
      detail: `HTTP ${status}`,
    }
  } catch (error) {
    if (error instanceof TransportError && error.kind === 'aborted') {
      return { ok: false, error: 'busy', detail: 'Request aborted' }
    }
    return {
      ok: false,
      error: 'operation-failed',
      detail: error instanceof Error ? error.message : String(error),
    }
  }
}

export function fetchCollectionsSnapshot(signal?: AbortSignal): Promise<CollectionsResponse<CollectionsSnapshot>> {
  return requestCollections<CollectionsSnapshot>({ action: 'snapshot' }, signal)
}

export function fetchCollectionOperation(signal?: AbortSignal): Promise<CollectionsResponse<CollectionOperation | null>> {
  return requestCollections<CollectionOperation | null>({ action: 'operation' }, signal)
}

export function saveCollection(
  input: SaveCollectionInput,
  signal?: AbortSignal,
): Promise<CollectionsResponse<CollectionsSnapshot>> {
  return requestCollections<CollectionsSnapshot>({ action: 'save', ...input }, signal)
}

export function deleteCollection(
  id: string,
  expectedRevision: number,
  signal?: AbortSignal,
): Promise<CollectionsResponse<CollectionsSnapshot>> {
  return requestCollections<CollectionsSnapshot>({ action: 'delete', id, expectedRevision }, signal)
}

export function toggleCollection(
  id: string,
  command: CollectionCommand,
  signal?: AbortSignal,
): Promise<CollectionsResponse<CollectionOperation>> {
  return requestCollections<CollectionOperation>({ action: 'toggle', id, command }, signal)
}
