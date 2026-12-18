import type { ChangeResult } from '@deepseek-ai/dsh-plugin-manager'
import { isPackageName } from './local-dev-types.js'

export const COLLECTIONS_ROUTE = '/api/dsh-atlas-dev/collections'
export const COLLECTIONS_DOMAIN = 'atlas_dev_collections'
export const COLLECTION_MEMBER_LIMIT = 200

export type CollectionCommand = 'on' | 'off'

export type CollectionTarget =
  | { readonly kind: 'bundle'; readonly packageName: string }
  | { readonly kind: 'row'; readonly packageName: string; readonly rowId: string }

export type CollectionBlockReason =
  | 'self'
  | 'hidden'
  | 'unavailable'
  | 'management-required'
  | 'unaddressable'

export type CollectionSkipReason = CollectionBlockReason | 'prerequisite'

export interface PluginCollection {
  readonly id: string
  readonly name: string
  readonly members: readonly CollectionTarget[]
  readonly revision: number
  readonly createdAt: number
}

export interface CollectionStore {
  all(): Promise<readonly PluginCollection[]>
  get(id: string): Promise<PluginCollection | undefined>
  put(collection: PluginCollection): Promise<void>
  delete(id: string): Promise<boolean>
}

export type CollectionState = 'on' | 'off' | 'mixed' | 'empty'

export interface CollectionMemberView {
  readonly target: CollectionTarget
  readonly status: 'on' | 'off' | 'unavailable' | 'blocked'
  readonly reason?: CollectionBlockReason
}

export interface CollectionView {
  readonly id: string
  readonly name: string
  readonly revision: number
  readonly createdAt: number
  readonly state: CollectionState
  readonly onCount: number
  readonly offCount: number
  readonly unavailableCount: number
  readonly blockedCount: number
  readonly members: readonly CollectionMemberView[]
}

export interface CollectionCatalogRow {
  readonly rowId: string
  readonly moduleName: string
  readonly blocked?: CollectionBlockReason
}

export interface CollectionCatalogBundle {
  readonly packageName: string
  readonly enabled: boolean
  readonly blocked?: CollectionBlockReason
  readonly rows: readonly CollectionCatalogRow[]
}

export type CollectionResultOutcome =
  | 'pending'
  | 'applied'
  | 'unchanged'
  | 'skipped'
  | 'failed'
  | 'overridden'
  | 'restart-required'
  | 'not-run'

export interface CollectionOperationResult {
  readonly target: CollectionTarget
  readonly role: 'member' | 'prerequisite'
  readonly outcome: CollectionResultOutcome
  readonly reason?: CollectionSkipReason
  readonly errorCode?: string
  readonly detail?: string
  readonly restartReason?: ChangeResult['restartReason']
}

export interface CollectionOperation {
  readonly id: string
  readonly collectionId: string
  readonly collectionName: string
  readonly command: CollectionCommand
  readonly state: 'running' | 'done'
  readonly failed: boolean
  readonly startedAt: number
  readonly finishedAt?: number
  readonly results: readonly CollectionOperationResult[]
  readonly failure?: string
}

export interface CollectionsSnapshot {
  readonly available: boolean
  readonly collections: readonly CollectionView[]
  readonly catalog: readonly CollectionCatalogBundle[]
  readonly operation?: CollectionOperation
}

export interface SaveCollectionInput {
  readonly id?: string
  readonly name: string
  readonly members: readonly CollectionTarget[]
  readonly expectedRevision?: number
}

export type CollectionsRequest =
  | { readonly action: 'snapshot' }
  | { readonly action: 'operation' }
  | ({ readonly action: 'save' } & SaveCollectionInput)
  | { readonly action: 'delete'; readonly id: string; readonly expectedRevision: number }
  | { readonly action: 'toggle'; readonly id: string; readonly command: CollectionCommand }

export type CollectionsErrorCode =
  | 'invalid-request'
  | 'not-found'
  | 'conflict'
  | 'busy'
  | 'storage-unavailable'
  | 'operation-failed'

export type CollectionsResponse<T = unknown> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: CollectionsErrorCode; readonly detail?: string }

export class CollectionError extends Error {
  constructor(
    readonly code: CollectionsErrorCode,
    readonly detail?: string,
  ) {
    super(detail ? `${code}: ${detail}` : code)
    this.name = 'CollectionError'
  }
}

const COLLECTION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/u

export function isCollectionId(value: unknown): value is string {
  return typeof value === 'string' && COLLECTION_ID.test(value)
}

export function normalizeCollectionName(value: unknown): string {
  if (typeof value !== 'string') {
    throw new CollectionError('invalid-request', 'Collection name must be text')
  }
  const name = value.trim()
  if (name === '' || [...name].length > 80 || CONTROL_CHARACTERS.test(name)) {
    throw new CollectionError('invalid-request', 'Collection name must be 1–80 visible characters')
  }
  return name
}

function parseRowId(value: unknown): string {
  if (typeof value !== 'string' || value === '' || value.length > 256 || CONTROL_CHARACTERS.test(value)) {
    throw new CollectionError('invalid-request', 'A row target needs a valid row id')
  }
  return value
}

export function parseCollectionTarget(raw: unknown): CollectionTarget {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new CollectionError('invalid-request', 'A collection member must be an object')
  }
  const input = raw as Record<string, unknown>
  if (!isPackageName(input.packageName)) {
    throw new CollectionError('invalid-request', 'A collection member needs a valid package name')
  }
  if (input.kind === 'bundle') {
    return { kind: 'bundle', packageName: input.packageName }
  }
  if (input.kind === 'row') {
    return { kind: 'row', packageName: input.packageName, rowId: parseRowId(input.rowId) }
  }
  throw new CollectionError('invalid-request', 'A collection member must be a bundle or row target')
}

export function targetKey(target: CollectionTarget): string {
  return target.kind === 'bundle'
    ? `bundle:${target.packageName}`
    : `row:${target.packageName}#${target.rowId}`
}

/**
 * Enforce the collection membership rules shared by client drafts and Host writes:
 * no duplicate targets, and no package selected both as a bundle and as rows.
 */
export function assertCollectionMembers(members: readonly CollectionTarget[]): void {
  if (members.length === 0) {
    throw new CollectionError('invalid-request', 'A collection needs at least one plugin')
  }
  if (members.length > COLLECTION_MEMBER_LIMIT) {
    throw new CollectionError('invalid-request', `A collection can hold at most ${COLLECTION_MEMBER_LIMIT} members`)
  }
  const seen = new Set<string>()
  const bundlePackages = new Set<string>()
  const rowPackages = new Set<string>()
  for (const member of members) {
    const key = targetKey(member)
    if (seen.has(key)) {
      throw new CollectionError('invalid-request', `Duplicate collection member: ${key}`)
    }
    seen.add(key)
    if (member.kind === 'bundle') bundlePackages.add(member.packageName)
    else rowPackages.add(member.packageName)
  }
  for (const packageName of bundlePackages) {
    if (rowPackages.has(packageName)) {
      throw new CollectionError(
        'invalid-request',
        `Choose either the whole bundle or individual rows for ${packageName}`,
      )
    }
  }
}

export function normalizeCollectionRecord(value: unknown): PluginCollection {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('Collection record must be an object')
  }
  const input = value as Record<string, unknown>
  if (!isCollectionId(input.id)) throw new TypeError('Collection record has an invalid id')
  const name = normalizeCollectionName(input.name)
  if (!Array.isArray(input.members)) throw new TypeError('Collection record members must be an array')
  const members = input.members.map(parseCollectionTarget)
  assertCollectionMembers(members)
  if (!Number.isInteger(input.revision) || (input.revision as number) < 1) {
    throw new TypeError('Collection record revision must be a positive integer')
  }
  if (typeof input.createdAt !== 'number' || !Number.isFinite(input.createdAt) || input.createdAt < 0) {
    throw new TypeError('Collection record createdAt must be a non-negative number')
  }
  return {
    id: input.id,
    name,
    members,
    revision: input.revision as number,
    createdAt: input.createdAt,
  }
}

export function parseCollectionsRequest(raw: unknown): CollectionsRequest {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new CollectionError('invalid-request', 'Expected a JSON object')
  }
  const input = raw as Record<string, unknown>
  switch (input.action) {
    case 'snapshot':
    case 'operation':
      return { action: input.action }
    case 'save': {
      const id = input.id
      if (id !== undefined && !isCollectionId(id)) {
        throw new CollectionError('invalid-request', 'Invalid collection id')
      }
      if (!Array.isArray(input.members)) {
        throw new CollectionError('invalid-request', 'Collection members must be an array')
      }
      const members = input.members.map(parseCollectionTarget)
      assertCollectionMembers(members)
      if (input.expectedRevision !== undefined
        && (!Number.isInteger(input.expectedRevision) || (input.expectedRevision as number) < 1)) {
        throw new CollectionError('invalid-request', 'expectedRevision must be a positive integer')
      }
      return {
        action: 'save',
        ...(id !== undefined ? { id } : {}),
        name: normalizeCollectionName(input.name),
        members,
        ...(input.expectedRevision !== undefined ? { expectedRevision: input.expectedRevision as number } : {}),
      }
    }
    case 'delete': {
      if (!isCollectionId(input.id)) throw new CollectionError('invalid-request', 'Invalid collection id')
      if (!Number.isInteger(input.expectedRevision) || (input.expectedRevision as number) < 1) {
        throw new CollectionError('invalid-request', 'expectedRevision must be a positive integer')
      }
      return { action: 'delete', id: input.id, expectedRevision: input.expectedRevision as number }
    }
    case 'toggle': {
      if (!isCollectionId(input.id)) throw new CollectionError('invalid-request', 'Invalid collection id')
      if (input.command !== 'on' && input.command !== 'off') {
        throw new CollectionError('invalid-request', 'command must be on or off')
      }
      return { action: 'toggle', id: input.id, command: input.command }
    }
    default:
      throw new CollectionError('invalid-request', `Unsupported action: ${JSON.stringify(input.action)}`)
  }
}
