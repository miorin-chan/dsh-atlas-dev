import assert from 'node:assert/strict'
import { realpathSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { apply as applyHost } from '../index.js'
import { COLLECTIONS_ROUTE } from '../lib/collection-types.js'

function jsonResponse(payload: unknown, status = 200): Response {
  return {
    status,
    async json() { return payload },
  } as unknown as Response
}

test('host route opens profile storage, serves snapshots and mutations, and closes the domain on dispose', async t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'dsh-atlas-dev-collections-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const routes = new Map<string, { fetch: (request: Request) => Promise<Response> }>()
  const cleanups: Array<() => void | Promise<void>> = []
  const records = new Map<string, Record<string, unknown>>()
  let openedSpec: Record<string, unknown> | undefined
  let closed = false
  let bundleEnabled = false
  let pluginEnabled = false
  const calls: string[] = []

  const plugin = (entryId: string) => ({
    entryId,
    moduleName: '@scope/demo',
    enabled: pluginEnabled,
    fiberPhase: 'active',
    patchId: 'demo-row',
  })
  const manager = {
    async listBundles() {
      return [{
        name: '@scope/demo',
        official: false,
        availability: 'profile',
        version: '1.0.0',
        enabled: bundleEnabled,
        installed: true,
        optional: false,
        removable: true,
        rows: [{
          rowId: 'demo-row',
          moduleName: '@scope/demo',
          ...(bundleEnabled ? { entryId: '@scope/demo#demo-row' } : {}),
        }],
        overrides: [],
      }]
    },
    async listPlugins() {
      return bundleEnabled ? [plugin('@scope/demo#demo-row')] : []
    },
    async setBundleEnabled(name: string, enabled: boolean) {
      calls.push(`bundle:${name}:${String(enabled)}`)
      bundleEnabled = enabled
      return { changed: true, application: 'applied', stage: 'enable', target: name, enabled }
    },
    async setPluginEnabled(entryId: string, enabled: boolean) {
      calls.push(`plugin:${entryId}:${String(enabled)}`)
      pluginEnabled = enabled
      return { changed: true, application: 'applied', stage: 'enable', target: entryId, enabled }
    },
    async inspect() { throw new Error('unused') },
    async installBundle() { throw new Error('unused') },
    async removeBundle() { throw new Error('unused') },
  }

  applyHost({
    inject(deps: string[], callback: (scope: Record<string, unknown>) => void) {
      if (deps.includes('connection')) {
        callback({
          profileContext: { dir: root },
          pluginManager: manager,
          connection: {
            fetch: {
              register(entry: { path: string; fetch: (request: Request) => Promise<Response> }) {
                routes.set(entry.path, entry)
                return () => { routes.delete(entry.path) }
              },
            },
          },
          effect(fn: () => (() => void) | Promise<() => void>) {
            const result = fn()
            if (typeof result === 'function') {
              cleanups.push(async () => { await result() })
            }
          },
        })
      } else if (deps.includes('storageDomain')) {
        callback({
          pluginManager: manager,
          storageDomain: {
            async open(spec: Record<string, unknown>) {
              openedSpec = spec
              const table = {
                get: (key: string) => records.get(key),
                entries: () => records.entries(),
                put: async (key: string, value: Record<string, unknown>) => { records.set(key, value) },
                delete: async (key: string) => records.delete(key),
              }
              return {
                table: (name: string) => {
                  assert.equal(name, 'collections')
                  return table
                },
                close: async () => { closed = true },
              }
            },
          },
          effect(fn: () => (() => void) | Promise<() => void>) {
            const result = fn()
            if (typeof result === 'function') {
              cleanups.push(async () => { await result() })
            }
          },
        })
      }
    },
  } as never, { localWorkspaceDir: { get: () => '' } } as never)

  const route = routes.get(COLLECTIONS_ROUTE)
  assert.ok(route, 'collections route registered')
  const post = async (body: unknown) => {
    const response = await route.fetch(new Request(`http://127.0.0.1${COLLECTIONS_ROUTE}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }))
    return { status: response.status, json: await response.json() as Record<string, any> }
  }

  const initial = await post({ action: 'snapshot' })
  assert.equal(initial.status, 200)
  assert.equal(initial.json.ok, true)
  assert.equal(initial.json.value.available, true)
  assert.deepEqual(initial.json.value.collections, [])
  assert.equal(openedSpec?.name, 'atlas_dev_collections')
  assert.equal(openedSpec?.version, 1)
  assert.equal(openedSpec?.layout, 'per-record')
  const valueSchema = (openedSpec?.tables as Record<string, { valueSchema: { safeParse(value: unknown): { success: boolean } } }>)
    .collections.valueSchema
  assert.equal(valueSchema.safeParse({ id: 'bad' }).success, false)

  const hidden = { kind: 'row', packageName: '@deepseek-ai/dsh-desktop-host', rowId: 'remote-config' }
  const legacy = { id: '00000000-0000-4000-8000-000000000001', name: 'Legacy', revision: 1, createdAt: 1, members: [hidden] }
  assert.equal(valueSchema.safeParse(legacy).success, true)
  const rejected = await post({ action: 'save', name: 'New', members: [hidden] })
  assert.equal(rejected.status, 400)
  assert.equal(rejected.json.error, 'invalid-request')
  assert.equal(records.size, 0)
  records.set(legacy.id, legacy)
  const renamed = await post({ action: 'save', id: legacy.id, expectedRevision: 1, name: 'Renamed', members: [hidden] })
  assert.equal(renamed.status, 200)
  assert.deepEqual(renamed.json.value.collections[0].members, [{ target: hidden, status: 'blocked', reason: 'hidden' }])
  assert.deepEqual(records.get(legacy.id), { ...legacy, name: 'Renamed', revision: 2 })
  assert.deepEqual(calls, [])
  records.delete(legacy.id)

  const saved = await post({
    action: 'save',
    name: 'Demo',
    members: [
      { kind: 'bundle', packageName: '@scope/demo' },
    ],
  })
  assert.equal(saved.status, 200)
  assert.equal(saved.json.value.collections.length, 1)
  const collection = saved.json.value.collections[0]
  assert.equal(collection.name, 'Demo')
  assert.equal(collection.state, 'off')
  assert.equal(records.size, 1)

  const started = await post({ action: 'toggle', id: collection.id, command: 'on' })
  assert.equal(started.status, 200)
  assert.equal(started.json.value.collectionId, collection.id)
  let finalOperation: Record<string, any> | undefined
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const operation = await post({ action: 'operation' })
    if (operation.json.ok && operation.json.value?.state === 'done') {
      finalOperation = operation.json.value
      break
    }
    await new Promise(resolve => setTimeout(resolve, 1))
  }
  assert.equal(finalOperation?.failed, false)
  assert.deepEqual(finalOperation?.results.map((result: { outcome: string }) => result.outcome), ['applied'])
  assert.deepEqual(calls, ['bundle:@scope/demo:true'])

  const staleDelete = await post({ action: 'delete', id: collection.id, expectedRevision: 9 })
  assert.equal(staleDelete.status, 409)
  assert.equal(staleDelete.json.error, 'conflict')
  const deleted = await post({ action: 'delete', id: collection.id, expectedRevision: 1 })
  assert.equal(deleted.status, 200)
  assert.equal(records.size, 0)

  const badType = await route.fetch(new Request(`http://127.0.0.1${COLLECTIONS_ROUTE}`, {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: '{}',
  }))
  assert.equal(badType.status, 415)
  const badJson = await route.fetch(new Request(`http://127.0.0.1${COLLECTIONS_ROUTE}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{',
  }))
  assert.equal(badJson.status, 400)

  for (const cleanup of cleanups) await cleanup()
  assert.equal(closed, true)
})
