import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { HIDDEN_BUNDLES } from '@deepseek-ai/dsh-official-bundles'
import { CollectionService } from '../lib/collection-service.js'
import {
  COLLECTION_MEMBER_LIMIT,
  CollectionError,
  assertCollectionMembers,
  normalizeCollectionName,
  parseCollectionsRequest,
  targetKey,
  type CollectionStore,
  type CollectionTarget,
  type PluginCollection,
} from '../lib/collection-types.js'
import { PACKAGE } from '../lib/local-dev-types.js'
import { OperationGate } from '../lib/operation-gate.js'

type FixtureRow = {
  readonly rowId: string
  readonly moduleName: string
  readonly enabled?: boolean
  readonly readOnlyReason?: 'management-required' | 'unaddressable'
}

type FixtureBundle = {
  readonly name: string
  enabled: boolean
  readonly readOnlyReason?: 'management-required' | 'unaddressable'
  readonly rows: readonly FixtureRow[]
}

class MemoryCollectionStore implements CollectionStore {
  readonly records = new Map<string, PluginCollection>()
  writes = 0

  async all(): Promise<readonly PluginCollection[]> {
    return [...this.records.values()].map(record => ({ ...record, members: [...record.members] }))
  }

  async get(id: string): Promise<PluginCollection | undefined> {
    return this.records.get(id)
  }

  async put(collection: PluginCollection): Promise<void> {
    this.writes += 1
    this.records.set(collection.id, collection)
  }

  async delete(id: string): Promise<boolean> {
    this.writes += 1
    return this.records.delete(id)
  }
}

class FixtureManager {
  readonly bundles: FixtureBundle[]
  readonly rowStates = new Map<string, boolean>()
  readonly calls: string[] = []
  readonly failures = new Set<string>()
  readonly overrides = new Set<string>()
  readonly restarts = new Set<string>()

  constructor(bundles: FixtureBundle[]) {
    this.bundles = bundles
    for (const bundle of bundles) {
      for (const row of bundle.rows) {
        this.rowStates.set(entryIdOf(bundle.name, row.rowId), row.enabled ?? true)
      }
    }
  }

  private key(target: string): string {
    return target
  }

  async listBundles() {
    return this.bundles.map(bundle => ({
      name: bundle.name,
      official: false,
      availability: 'profile',
      version: '1.0.0',
      enabled: bundle.enabled,
      installed: true,
      optional: false,
      removable: true,
      ...(bundle.readOnlyReason !== undefined ? { readOnlyReason: bundle.readOnlyReason } : {}),
      rows: bundle.rows.map(row => ({
        rowId: row.rowId,
        moduleName: row.moduleName,
        ...(bundle.enabled ? { entryId: entryIdOf(bundle.name, row.rowId) } : {}),
      })),
      overrides: [],
    }))
  }

  async listPlugins() {
    const plugins = []
    for (const bundle of this.bundles) {
      if (!bundle.enabled) continue
      for (const row of bundle.rows) {
        const entryId = entryIdOf(bundle.name, row.rowId)
        plugins.push({
          entryId,
          moduleName: row.moduleName,
          enabled: this.rowStates.get(entryId) ?? true,
          fiberPhase: 'active',
          ...(row.readOnlyReason !== undefined
            ? { readOnlyReason: row.readOnlyReason }
            : { patchId: row.rowId }),
        })
      }
    }
    return plugins
  }

  async setBundleEnabled(name: string, enabled: boolean) {
    const key = this.key(`bundle:${name}`)
    this.calls.push(`${key}:${String(enabled)}`)
    const bundle = this.bundles.find(candidate => candidate.name === name)
    if (bundle === undefined) throw new Error(`missing bundle ${name}`)
    if (this.failures.has(key)) {
      return { changed: false, application: 'failed', stage: 'enable', target: name, error: { code: 'operation-error', diagnostic: 'simulated failure' } }
    }
    if (this.overrides.has(key)) {
      return { changed: false, application: 'overridden', stage: 'enable', target: name }
    }
    bundle.enabled = enabled
    if (this.restarts.has(key)) {
      return { changed: true, application: 'restart-required', restartReason: 'no-hmr', stage: 'enable', target: name, enabled }
    }
    return { changed: true, application: 'applied', stage: 'enable', target: name, enabled }
  }

  async setPluginEnabled(entryId: string, enabled: boolean) {
    const key = this.key(`plugin:${entryId}`)
    this.calls.push(`${key}:${String(enabled)}`)
    if (this.failures.has(key)) {
      return { changed: false, application: 'failed', stage: 'enable', target: entryId, error: { code: 'operation-error', diagnostic: 'simulated failure' } }
    }
    if (this.overrides.has(key)) {
      return { changed: false, application: 'overridden', stage: 'enable', target: entryId }
    }
    this.rowStates.set(entryId, enabled)
    if (this.restarts.has(key)) {
      return { changed: true, application: 'restart-required', restartReason: 'no-hmr', stage: 'enable', target: entryId, enabled }
    }
    return { changed: true, application: 'applied', stage: 'enable', target: entryId, enabled }
  }
}

function entryIdOf(packageName: string, rowId: string): string {
  return `${packageName}#${rowId}`
}

function memoryStore(): MemoryCollectionStore {
  return new MemoryCollectionStore()
}

function controller(collectionStore: CollectionStore, bundles: FixtureBundle[], gate = new OperationGate()) {
  const manager = new FixtureManager(bundles)
  let sequence = 0
  const nextId = () => {
    sequence += 1
    return `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`
  }
  const service = new CollectionService({
    manager,
    store: collectionStore,
    gate,
    now: () => 1_700_000_000_000 + sequence,
    newId: nextId,
  })
  return { service, manager, gate }
}

function collectionWith(id: string, members: readonly CollectionTarget[], name = 'Demo'): PluginCollection {
  return { id, name, members, revision: 1, createdAt: 1 }
}

async function waitForDone(service: CollectionService) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const operation = await service.currentOperation()
    if (operation?.state === 'done') return operation
    await new Promise(resolve => setTimeout(resolve, 1))
  }
  throw new Error('collection operation did not finish')
}

const FIXED_BUNDLE_ID = '11111111-1111-4111-8111-111111111111'

test('collection records validate names, members, mixed granularity and request shapes', () => {
  assert.equal(normalizeCollectionName('  Frontend  '), 'Frontend')
  assert.throws(() => normalizeCollectionName('   '), CollectionError)
  assert.throws(() => normalizeCollectionName('a\nb'), CollectionError)
  assert.throws(() => normalizeCollectionName('x'.repeat(81)), CollectionError)

  const bundleTarget: CollectionTarget = { kind: 'bundle', packageName: '@scope/a' }
  const rowTarget: CollectionTarget = { kind: 'row', packageName: '@scope/a', rowId: 'row' }
  assert.equal(targetKey(bundleTarget), 'bundle:@scope/a')
  assert.equal(targetKey(rowTarget), 'row:@scope/a#row')
  assert.throws(() => assertCollectionMembers([]), CollectionError)
  assert.throws(() => assertCollectionMembers([bundleTarget, bundleTarget]), CollectionError)
  assert.throws(() => assertCollectionMembers([bundleTarget, rowTarget]), CollectionError)
  assert.throws(
    () => assertCollectionMembers(Array.from({ length: COLLECTION_MEMBER_LIMIT + 1 }, (_, index) => ({
      kind: 'bundle' as const,
      packageName: `@scope/p${index}`,
    }))),
    CollectionError,
  )

  assert.deepEqual(
    parseCollectionsRequest({
      action: 'save',
      name: ' Demo ',
      members: [bundleTarget, { kind: 'row', packageName: '@scope/b', rowId: 'one' }],
    }),
    {
      action: 'save',
      name: 'Demo',
      members: [bundleTarget, { kind: 'row', packageName: '@scope/b', rowId: 'one' }],
    },
  )
  assert.deepEqual(
    parseCollectionsRequest({ action: 'toggle', id: FIXED_BUNDLE_ID, command: 'on' }),
    { action: 'toggle', id: FIXED_BUNDLE_ID, command: 'on' },
  )
  assert.deepEqual(
    parseCollectionsRequest({ action: 'delete', id: FIXED_BUNDLE_ID, expectedRevision: 2 }),
    { action: 'delete', id: FIXED_BUNDLE_ID, expectedRevision: 2 },
  )
  for (const bad of [
    null,
    { action: 'toggle', id: FIXED_BUNDLE_ID, command: 'sideways' },
    { action: 'toggle', id: 'not-an-id', command: 'on' },
    { action: 'save', name: 'Demo', members: [] },
    { action: 'save', name: 'Demo', members: [bundleTarget, rowTarget] },
    { action: 'delete', id: FIXED_BUNDLE_ID, expectedRevision: 0 },
    { action: 'save', name: 'Demo', members: [{ kind: 'row', packageName: '@scope/a' }] },
  ]) {
    assert.throws(() => parseCollectionsRequest(bad), CollectionError, JSON.stringify(bad))
  }
})

test('derives collection state from live DSH bundles and rows, including unavailable and blocked members', async () => {
  const collectionStore = memoryStore()
  const collection = collectionWith(FIXED_BUNDLE_ID, [
    { kind: 'bundle', packageName: '@scope/bundle-on' },
    { kind: 'bundle', packageName: '@scope/bundle-off' },
    { kind: 'row', packageName: '@scope/bundle-on', rowId: 'keep-on' },
    { kind: 'row', packageName: '@scope/bundle-off', rowId: 'below-off-bundle' },
    { kind: 'bundle', packageName: PACKAGE },
    { kind: 'row', packageName: '@scope/bundle-on', rowId: 'missing-row' },
    { kind: 'bundle', packageName: '@scope/readonly' },
  ])
  await collectionStore.put(collection)
  const { service } = controller(collectionStore, [
    {
      name: '@scope/bundle-on',
      enabled: true,
      rows: [
        { rowId: 'keep-on', moduleName: '@scope/one', enabled: true },
        { rowId: 'readonly-row', moduleName: '@scope/two', readOnlyReason: 'unaddressable' },
      ],
    },
    {
      name: '@scope/bundle-off',
      enabled: false,
      rows: [{ rowId: 'below-off-bundle', moduleName: '@scope/three', enabled: true }],
    },
    {
      name: '@scope/readonly',
      enabled: false,
      readOnlyReason: 'management-required',
      rows: [],
    },
  ])

  const snapshot = await service.snapshot()
  const view = snapshot.collections.find(item => item.id === FIXED_BUNDLE_ID)!
  assert.equal(view.state, 'mixed')
  assert.equal(view.onCount, 2)
  assert.equal(view.offCount, 2)
  assert.equal(view.unavailableCount, 1)
  assert.equal(view.blockedCount, 2)
  const statusOf = (kind: string, packageName: string, rowId?: string) =>
    view.members.find(member => member.target.kind === kind
      && member.target.packageName === packageName
      && (member.target.kind === 'bundle' || member.target.rowId === rowId))
  assert.equal(statusOf('bundle', '@scope/bundle-on')?.status, 'on')
  assert.equal(statusOf('bundle', '@scope/bundle-off')?.status, 'off')
  assert.equal(statusOf('row', '@scope/bundle-off', 'below-off-bundle')?.status, 'off')
  assert.equal(statusOf('bundle', PACKAGE)?.reason, 'self')
  assert.equal(statusOf('row', '@scope/bundle-on', 'missing-row')?.status, 'unavailable')
  assert.equal(statusOf('bundle', '@scope/readonly')?.reason, 'management-required')

  assert.equal(snapshot.catalog.some(bundle => bundle.packageName === PACKAGE), false)
  const onBundle = snapshot.catalog.find(bundle => bundle.packageName === '@scope/bundle-on')!
  assert.equal(onBundle.enabled, true)
  assert.equal(onBundle.rows.find(row => row.rowId === 'readonly-row')?.blocked, 'unaddressable')
  const offBundle = snapshot.catalog.find(bundle => bundle.packageName === '@scope/bundle-off')!
  assert.equal(offBundle.enabled, false)
  assert.equal(offBundle.rows[0]?.blocked, undefined)
})

test('collection choices exclude every DSH hidden bundle and row by owning package, even without read-only flags', async () => {
  const store = memoryStore()
  const desktop = '@deepseek-ai/dsh-desktop-host'
  const row = { rowId: 'remote-config', moduleName: '@deepseek-ai/dsh-remote-config' }
  const visible = `${desktop}-tools`
  assert.ok(HIDDEN_BUNDLES.has(desktop))
  const { service, manager, gate } = controller(store, [
    ...[...HIDDEN_BUNDLES].map(name => ({ name, enabled: name === desktop, rows: [row] })),
    { name: visible, enabled: true, rows: [row] },
  ])
  const snapshot = await service.snapshot()
  assert.deepEqual(snapshot.catalog, [{ packageName: visible, enabled: true, rows: [row] }])
  const ordinary = { kind: 'row', packageName: visible, rowId: row.rowId } as const
  const saved = await service.saveCollection({ name: 'Public', members: [ordinary] })
  const { id, revision } = saved.collections[0]!
  for (const target of [
    { kind: 'bundle', packageName: desktop },
    { kind: 'row', packageName: desktop, rowId: row.rowId },
  ] as const) {
    for (const input of [{}, { id, expectedRevision: revision }]) {
      await assert.rejects(service.saveCollection({ ...input, name: 'Bad', members: [ordinary, target] }),
        (error: unknown) => error instanceof CollectionError && error.code === 'invalid-request' && /hidden/.test(error.message))
      assert.equal(gate.busy, false)
    }
  }
  assert.equal(store.writes, 1)
  assert.deepEqual(store.records.get(id)?.members, [ordinary])
  assert.deepEqual(manager.calls, [])
})

test('legacy hidden members keep their positions and never become toggle targets or prerequisites', async () => {
  const store = memoryStore()
  const whole = { kind: 'bundle', packageName: '@deepseek-ai/dsh-base' } as const
  const child = { kind: 'row', packageName: '@deepseek-ai/dsh-desktop-host', rowId: 'remote-config' } as const
  const active = { kind: 'row', packageName: '@deepseek-ai/dsh-web-app', rowId: 'live' } as const
  const ordinary = { kind: 'bundle', packageName: '@scope/visible' } as const
  const legacy = collectionWith(FIXED_BUNDLE_ID, [whole, ordinary, child, active])
  store.records.set(legacy.id, legacy)
  const { service, manager } = controller(store, [
    { name: whole.packageName, enabled: true, rows: [] },
    { name: child.packageName, enabled: false, rows: [{ rowId: child.rowId, moduleName: '@deepseek-ai/dsh-remote-config' }] },
    { name: active.packageName, enabled: true, rows: [{ rowId: active.rowId, moduleName: 'live' }] },
    { name: ordinary.packageName, enabled: false, rows: [] },
  ])
  const view = (await service.snapshot()).collections[0]!
  assert.equal(view.state, 'off')
  assert.equal(view.blockedCount, 3)
  assert.equal(view.offCount, 1)
  assert.deepEqual(view.members.filter(item => item.reason === 'hidden').map(item => item.target), [whole, child, active])
  for (const command of ['on', 'off'] as const) {
    await service.startToggle(legacy.id, command)
    const operation = await waitForDone(service)
    assert.deepEqual(operation.results.map(item => [item.role, item.outcome, item.reason]), [
      ['member', 'skipped', 'hidden'], ['member', 'applied', undefined],
      ['member', 'skipped', 'hidden'], ['member', 'skipped', 'hidden'],
    ])
  }
  assert.deepEqual(manager.calls, ['bundle:@scope/visible:true', 'bundle:@scope/visible:false'])
  assert.equal(store.writes, 0)

  const edit = { id: legacy.id, name: 'Renamed', expectedRevision: legacy.revision }
  await assert.rejects(service.saveCollection({ ...edit, members: [{ ...child, rowId: 'other' }] }), { code: 'invalid-request' })
  await assert.rejects(service.saveCollection({ ...edit, members: Array.from({ length: COLLECTION_MEMBER_LIMIT }, (_, i) =>
    ({ kind: 'bundle', packageName: `@scope/p${i}` } as const)) }), { code: 'invalid-request' })
  assert.equal(store.writes, 0)
  await service.saveCollection({ ...edit, members: [ordinary] })
  assert.deepEqual(store.records.get(legacy.id), { ...legacy, name: edit.name, revision: 2 })
  const onlyHidden = [whole, child, active]
  const result = await service.saveCollection({ ...edit, expectedRevision: 2, members: onlyHidden })
  assert.deepEqual(store.records.get(legacy.id)?.members, onlyHidden)
  assert.equal(result.collections[0]?.state, 'empty')
  assert.equal(result.collections[0]?.blockedCount, 3)
  assert.equal(manager.calls.length, 2)
})

test('saves, renames and deletes collections with revision checks', async () => {
  const collectionStore = memoryStore()
  const { service } = controller(collectionStore, [])
  const first = await service.saveCollection({
    name: ' First ',
    members: [{ kind: 'bundle', packageName: '@scope/a' }],
  })
  assert.equal(first.collections.length, 1)
  const saved = first.collections[0]!
  assert.equal(saved.name, 'First')
  assert.equal(saved.revision, 1)
  assert.equal(saved.createdAt > 0, true)

  const savedAgain = await service.saveCollection({
    id: saved.id,
    name: 'Second',
    members: [{ kind: 'row', packageName: '@scope/a', rowId: 'one' }],
    expectedRevision: 1,
  })
  assert.equal(savedAgain.collections[0]?.name, 'Second')
  assert.equal(savedAgain.collections[0]?.revision, 2)
  assert.deepEqual(savedAgain.collections[0]?.members[0]?.target, { kind: 'row', packageName: '@scope/a', rowId: 'one' })
  await assert.rejects(
    () => service.saveCollection({
      id: saved.id,
      name: 'Stale',
      members: [{ kind: 'row', packageName: '@scope/a', rowId: 'one' }],
      expectedRevision: 1,
    }),
    (error: unknown) => error instanceof CollectionError && error.code === 'conflict',
  )
  await assert.rejects(
    () => service.saveCollection({
      name: 'Bad',
      members: [],
    }),
    (error: unknown) => error instanceof CollectionError && error.code === 'invalid-request',
  )
  assert.equal(collectionStore.records.size, 1)

  await assert.rejects(
    () => service.deleteCollection(saved.id, 1),
    (error: unknown) => error instanceof CollectionError && error.code === 'conflict',
  )
  const deleted = await service.deleteCollection(saved.id, 2)
  assert.equal(deleted.collections.length, 0)
  assert.equal(collectionStore.records.size, 0)
})

test('turning a collection on enables prerequisite bundles first and only changes listed rows', async () => {
  const collectionStore = memoryStore()
  const collection = collectionWith('22222222-2222-4222-8222-222222222222', [
    { kind: 'bundle', packageName: '@scope/target-bundle' },
    { kind: 'row', packageName: '@scope/aggregate', rowId: 'wanted' },
    { kind: 'row', packageName: '@scope/standalone', rowId: 'solo' },
  ])
  await collectionStore.put(collection)
  const { service, manager } = controller(collectionStore, [
    { name: '@scope/aggregate', enabled: false, rows: [
      { rowId: 'wanted', moduleName: '@scope/wanted', enabled: false },
      { rowId: 'sibling', moduleName: '@scope/sibling', enabled: false },
    ] },
    { name: '@scope/target-bundle', enabled: false, rows: [] },
    { name: '@scope/standalone', enabled: true, rows: [
      { rowId: 'solo', moduleName: '@scope/solo', enabled: false },
    ] },
  ])

  await service.startToggle(collection.id, 'on')
  const operation = await waitForDone(service)
  assert.equal(operation.failed, false)
  assert.deepEqual(manager.calls, [
    'bundle:@scope/aggregate:true',
    'bundle:@scope/target-bundle:true',
    'plugin:@scope/aggregate#wanted:true',
    'plugin:@scope/standalone#solo:true',
  ])
  assert.equal(manager.rowStates.get('@scope/aggregate#wanted'), true)
  assert.equal(manager.rowStates.get('@scope/aggregate#sibling'), false)
  assert.equal(manager.rowStates.get('@scope/standalone#solo'), true)
  assert.deepEqual(
    operation.results.map(result => [result.role, result.target.kind, result.target.packageName, result.outcome]),
    [
      ['prerequisite', 'bundle', '@scope/aggregate', 'applied'],
      ['member', 'bundle', '@scope/target-bundle', 'applied'],
      ['member', 'row', '@scope/aggregate', 'applied'],
      ['member', 'row', '@scope/standalone', 'applied'],
    ],
  )
  const snapshot = await service.snapshot()
  assert.equal(snapshot.collections[0]?.state, 'on')
})

test('turning a collection off disables listed rows before bundle targets and leaves prerequisites selected', async () => {
  const collectionStore = memoryStore()
  const collection = collectionWith('33333333-3333-4333-8333-333333333333', [
    { kind: 'bundle', packageName: '@scope/whole' },
    { kind: 'row', packageName: '@scope/parent', rowId: 'wanted' },
  ])
  await collectionStore.put(collection)
  const { service, manager } = controller(collectionStore, [
    { name: '@scope/whole', enabled: true, rows: [] },
    { name: '@scope/parent', enabled: true, rows: [
      { rowId: 'wanted', moduleName: '@scope/wanted', enabled: true },
      { rowId: 'sibling', moduleName: '@scope/sibling', enabled: true },
    ] },
  ])

  await service.startToggle(collection.id, 'off')
  const operation = await waitForDone(service)
  assert.equal(operation.failed, false)
  assert.deepEqual(manager.calls, [
    'plugin:@scope/parent#wanted:false',
    'bundle:@scope/whole:false',
  ])
  assert.equal(manager.rowStates.get('@scope/parent#wanted'), false)
  assert.equal(manager.rowStates.get('@scope/parent#sibling'), true)
  const parent = manager.bundles.find(bundle => bundle.name === '@scope/parent')!
  assert.equal(parent.enabled, true)
  const whole = manager.bundles.find(bundle => bundle.name === '@scope/whole')!
  assert.equal(whole.enabled, false)
  const snapshot = await service.snapshot()
  assert.equal(snapshot.collections[0]?.state, 'off')
})

test('overlapping collections share live state and the later toggle wins', async () => {
  const collectionStore = memoryStore()
  await collectionStore.put(collectionWith('44444444-4444-4444-8444-444444444444', [
    { kind: 'bundle', packageName: '@scope/shared' },
    { kind: 'bundle', packageName: '@scope/a' },
  ], 'A'))
  await collectionStore.put(collectionWith('55555555-5555-4555-8555-555555555555', [
    { kind: 'bundle', packageName: '@scope/shared' },
    { kind: 'bundle', packageName: '@scope/b' },
  ], 'B'))
  const { service, manager } = controller(collectionStore, [
    { name: '@scope/shared', enabled: false, rows: [] },
    { name: '@scope/a', enabled: false, rows: [] },
    { name: '@scope/b', enabled: false, rows: [] },
  ])

  await service.startToggle('44444444-4444-4444-8444-444444444444', 'on')
  await waitForDone(service)
  let snapshot = await service.snapshot()
  assert.equal(snapshot.collections.find(item => item.name === 'A')?.state, 'on')
  assert.equal(snapshot.collections.find(item => item.name === 'B')?.state, 'mixed')

  await service.startToggle('55555555-5555-4555-8555-555555555555', 'off')
  const operation = await waitForDone(service)
  assert.deepEqual(operation.results.map(result => result.outcome), ['applied', 'unchanged'])
  assert.equal(manager.bundles.find(bundle => bundle.name === '@scope/shared')?.enabled, false)
  assert.equal(manager.bundles.find(bundle => bundle.name === '@scope/a')?.enabled, true)
  snapshot = await service.snapshot()
  assert.equal(snapshot.collections.find(item => item.name === 'A')?.state, 'mixed')
  assert.equal(snapshot.collections.find(item => item.name === 'B')?.state, 'off')
})

test('partial failure keeps applied steps, marks the rest not run, and retry only resumes unfinished work', async () => {
  const collectionStore = memoryStore()
  const collection = collectionWith('66666666-6666-4666-8666-666666666666', [
    { kind: 'bundle', packageName: '@scope/first' },
    { kind: 'bundle', packageName: '@scope/second' },
    { kind: 'row', packageName: '@scope/third', rowId: 'solo' },
  ])
  await collectionStore.put(collection)
  const { service, manager } = controller(collectionStore, [
    { name: '@scope/first', enabled: false, rows: [] },
    { name: '@scope/second', enabled: false, rows: [] },
    { name: '@scope/third', enabled: true, rows: [
      { rowId: 'solo', moduleName: '@scope/solo', enabled: false },
    ] },
  ])
  manager.failures.add('bundle:@scope/second')

  await service.startToggle(collection.id, 'on')
  const failed = await waitForDone(service)
  assert.equal(failed.failed, true)
  assert.deepEqual(
    failed.results.map(result => result.outcome),
    ['applied', 'failed', 'not-run'],
  )
  assert.equal(failed.results[1]?.errorCode, 'operation-error')
  assert.deepEqual(manager.calls, [
    'bundle:@scope/first:true',
    'bundle:@scope/second:true',
  ])
  assert.equal(manager.bundles.find(bundle => bundle.name === '@scope/first')?.enabled, true)
  assert.equal(manager.bundles.find(bundle => bundle.name === '@scope/second')?.enabled, false)
  assert.equal(manager.rowStates.get('@scope/third#solo'), false)

  manager.failures.clear()
  manager.calls.length = 0
  await service.startToggle(collection.id, 'on')
  const retried = await waitForDone(service)
  assert.equal(retried.failed, false)
  assert.deepEqual(retried.results.map(result => result.outcome), ['unchanged', 'applied', 'applied'])
  assert.deepEqual(manager.calls, [
    'bundle:@scope/second:true',
    'plugin:@scope/third#solo:true',
  ])
})

test('reports overridden and restart-required results separately from failures', async () => {
  const collectionStore = memoryStore()
  const collection = collectionWith('77777777-7777-4777-8777-777777777777', [
    { kind: 'bundle', packageName: '@scope/overridden' },
    { kind: 'bundle', packageName: '@scope/restart' },
  ])
  await collectionStore.put(collection)
  const { service, manager } = controller(collectionStore, [
    { name: '@scope/overridden', enabled: false, rows: [] },
    { name: '@scope/restart', enabled: false, rows: [] },
  ])
  manager.overrides.add('bundle:@scope/overridden')
  manager.restarts.add('bundle:@scope/restart')

  await service.startToggle(collection.id, 'on')
  const operation = await waitForDone(service)
  assert.equal(operation.failed, false)
  assert.deepEqual(operation.results.map(result => result.outcome), ['overridden', 'restart-required'])
  assert.equal(operation.results[1]?.restartReason, 'no-hmr')
  const snapshot = await service.snapshot()
  assert.equal(snapshot.collections[0]?.state, 'mixed')
})

test('blocks self, read-only and unknown targets with their reasons', async () => {
  const collectionStore = memoryStore()
  const collection = collectionWith('88888888-8888-4888-8888-888888888888', [
    { kind: 'bundle', packageName: PACKAGE },
    { kind: 'bundle', packageName: '@scope/readonly' },
    { kind: 'bundle', packageName: '@scope/missing' },
    { kind: 'row', packageName: '@scope/locked', rowId: 'locked-row' },
  ])
  await collectionStore.put(collection)
  const { service, manager } = controller(collectionStore, [
    { name: '@scope/readonly', enabled: false, readOnlyReason: 'management-required', rows: [] },
    { name: '@scope/locked', enabled: true, rows: [
      { rowId: 'locked-row', moduleName: '@scope/locked-row', readOnlyReason: 'unaddressable' },
    ] },
  ])

  await service.startToggle(collection.id, 'on')
  const operation = await waitForDone(service)
  assert.equal(operation.failed, false)
  assert.deepEqual(manager.calls, [])
  assert.deepEqual(
    operation.results.map(result => [result.outcome, result.reason]),
    [
      ['skipped', 'self'],
      ['skipped', 'management-required'],
      ['skipped', 'unavailable'],
      ['skipped', 'unaddressable'],
    ],
  )
  const snapshot = await service.snapshot()
  assert.equal(snapshot.collections[0]?.state, 'empty')
})

test('shares its write gate with other Atlas Dev operations and never starts two toggles at once', async () => {
  const collectionStore = memoryStore()
  const collection = collectionWith('99999999-9999-4999-8999-999999999999', [
    { kind: 'bundle', packageName: '@scope/slow' },
  ])
  await collectionStore.put(collection)
  const gate = new OperationGate()
  const bundles: FixtureBundle[] = [{ name: '@scope/slow', enabled: false, rows: [] }]
  const base = controller(collectionStore, bundles, gate)
  let release!: () => void
  let started!: () => void
  const waitStarted = new Promise<void>(resolve => { started = resolve })
  const hold = new Promise<void>(resolve => { release = resolve })
  const manager = {
    listBundles: () => base.manager.listBundles(),
    listPlugins: () => base.manager.listPlugins(),
    setPluginEnabled: (id: string, enabled: boolean) => base.manager.setPluginEnabled(id, enabled),
    async setBundleEnabled(name: string, enabled: boolean) {
      started()
      await hold
      return base.manager.setBundleEnabled(name, enabled)
    },
  }
  const service = new CollectionService({ manager, store: collectionStore, gate })

  await service.startToggle(collection.id, 'on')
  await waitStarted
  assert.equal(gate.busy, true)
  await assert.rejects(
    () => service.startToggle(collection.id, 'off'),
    (error: unknown) => error instanceof CollectionError && error.code === 'busy',
  )
  await assert.rejects(
    () => service.saveCollection({ name: 'Blocked', members: [{ kind: 'bundle', packageName: '@scope/a' }] }),
    (error: unknown) => error instanceof CollectionError && error.code === 'busy',
  )
  release()
  const operation = await waitForDone(service)
  assert.equal(operation.failed, false)
  assert.equal(gate.busy, false)
})

test('generated collection ids are UUIDs and deterministic clocks order collections by creation', async () => {
  const collectionStore = memoryStore()
  const gate = new OperationGate()
  let count = 0
  const service = new CollectionService({
    manager: new FixtureManager([]),
    store: collectionStore,
    gate,
    now: () => 20 - count,
    newId: randomUUID,
  })
  const first = await service.saveCollection({ name: 'First', members: [{ kind: 'bundle', packageName: '@scope/a' }] })
  count += 1
  const second = await service.saveCollection({ name: 'Second', members: [{ kind: 'bundle', packageName: '@scope/b' }] })
  assert.equal(first.collections[0]?.id.length, 36)
  assert.deepEqual(second.collections.map(collection => collection.name), ['Second', 'First'])
})
