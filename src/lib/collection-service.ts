import type {
  BundleInfo,
  ChangeResult,
  PluginInfo,
} from '@deepseek-ai/dsh-plugin-manager'
import { randomUUID } from 'node:crypto'
import {
  assertCollectionMembers,
  CollectionError,
  normalizeCollectionName,
  targetKey,
  type CollectionBlockReason,
  type CollectionCatalogBundle,
  type CollectionCommand,
  type CollectionMemberView,
  type CollectionOperation,
  type CollectionOperationResult,
  type CollectionResultOutcome,
  type CollectionsSnapshot,
  type CollectionState,
  type CollectionStore,
  type CollectionTarget,
  type CollectionView,
  type PluginCollection,
  type SaveCollectionInput,
} from './collection-types.js'
import { HIDDEN_BUNDLES, preserveHiddenMembers } from './collection-visibility.js'
import { PACKAGE } from './local-dev-types.js'
import type { OperationGate } from './operation-gate.js'

export interface CollectionManager {
  listBundles(): Promise<BundleInfo[]>
  listPlugins(): Promise<PluginInfo[]>
  setBundleEnabled(name: string, enabled: boolean): Promise<ChangeResult>
  setPluginEnabled(id: PluginInfo['entryId'], enabled: boolean): Promise<ChangeResult>
}

export interface CollectionServiceOptions {
  readonly manager: CollectionManager
  readonly store: CollectionStore
  readonly gate: OperationGate
  readonly now?: () => number
  readonly newId?: () => string
}

interface PluginWorld {
  readonly bundles: readonly BundleInfo[]
  readonly bundleByName: ReadonlyMap<string, BundleInfo>
  readonly pluginByEntryId: ReadonlyMap<string, PluginInfo>
}

interface ResolvedTarget {
  readonly status: 'on' | 'off' | 'unavailable' | 'blocked'
  readonly reason?: CollectionBlockReason
  readonly bundleEnabled?: boolean
  readonly entryId?: PluginInfo['entryId']
}

interface InternalStep {
  readonly target: CollectionTarget
  readonly role: 'member' | 'prerequisite'
  outcome: CollectionResultOutcome
  reason?: CollectionBlockReason | 'prerequisite'
  errorCode?: string
  detail?: string
  restartReason?: ChangeResult['restartReason']
}

interface OperationBase {
  readonly id: string
  readonly collectionId: string
  readonly collectionName: string
  readonly command: CollectionCommand
  readonly startedAt: number
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function readWorld(bundles: readonly BundleInfo[], plugins: readonly PluginInfo[]): PluginWorld {
  return {
    bundles,
    bundleByName: new Map(bundles.map(bundle => [bundle.name, bundle])),
    pluginByEntryId: new Map(plugins.map(plugin => [plugin.entryId, plugin])),
  }
}

function resolveTarget(target: CollectionTarget, world: PluginWorld): ResolvedTarget {
  if (target.packageName === PACKAGE) {
    return { status: 'blocked', reason: 'self' }
  }
  if (HIDDEN_BUNDLES.has(target.packageName)) {
    return { status: 'blocked', reason: 'hidden' }
  }
  const bundle = world.bundleByName.get(target.packageName)
  if (bundle === undefined || bundle.availability === 'missing') {
    return { status: 'unavailable' }
  }
  if (bundle.readOnlyReason !== undefined) {
    return { status: 'blocked', reason: bundle.readOnlyReason }
  }
  if (target.kind === 'bundle') {
    return { status: bundle.enabled ? 'on' : 'off' }
  }
  const row = bundle.rows.find(candidate => candidate.rowId === target.rowId)
  if (row === undefined) {
    return { status: 'unavailable' }
  }
  if (!bundle.enabled) {
    return { status: 'off', bundleEnabled: false }
  }
  if (row.entryId === undefined) {
    return { status: 'blocked', reason: 'unaddressable' }
  }
  const plugin = world.pluginByEntryId.get(row.entryId)
  if (plugin === undefined) {
    return { status: 'unavailable' }
  }
  if (plugin.readOnlyReason !== undefined) {
    return { status: 'blocked', reason: plugin.readOnlyReason }
  }
  return {
    status: plugin.enabled ? 'on' : 'off',
    bundleEnabled: true,
    entryId: plugin.entryId,
  }
}

function buildCatalog(world: PluginWorld): CollectionCatalogBundle[] {
  const catalog: CollectionCatalogBundle[] = []
  for (const bundle of world.bundles) {
    if (bundle.name === PACKAGE || HIDDEN_BUNDLES.has(bundle.name) || bundle.availability === 'missing') continue
    const rows: CollectionCatalogBundle['rows'][number][] = []
    for (const row of bundle.rows) {
      const resolved = resolveTarget({ kind: 'row', packageName: bundle.name, rowId: row.rowId }, world)
      const blocked = resolved.status === 'blocked'
        ? resolved.reason
        : resolved.status === 'unavailable'
          ? 'unavailable'
          : undefined
      rows.push({
        rowId: row.rowId,
        moduleName: row.moduleName,
        ...(blocked !== undefined ? { blocked } : {}),
      })
    }
    catalog.push({
      packageName: bundle.name,
      enabled: bundle.enabled,
      ...(bundle.readOnlyReason !== undefined ? { blocked: bundle.readOnlyReason } : {}),
      rows,
    })
  }
  return catalog
}

function buildView(collection: PluginCollection, world: PluginWorld): CollectionView {
  const members: CollectionMemberView[] = []
  let onCount = 0
  let offCount = 0
  let unavailableCount = 0
  let blockedCount = 0
  for (const target of collection.members) {
    const resolved = resolveTarget(target, world)
    if (resolved.status === 'on') onCount += 1
    else if (resolved.status === 'off') offCount += 1
    else if (resolved.status === 'unavailable') unavailableCount += 1
    else blockedCount += 1
    members.push({
      target,
      status: resolved.status,
      ...(resolved.reason !== undefined ? { reason: resolved.reason } : {}),
    })
  }
  const state: CollectionState = onCount + offCount === 0
    ? 'empty'
    : offCount === 0
      ? 'on'
      : onCount === 0
        ? 'off'
        : 'mixed'
  return {
    id: collection.id,
    name: collection.name,
    revision: collection.revision,
    createdAt: collection.createdAt,
    state,
    onCount,
    offCount,
    unavailableCount,
    blockedCount,
    members,
  }
}

function toPublicResult(step: InternalStep): CollectionOperationResult {
  return {
    target: step.target,
    role: step.role,
    outcome: step.outcome,
    ...(step.reason !== undefined ? { reason: step.reason } : {}),
    ...(step.errorCode !== undefined ? { errorCode: step.errorCode } : {}),
    ...(step.detail !== undefined ? { detail: step.detail } : {}),
    ...(step.restartReason !== undefined ? { restartReason: step.restartReason } : {}),
  }
}

export class CollectionService {
  private operation: CollectionOperation | undefined

  constructor(private readonly options: CollectionServiceOptions) {}

  private now(): number {
    return (this.options.now ?? Date.now)()
  }

  private nextId(): string {
    return (this.options.newId ?? randomUUID)()
  }

  async currentOperation(): Promise<CollectionOperation | undefined> {
    return this.operation
  }

  async readWorld(): Promise<PluginWorld> {
    const [bundles, plugins] = await Promise.all([
      this.options.manager.listBundles(),
      this.options.manager.listPlugins(),
    ])
    return readWorld(bundles, plugins)
  }

  async snapshot(): Promise<CollectionsSnapshot> {
    const [records, world] = await Promise.all([
      this.options.store.all(),
      this.readWorld(),
    ])
    const collections = [...records]
      .sort((left, right) => left.createdAt - right.createdAt || left.id.localeCompare(right.id))
      .map(record => buildView(record, world))
    return {
      available: true,
      collections,
      catalog: buildCatalog(world),
      ...(this.operation !== undefined ? { operation: this.operation } : {}),
    }
  }

  async saveCollection(input: SaveCollectionInput): Promise<CollectionsSnapshot> {
    if (!this.options.gate.tryEnter()) {
      throw new CollectionError('busy', 'Another plugin operation is in progress')
    }
    try {
      assertCollectionMembers(input.members)
      const name = normalizeCollectionName(input.name)
      const records = await this.options.store.all()
      const existing = input.id === undefined
        ? undefined
        : records.find(record => record.id === input.id)
      if (input.id !== undefined && existing === undefined) {
        throw new CollectionError('not-found', 'This collection no longer exists')
      }
      if (existing !== undefined && input.expectedRevision !== existing.revision) {
        throw new CollectionError('conflict', 'This collection changed in another window')
      }
      if (existing === undefined && input.expectedRevision !== undefined) {
        throw new CollectionError('invalid-request', 'A new collection cannot carry an expected revision')
      }
      // Storage accepts old records, but no caller can add, replace or silently drop a hidden target.
      const saved = existing?.members ?? []
      const savedKeys = new Set(saved.map(targetKey))
      if (input.members.some(target => HIDDEN_BUNDLES.has(target.packageName) && !savedKeys.has(targetKey(target)))) {
        throw new CollectionError('invalid-request', 'DSH hidden bundles and their rows cannot be added to a collection')
      }
      const members = preserveHiddenMembers(input.members, saved)
      assertCollectionMembers(members)
      const next: PluginCollection = {
        id: existing?.id ?? this.nextId(),
        name,
        members,
        revision: existing === undefined ? 1 : existing.revision + 1,
        createdAt: existing?.createdAt ?? this.now(),
      }
      await this.options.store.put(next)
      return await this.snapshot()
    } finally {
      this.options.gate.leave()
    }
  }

  async deleteCollection(id: string, expectedRevision: number): Promise<CollectionsSnapshot> {
    if (!this.options.gate.tryEnter()) {
      throw new CollectionError('busy', 'Another plugin operation is in progress')
    }
    try {
      const existing = await this.options.store.get(id)
      if (existing === undefined) {
        throw new CollectionError('not-found', 'This collection no longer exists')
      }
      if (existing.revision !== expectedRevision) {
        throw new CollectionError('conflict', 'This collection changed in another window')
      }
      await this.options.store.delete(id)
      return await this.snapshot()
    } finally {
      this.options.gate.leave()
    }
  }

  async startToggle(id: string, command: CollectionCommand): Promise<CollectionOperation> {
    if (!this.options.gate.tryEnter()) {
      throw new CollectionError('busy', 'Another plugin operation is in progress')
    }
    let collection: PluginCollection
    let steps: InternalStep[]
    try {
      const found = await this.options.store.get(id)
      if (found === undefined) {
        throw new CollectionError('not-found', 'This collection no longer exists')
      }
      collection = found
      const world = await this.readWorld()
      steps = this.initialSteps(collection, world, command)
    } catch (error) {
      this.options.gate.leave()
      throw error
    }
    const startedAt = this.now()
    const base: OperationBase = {
      id: this.nextId(),
      collectionId: collection.id,
      collectionName: collection.name,
      command,
      startedAt,
    }
    this.publish(base, steps, false)
    void this.execute(command, steps, base).finally(() => {
      this.options.gate.leave()
    })
    return this.operation!
  }

  private initialSteps(
    collection: PluginCollection,
    world: PluginWorld,
    command: CollectionCommand,
  ): InternalStep[] {
    const resolved = new Map<string, ResolvedTarget>()
    for (const target of collection.members) {
      resolved.set(targetKey(target), resolveTarget(target, world))
    }
    const prerequisites: CollectionTarget[] = []
    if (command === 'on') {
      for (const target of collection.members) {
        if (target.kind !== 'row') continue
        const current = resolved.get(targetKey(target))!
        if (current.status === 'off' && current.bundleEnabled === false) {
          prerequisites.push({ kind: 'bundle', packageName: target.packageName })
        }
      }
      // A collection never mixes a bundle and its rows, but several row members
      // can share one disabled bundle; the prerequisite is enabled only once.
      const unique = new Map(prerequisites.map(target => [target.packageName, target]))
      prerequisites.splice(0, prerequisites.length, ...unique.values())
    }

    const steps: InternalStep[] = prerequisites.map(target => ({
      target,
      role: 'prerequisite' as const,
      outcome: 'pending' as const,
    }))

    for (const target of collection.members) {
      const current = resolved.get(targetKey(target))!
      const step: InternalStep = { target, role: 'member', outcome: 'pending' }
      if (current.status === 'blocked' || current.status === 'unavailable') {
        step.outcome = 'skipped'
        step.reason = current.reason ?? 'unavailable'
      } else if (command === 'on') {
        if (current.status === 'on') step.outcome = 'unchanged'
      } else if (current.status === 'off') {
        step.outcome = 'unchanged'
      }
      steps.push(step)
    }
    return steps
  }

  private publish(
    base: OperationBase,
    steps: InternalStep[],
    done: boolean,
    failure?: string,
  ): void {
    this.operation = {
      ...base,
      state: done ? 'done' : 'running',
      failed: failure !== undefined || steps.some(step => step.outcome === 'failed'),
      ...(done ? { finishedAt: this.now() } : {}),
      results: steps.map(toPublicResult),
      ...(failure !== undefined ? { failure } : {}),
    }
  }

  private applyChange(step: InternalStep, result: ChangeResult): void {
    if (result.error !== undefined) {
      step.outcome = 'failed'
      step.errorCode = result.error.code
      if (result.error.diagnostic !== undefined) step.detail = result.error.diagnostic
      return
    }
    switch (result.application) {
      case 'applied':
        step.outcome = result.changed ? 'applied' : 'unchanged'
        return
      case 'restart-required':
        step.outcome = 'restart-required'
        if (result.restartReason !== undefined) step.restartReason = result.restartReason
        return
      case 'overridden':
        step.outcome = 'overridden'
        return
      case 'failed':
      case 'cancelled':
        step.outcome = 'failed'
        step.errorCode = result.application
        if (result.warnings !== undefined && result.warnings.length > 0) {
          step.detail = result.warnings.join('\n')
        }
        return
    }
  }

  private async runBundleStep(step: InternalStep, enabled: boolean): Promise<boolean> {
    try {
      this.applyChange(step, await this.options.manager.setBundleEnabled(step.target.packageName, enabled))
    } catch (error) {
      step.outcome = 'failed'
      step.errorCode = 'operation-error'
      step.detail = messageOf(error)
    }
    return step.outcome === 'failed'
  }

  private async runPluginStep(
    step: InternalStep,
    entryId: PluginInfo['entryId'],
    enabled: boolean,
  ): Promise<boolean> {
    try {
      this.applyChange(step, await this.options.manager.setPluginEnabled(entryId, enabled))
    } catch (error) {
      step.outcome = 'failed'
      step.errorCode = 'operation-error'
      step.detail = messageOf(error)
    }
    return step.outcome === 'failed'
  }

  private async execute(
    command: CollectionCommand,
    steps: InternalStep[],
    base: OperationBase,
  ): Promise<void> {
    let failure: string | undefined
    try {
      if (command === 'on') {
        let failed = false
        for (const step of steps) {
          if (step.role !== 'prerequisite' || step.outcome !== 'pending') continue
          failed = await this.runBundleStep(step, true)
          this.publish(base, steps, false)
          if (failed) break
        }
        if (!failed) {
          for (const step of steps) {
            if (step.role !== 'member' || step.target.kind !== 'bundle' || step.outcome !== 'pending') continue
            failed = await this.runBundleStep(step, true)
            this.publish(base, steps, false)
            if (failed) break
          }
        }
        if (!failed) {
          const world = await this.readWorld()
          for (const step of steps) {
            if (step.role !== 'member' || step.target.kind !== 'row' || step.outcome !== 'pending') continue
            const resolved = resolveTarget(step.target, world)
            if (resolved.status === 'on') {
              step.outcome = 'unchanged'
            } else if (resolved.status === 'blocked' || resolved.status === 'unavailable') {
              step.outcome = 'skipped'
              step.reason = resolved.reason ?? 'unavailable'
            } else if (resolved.bundleEnabled === false) {
              step.outcome = 'skipped'
              step.reason = 'prerequisite'
            } else if (resolved.entryId === undefined) {
              step.outcome = 'skipped'
              step.reason = 'unaddressable'
            } else {
              failed = await this.runPluginStep(step, resolved.entryId, true)
            }
            this.publish(base, steps, false)
            if (failed) break
          }
        }
      } else {
        let failed = false
        const world = await this.readWorld()
        for (const step of steps) {
          if (step.role !== 'member' || step.target.kind !== 'row' || step.outcome !== 'pending') continue
          const resolved = resolveTarget(step.target, world)
          if (resolved.status === 'off') {
            step.outcome = 'unchanged'
          } else if (resolved.status === 'on' && resolved.entryId !== undefined) {
            failed = await this.runPluginStep(step, resolved.entryId, false)
          } else {
            step.outcome = 'skipped'
            step.reason = resolved.reason ?? 'unavailable'
          }
          this.publish(base, steps, false)
          if (failed) break
        }
        if (!failed) {
          for (const step of steps) {
            if (step.role !== 'member' || step.target.kind !== 'bundle' || step.outcome !== 'pending') continue
            failed = await this.runBundleStep(step, false)
            this.publish(base, steps, false)
            if (failed) break
          }
        }
      }
    } catch (error) {
      failure = messageOf(error)
    } finally {
      for (const step of steps) {
        if (step.outcome === 'pending') step.outcome = 'not-run'
      }
      this.publish(base, steps, true, failure)
    }
  }
}
