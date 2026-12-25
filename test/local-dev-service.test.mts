import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { apply as applyHost } from '../index.js'
import { LocalDevService, type PluginManagerLike } from '../lib/local-dev-service.js'
import { LOCAL_DEV_ROUTE, LocalDevError, PACKAGE, parseLocalDevRequest } from '../lib/local-dev-types.js'
import { OperationGate } from '../lib/operation-gate.js'
import { readDshRuntimeVersion, resolveRegistryInstallSpec, resolveTargetVersion } from '../lib/registry-target.js'

function createBundleDir(dir: string, name: string, version: string, extra: {
  enginesDsh?: string
} = {}) {
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'index.js'), `export const name = ${JSON.stringify(name)}; export function apply() {}\n`)
  writeFileSync(join(dir, 'client.js'), `window.__ModuleLoader__.load({ id: ${JSON.stringify(name)}, factory: () => ({}) });\n`)
  writeFileSync(join(dir, 'cordis.patch.yml'), `- insert:\n    - id: ${name.split('/')[1]}\n      name: ${JSON.stringify(name)}\n`)
  writeFileSync(join(dir, 'package.json'), `${JSON.stringify({
    name,
    version,
    type: 'module',
    ...(extra.enginesDsh ? { engines: { dsh: extra.enginesDsh } } : {}),
    exports: { '.': './index.js', './client': './client.js' },
    dsh: {
      bundle: { patch: './cordis.patch.yml' },
      client: { platform: 'web', immediately: true },
    },
  }, null, 2)}\n`)
}

function createMemoryManager(profileDir: string, registryPackages: Map<string, string>) {
  const installed = new Map<string, {
    name: string
    version: string
    source: string
    enabled: boolean
    official: boolean
    removable: boolean
    update?: 'registry' | 'git'
  }>()
  const ops: string[] = []

  const installDirOf = (name: string) => join(profileDir, 'node_modules', ...name.split('/'))

  const manager: PluginManagerLike = {
    async listBundles() {
      return [...installed.values()].map(b => ({
        name: b.name,
        official: b.official,
        availability: 'profile' as const,
        version: b.version,
        enabled: b.enabled,
        installed: true,
        source: b.source,
        optional: false,
        removable: b.removable,
        ...(b.update ? { update: b.update } : {}),
        rows: [],
        overrides: [],
      }))
    },
    async inspect(spec: string, options?: unknown) {
      assert.deepEqual(options, {})
      if (spec.startsWith('link:')) {
        const dir = spec.slice(5)
        const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
        if (installed.has(pkg.name)) {
          return { status: 'refused', problem: 'already-installed', reason: `${pkg.name} is already installed` }
        }
        return { status: 'accepted', kind: 'path', name: pkg.name, version: pkg.version, bundle: true }
      }
      const at = spec.lastIndexOf('@')
      const name = at > 0 ? spec.slice(0, at) : spec
      if (installed.has(name)) {
        return { status: 'refused', problem: 'already-installed', reason: `${name} is already installed` }
      }
      const regDir = registryPackages.get(spec)
      if (!regDir) return { status: 'refused', problem: 'not-found', reason: `${spec} not found` }
      const pkg = JSON.parse(readFileSync(join(regDir, 'package.json'), 'utf8'))
      return { status: 'accepted', kind: 'registry', name: pkg.name, version: pkg.version, bundle: true }
    },
    async installBundle(spec, options) {
      ops.push(`install:${spec}:${options.enabled}`)
      if (spec.startsWith('link:')) {
        const dir = spec.slice(5)
        const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
        installed.set(pkg.name, {
          name: pkg.name,
          version: pkg.version,
          source: spec,
          enabled: options.enabled ?? false,
          official: false,
          removable: true,
        })
        return { application: 'applied', changed: true }
      }
      const regDir = registryPackages.get(spec)
      if (!regDir) return { application: 'failed', changed: false, error: { code: 'operation-error', diagnostic: 'missing registry fixture' } }
      const pkg = JSON.parse(readFileSync(join(regDir, 'package.json'), 'utf8'))
      const dest = installDirOf(pkg.name)
      rmSync(dest, { recursive: true, force: true })
      mkdirSync(join(dest, '..'), { recursive: true })
      cpSync(regDir, dest, { recursive: true })
      installed.set(pkg.name, {
        name: pkg.name,
        version: pkg.version,
        source: `${pkg.name}@${pkg.version}`,
        enabled: options.enabled ?? false,
        official: false,
        removable: true,
        update: 'registry',
      })
      return { application: 'applied', changed: true }
    },
    async removeBundle(name) {
      ops.push(`remove:${name}`)
      const prev = installed.get(name)
      installed.delete(name)
      if (prev && !prev.source.startsWith('link:')) {
        rmSync(installDirOf(name), { recursive: true, force: true })
      }
      return { application: 'applied', changed: true }
    },
  }

  return { manager, installed, ops }
}

test('validates local-dev IPC requests and rejects legacy or invalid inputs', () => {
  assert.deepEqual(parseLocalDevRequest({ action: 'overview' }), { action: 'overview' })
  assert.deepEqual(parseLocalDevRequest({ action: 'inspect', packageName: '@miorin/a' }), {
    action: 'inspect',
    packageName: '@miorin/a',
  })
  assert.deepEqual(parseLocalDevRequest({ action: 'uninstall', packageName: '@miorin/a', mode: 'npm' }), {
    action: 'uninstall',
    packageName: '@miorin/a',
  })
  assert.deepEqual(parseLocalDevRequest({ action: 'switch', packageName: 'alpha', mode: 'local' }), {
    action: 'switch',
    packageName: 'alpha',
    mode: 'local',
  })
  assert.deepEqual(parseLocalDevRequest({ action: 'switch', packageName: '@miorin/a', mode: 'npm' }), {
    action: 'switch',
    packageName: '@miorin/a',
    mode: 'npm',
  })
  for (const invalid of [
    null,
    [],
    {},
    { action: 'prepare-local', packageName: '@miorin/a' },
    { action: 'switch', packageName: '../evil', mode: 'local' },
    { action: 'switch', packageName: 'alpha', mode: 'baseline' },
    { action: 'switch-member', packageName: '@miorin/agg', memberName: '@miorin/sub', mode: 'local' },
    { action: 'uninstall' },
    { action: 'uninstall', packageName: '../evil' },
    { action: 'set-self-mode', packageName: 'alpha', mode: 'local' },
    { action: 'set-members-mode', packageName: 'alpha', mode: 'bundled' },
    { action: 'reset-drift', packageName: '@miorin/a' },
    { action: 'unknown', packageName: 'alpha' },
  ]) {
    assert.throws(
      () => parseLocalDevRequest(invalid),
      (err: unknown) => err instanceof LocalDevError && err.code === 'invalid-request',
    )
  }
})

test('switches standalone bundles including @miorin/dsh-atlas-profile while protecting only @miorin/dsh-atlas-dev', async t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'atlas-dev-single-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))

  const profileDir = join(root, 'profile')
  mkdirSync(profileDir, { recursive: true })
  let workspaceDir = join(root, 'workspace')

  const profilePkg = '@miorin/dsh-atlas-profile'
  const regAtlasOld = join(root, 'reg', 'atlas@0.2.0')
  const regAtlasLatest = join(root, 'reg', 'atlas@0.2.1')
  createBundleDir(regAtlasOld, profilePkg, '0.2.0')
  createBundleDir(regAtlasLatest, profilePkg, '0.2.1')
  createBundleDir(join(workspaceDir, 'dsh-atlas-profile'), profilePkg, '0.2.2')

  const regSingleOld = join(root, 'reg', 'single@0.1.0')
  const regSingleLatest = join(root, 'reg', 'single@0.3.0')
  createBundleDir(regSingleOld, '@miorin/dsh-single', '0.1.0')
  createBundleDir(regSingleLatest, '@miorin/dsh-single', '0.3.0')
  createBundleDir(join(workspaceDir, 'dsh-single'), '@miorin/dsh-single', '0.2.0')

  const registry = new Map([
    [`${profilePkg}@0.2.0`, regAtlasOld],
    [profilePkg, regAtlasLatest],
    ['@miorin/dsh-single@0.1.0', regSingleOld],
    ['@miorin/dsh-single', regSingleLatest],
  ])
  const { manager, installed } = createMemoryManager(profileDir, registry)
  await manager.installBundle(`${profilePkg}@0.2.0`, { enabled: true })
  await manager.installBundle('@miorin/dsh-single@0.1.0', { enabled: true })
  installed.set(PACKAGE, {
    name: PACKAGE, version: '0.1.0', source: `link:${workspaceDir}/dsh-atlas-dev`, enabled: true, official: false, removable: true,
  })
  installed.set('@deepseek-ai/dsh-base', {
    name: '@deepseek-ai/dsh-base', version: '0.2.2', source: '@deepseek-ai/dsh-base', enabled: true, official: true, removable: false, update: 'registry',
  })
  installed.set('@miorin/git-plugin', {
    name: '@miorin/git-plugin', version: '0.1.0', source: 'git+https://example.com/repo.git#abc', enabled: true, official: false, removable: true, update: 'git',
  })

  const service = new LocalDevService({
    manager,
    profileDir,
    getWorkspaceDir: () => workspaceDir,
  })

  // overview lists bundles in alphabetical order, excluding self (@miorin/dsh-atlas-dev) and official bundles.
  const ov = await service.overview()
  assert.deepEqual(
    ov.bundles.map(item => item.packageName),
    [profilePkg, '@miorin/dsh-single', '@miorin/git-plugin'],
  )

  // Protects only self (@miorin/dsh-atlas-dev).
  const selfStatus = await service.inspectBundle(PACKAGE)
  assert.equal(selfStatus.manageable, false)
  assert.equal(selfStatus.unmanageableReason, 'self')
  await assert.rejects(
    () => service.switchSource(PACKAGE, 'local'),
    (err: unknown) => err instanceof LocalDevError && err.code === 'protected',
  )

  // Rejects unsupported git source.
  await assert.rejects(
    () => service.switchSource('@miorin/git-plugin', 'local'),
    (err: unknown) => err instanceof LocalDevError && err.code === 'not-manageable',
  )

  // Switches @miorin/dsh-atlas-profile from npm -> local -> npm cleanly!
  const atlasLocal = await service.switchSource(profilePkg, 'local')
  assert.equal(atlasLocal.mode, 'local')
  assert.equal(atlasLocal.currentVersion, '0.2.2')
  assert.equal(atlasLocal.enabled, true)

  const atlasNpm = await service.switchSource(profilePkg, 'npm')
  assert.equal(atlasNpm.mode, 'npm')
  assert.equal(atlasNpm.currentVersion, '0.2.1')
  assert.equal(atlasNpm.enabled, true)

  // npm -> local preserves enabled = true on standalone bundle.
  const toLocal = await service.switchSource('@miorin/dsh-single', 'local')
  assert.equal(toLocal.mode, 'local')
  assert.equal(toLocal.currentVersion, '0.2.0')
  assert.equal(toLocal.enabled, true)
  assert.equal(toLocal.canSwitchToLocal, false)
  assert.equal(toLocal.canSwitchToNpm, true)

  // local -> npm works even when localWorkspaceDir is cleared and installs latest from npm.
  workspaceDir = ''
  const backToNpm = await service.switchSource('@miorin/dsh-single', 'npm')
  assert.equal(backToNpm.mode, 'npm')
  assert.equal(backToNpm.currentVersion, '0.3.0')
  assert.equal(backToNpm.currentSource, '@miorin/dsh-single@0.3.0')
  assert.equal(backToNpm.enabled, true)
  assert.equal(backToNpm.canSwitchToNpm, false)
})

test('uninstalls only disabled removable bundles and rechecks them under the shared write gate', async t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'atlas-dev-uninstall-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const profileDir = join(root, 'profile')
  mkdirSync(profileDir, { recursive: true })
  const { manager, installed, ops } = createMemoryManager(profileDir, new Map())
  const add = (name: string, extra: Partial<Parameters<typeof installed.set>[1]> = {}) => installed.set(name, {
    name, version: '0.1.0', source: `${name}@0.1.0`, enabled: false, official: false, removable: true, update: 'registry', ...extra,
  })
  add(PACKAGE)
  add('npm-off')
  add('git-off', { source: 'git+https://example.com/repo.git#abc', update: 'git' })
  add('turned-on', { enabled: true })
  add('fixed', { removable: false })
  add('official', { official: true })

  let managed: string | undefined
  let hold: Promise<void> | undefined
  let failure: Awaited<ReturnType<PluginManagerLike['removeBundle']>> | undefined
  const gate = new OperationGate()
  const service = new LocalDevService({
    manager: {
      ...manager,
      async listBundles() {
        return (await manager.listBundles()).map(item => (
          item.name === managed ? { ...item, readOnlyReason: 'management-required' as const } : item
        ))
      },
      async removeBundle(name) {
        await hold
        return failure ?? manager.removeBundle(name)
      },
    },
    profileDir,
    getWorkspaceDir: () => '',
    gate,
  })
  const refuses = async (name: string, code: string) => {
    await assert.rejects(
      () => service.uninstall(name),
      (err: unknown) => err instanceof LocalDevError && err.code === code,
    )
    assert.equal(gate.busy, false)
  }

  await refuses(PACKAGE, 'protected')
  await refuses('absent', 'not-installed')
  // The dialog may have been confirmed after another window turned the bundle on.
  for (const name of ['turned-on', 'fixed', 'official']) await refuses(name, 'uninstall-unavailable')
  managed = 'npm-off'
  await refuses('npm-off', 'uninstall-unavailable')
  managed = undefined
  assert.deepEqual(ops, [])

  // DSH's failure reaches the caller unchanged, and the bundle can be tried again.
  failure = { application: 'failed', changed: false, stage: 'remove', target: 'npm-off', error: { code: 'bundle-in-use' } }
  assert.equal(await service.uninstall('npm-off'), failure)
  assert.equal(installed.has('npm-off'), true)
  assert.equal(gate.busy, false)
  failure = undefined

  // Source switches and collection batches share this gate, in both directions.
  assert.equal(gate.tryEnter(), true)
  await assert.rejects(
    () => service.uninstall('npm-off'),
    (err: unknown) => err instanceof LocalDevError && err.code === 'busy',
  )
  gate.leave()
  const running = Promise.withResolvers<void>()
  hold = running.promise
  const removal = service.handle({ action: 'uninstall', packageName: 'npm-off' })
  await assert.rejects(
    () => service.switchSource('turned-on', 'npm'),
    (err: unknown) => err instanceof LocalDevError && err.code === 'busy',
  )
  running.resolve()
  assert.deepEqual(await removal, { application: 'applied', changed: true })

  // A source that cannot switch can still be removed.
  assert.equal((await service.inspectBundle('git-off')).unmanageableReason, 'unsupported-source')
  await service.uninstall('git-off')
  assert.deepEqual(ops, ['remove:npm-off', 'remove:git-off'])
  assert.deepEqual([...installed.keys()], [PACKAGE, 'turned-on', 'fixed', 'official'])
})

test('restores the previous source when a switch fails', async t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'atlas-dev-rb-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))

  const profileDir = join(root, 'profile')
  const workspaceDir = join(root, 'workspace')
  mkdirSync(profileDir, { recursive: true })
  const regDemo = join(root, 'reg', 'demo@0.1.0')
  const localDemo = join(workspaceDir, 'dsh-demo')
  createBundleDir(regDemo, '@miorin/dsh-demo', '0.1.0')
  createBundleDir(localDemo, '@miorin/dsh-demo', '0.2.0')

  const { manager, installed } = createMemoryManager(profileDir, new Map([['@miorin/dsh-demo@0.1.0', regDemo]]))
  await manager.installBundle('@miorin/dsh-demo@0.1.0', { enabled: true })

  const origInstall = manager.installBundle.bind(manager)
  let failing: 'link' | 'registry' = 'link'
  manager.installBundle = async (spec, opts) => {
    if (spec.startsWith('link:') === (failing === 'link')) {
      return { application: 'failed', changed: false, error: { code: 'operation-error', diagnostic: `simulated ${failing} failure` } }
    }
    return origInstall(spec, opts)
  }
  const service = new LocalDevService({ manager, profileDir, getWorkspaceDir: () => workspaceDir })
  const failsTo = (mode: 'npm' | 'local') => assert.rejects(
    () => service.switchSource('@miorin/dsh-demo', mode),
    (err: unknown) => err instanceof LocalDevError && err.code === 'switch-failed' && err.message.includes(`simulated ${failing} failure`),
  )

  await failsTo('local')
  assert.equal(installed.get('@miorin/dsh-demo')?.source, '@miorin/dsh-demo@0.1.0')
  assert.equal(installed.get('@miorin/dsh-demo')?.enabled, true)

  failing = 'registry'
  assert.equal((await service.switchSource('@miorin/dsh-demo', 'local')).mode, 'local')
  await failsTo('npm')
  assert.equal(installed.get('@miorin/dsh-demo')?.source, `link:${localDemo}`)
  assert.equal(installed.get('@miorin/dsh-demo')?.enabled, true)
})

test('host route registers on connection.fetch without calling connection.admit', async t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'dsh-atlas-dev-host-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const routes = new Map<string, { methods: readonly string[]; requestBody: string; fetch: (req: Request) => Promise<Response> }>()

  applyHost({
    inject(deps: string[], callback: (scope: Record<string, unknown>) => void) {
      if (!deps.includes('connection')) return
      callback({
        profileContext: { dir: root },
        pluginManager: {
          async listBundles() { return [] },
          async inspect() { throw new Error('unused') },
          async installBundle() { throw new Error('unused') },
          async removeBundle() { throw new Error('unused') },
        },
        connection: {
          admit() {
            throw new Error('must not call connection.admit inside connection.fetch.register')
          },
          fetch: {
            register(entry: { path: string; methods: readonly string[]; requestBody: string; fetch: (req: Request) => Promise<Response> }) {
              routes.set(entry.path, entry)
              return () => routes.delete(entry.path)
            },
          },
        },
        effect(fn: () => () => void) { fn() },
      })
    },
  } as never, { localWorkspaceDir: { get: () => '' } } as never)

  const route = routes.get(LOCAL_DEV_ROUTE)!
  assert.deepEqual(route.methods, ['POST'])
  assert.equal(route.requestBody, 'buffered')
  const res = await route.fetch(new Request(`http://127.0.0.1${LOCAL_DEV_ROUTE}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'overview' }),
  }))
  assert.equal(res.status, 200)
  const json = await res.json() as { ok: boolean; value: { bundles: unknown[] } }
  assert.equal(json.ok, true)
  assert.deepEqual(json.value.bundles, [])
})

test('local -> npm resolves DSH release-train compatible versions and rejects deprecated or untagged entries', async t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'atlas-dev-train-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))

  const profileDir = join(root, 'profiles', 'demo')
  const workspaceDir = join(root, 'workspace')
  mkdirSync(profileDir, { recursive: true })
  const installAnchor023 = join(root, 'dsh-023', 'package.json')
  mkdirSync(join(root, 'dsh-023'), { recursive: true })
  writeFileSync(installAnchor023, JSON.stringify({ name: '@deepseek-ai/dsh', version: '0.2.3-alpha.4' }))
  assert.equal(await readDshRuntimeVersion(installAnchor023), '0.2.3-alpha.4')
  assert.equal(await readDshRuntimeVersion(join(root, 'missing.json')), undefined)

  const packument = {
    'dist-tags': {
      latest: '0.2.1',
      'dsh-0.2.3': '0.2.2',
      'dsh-0.2.9': '0.2.9',
    },
    versions: {
      '0.1.0': { engines: { dsh: '>=0.2.2-rc.5' }, dsh: { bundle: { patch: './cordis.patch.yml' } } },
      '0.2.1': { engines: { dsh: '>=0.2.2-rc.5 <0.2.3-0' }, dsh: { bundle: { patch: './cordis.patch.yml' } } },
      '0.2.2': { engines: { dsh: '>=0.2.3-alpha.4 <0.2.4-0' }, dsh: { bundle: { patch: './cordis.patch.yml' } } },
      '0.2.9': { deprecated: 'broken', engines: { dsh: '>=0.2.3-alpha.4' }, dsh: { bundle: { patch: './cordis.patch.yml' } } },
    },
  }

  // Valid Priority 1 (`dsh-0.2.3`) and Priority 2 (`latest` for 0.2.2) matches.
  assert.equal(resolveTargetVersion(packument, '0.2.3-alpha.4'), '0.2.2')
  assert.equal(resolveTargetVersion(packument, '0.2.2-rc.5'), '0.2.1')
  // Rejects deprecated tag head and never falls back to untagged historical 0.1.0.
  assert.equal(resolveTargetVersion(packument, '0.2.9'), undefined)
  assert.equal(resolveTargetVersion(packument, '0.2.4-alpha.1'), undefined)

  // Third-party package without dsh-* tags or engines.dsh and offline fetch fall back to bare packageName.
  const customRegistry = 'https://mirror.example.test/'
  const genericFallback = await resolveRegistryInstallSpec({
    packageName: '@third-party/plain',
    dshVersion: '0.2.3-alpha.4',
    registries: [customRegistry],
    fetchImpl: (async () => ({
      ok: true,
      status: 200,
      async json() {
        return { 'dist-tags': { latest: '1.0.0' }, versions: { '1.0.0': { dsh: { bundle: { patch: './cordis.patch.yml' } } } } }
      },
    })) as unknown as typeof fetch,
  })
  assert.deepEqual(genericFallback, { spec: '@third-party/plain', registry: customRegistry })

  const offlineFallback = await resolveRegistryInstallSpec({
    packageName: '@miorin/dsh-atlas-demo',
    dshVersion: '0.2.3-alpha.4',
    registries: [customRegistry],
    fetchImpl: (async () => { throw new Error('offline') }) as unknown as typeof fetch,
  })
  assert.deepEqual(offlineFallback, { spec: '@miorin/dsh-atlas-demo', registry: customRegistry })

  // Full LocalDevService local -> npm switch on DSH 0.2.3-alpha.4 installs @0.2.2 from configured registry.
  const reg021 = join(root, 'reg', 'demo@0.2.1')
  const reg022 = join(root, 'reg', 'demo@0.2.2')
  const localDemo = join(workspaceDir, 'dsh-atlas-demo')
  createBundleDir(reg021, '@miorin/dsh-atlas-demo', '0.2.1')
  createBundleDir(reg022, '@miorin/dsh-atlas-demo', '0.2.2')
  createBundleDir(localDemo, '@miorin/dsh-atlas-demo', '0.2.99')

  const registryPackages = new Map([
    ['@miorin/dsh-atlas-demo', reg021],
    ['@miorin/dsh-atlas-demo@0.2.1', reg021],
    ['@miorin/dsh-atlas-demo@0.2.2', reg022],
  ])
  const { manager: baseManager } = createMemoryManager(profileDir, registryPackages)
  const installCalls: Array<{ spec: string; registry?: string }> = []
  const manager: PluginManagerLike = {
    ...baseManager,
    async registries() {
      return { registry: customRegistry, fallbackRegistries: [], resolved: null }
    },
    async installBundle(spec, options) {
      installCalls.push({ spec, registry: options.registry })
      return baseManager.installBundle(spec, options)
    },
  }

  await manager.installBundle(`link:${localDemo}`, { enabled: true })
  const service023 = new LocalDevService({
    manager,
    profileDir,
    installAnchor: installAnchor023,
    getWorkspaceDir: () => workspaceDir,
    fetchImpl: (async () => ({
      ok: true,
      status: 200,
      async json() { return packument },
    })) as unknown as typeof fetch,
  })
  const switched023 = await service023.switchSource('@miorin/dsh-atlas-demo', 'npm')
  assert.equal(switched023.mode, 'npm')
  assert.equal(switched023.currentVersion, '0.2.2')
  assert.equal(switched023.enabled, true)
  assert.deepEqual(installCalls.at(-1), { spec: '@miorin/dsh-atlas-demo@0.2.2', registry: customRegistry })

  // On DSH 0.2.2-rc.5, local -> npm installs @0.2.1 instead.
  await service023.switchSource('@miorin/dsh-atlas-demo', 'local')
  const service022 = new LocalDevService({
    manager,
    profileDir,
    dshVersion: '0.2.2-rc.5',
    getWorkspaceDir: () => workspaceDir,
    fetchImpl: (async () => ({
      ok: true,
      status: 200,
      async json() { return packument },
    })) as unknown as typeof fetch,
  })
  const switched022 = await service022.switchSource('@miorin/dsh-atlas-demo', 'npm')
  assert.equal(switched022.mode, 'npm')
  assert.equal(switched022.currentVersion, '0.2.1')
  assert.deepEqual(installCalls.at(-1), { spec: '@miorin/dsh-atlas-demo@0.2.1', registry: customRegistry })
})

test('refuses local -> npm before removing anything when no release supports the running DSH', async t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'atlas-dev-unreleased-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))

  const profileDir = join(root, 'profiles', 'desktop')
  const workspaceDir = join(root, 'workspace')
  mkdirSync(profileDir, { recursive: true })
  const localDemo = join(workspaceDir, 'dsh-demo')
  createBundleDir(localDemo, '@miorin/dsh-demo', '0.1.2', { enginesDsh: '>=0.3.0-alpha.1 <0.3.1-0' })
  const { manager, installed, ops } = createMemoryManager(profileDir, new Map())
  await manager.installBundle(`link:${localDemo}`, { enabled: true })
  const service = new LocalDevService({
    manager,
    profileDir,
    dshVersion: '0.3.0-alpha.1',
    getWorkspaceDir: () => workspaceDir,
    fetchImpl: (async () => ({
      ok: true,
      status: 200,
      async json() {
        return {
          'dist-tags': { latest: '0.1.2', 'dsh-0.2.3': '0.1.2' },
          versions: {
            '0.1.2': {
              engines: { dsh: '>=0.2.3-alpha.4 <0.2.4-0' },
              dsh: { bundle: { patch: './cordis.patch.yml' } },
            },
          },
        }
      },
    })) as unknown as typeof fetch,
  })

  ops.length = 0
  await assert.rejects(
    () => service.switchSource('@miorin/dsh-demo', 'npm'),
    (err: unknown) => err instanceof LocalDevError && err.code === 'switch-failed' && /0\.3\.0-alpha\.1/.test(err.message),
  )
  assert.deepEqual(ops, [])
  assert.equal(installed.get('@miorin/dsh-demo')?.source, `link:${localDemo}`)
})

test('scans uninstalled workspace bundles passively and excludes installed, mounted, hidden, escaping and redundant carriers', async t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'atlas-dev-scan-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))

  const profileDir = join(root, 'profile')
  const workspaceDir = join(root, 'workspace')
  const outsideDir = join(root, 'outside')
  mkdirSync(profileDir, { recursive: true })
  mkdirSync(workspaceDir, { recursive: true })
  mkdirSync(outsideDir, { recursive: true })

  // 1. Valid uninstalled private bundle with locale metadata and icon.svg.
  const privateDir = join(workspaceDir, 'dsh-new-private')
  createBundleDir(privateDir, '@miorin/dsh-new-private', '0.1.0')
  const privateManifest = JSON.parse(readFileSync(join(privateDir, 'package.json'), 'utf8'))
  privateManifest.private = true
  privateManifest.icon = './icon.svg'
  privateManifest.description = 'Fallback English description'
  writeFileSync(join(privateDir, 'package.json'), JSON.stringify(privateManifest, null, 2))
  writeFileSync(join(privateDir, 'icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>')
  mkdirSync(join(privateDir, 'locale'), { recursive: true })
  writeFileSync(join(privateDir, 'locale', 'zh.json'), JSON.stringify({
    meta: { title: '新私有插件', description: '用于测试未安装扫描' },
  }))
  writeFileSync(join(privateDir, 'locale', 'en.json'), JSON.stringify({
    meta: { title: 'New Private Plugin', description: 'Tests uninstalled scanning' },
  }))

  // 2. Valid uninstalled bundle without locale dir (uses manifest description fallback).
  const plainDir = join(workspaceDir, 'dsh-plain-desc')
  createBundleDir(plainDir, '@miorin/dsh-plain-desc', '0.2.3')
  const plainManifest = JSON.parse(readFileSync(join(plainDir, 'package.json'), 'utf8'))
  plainManifest.description = 'Plain manifest summary'
  writeFileSync(join(plainDir, 'package.json'), JSON.stringify(plainManifest, null, 2))

  // 3. Invalid uninstalled bundle missing built client.js.
  const brokenDir = join(workspaceDir, 'dsh-unbuilt')
  createBundleDir(brokenDir, '@miorin/dsh-unbuilt', '0.0.1')
  rmSync(join(brokenDir, 'client.js'))

  // 4. Already installed local & npm bundles, disabled bundle, self, and official bundle.
  createBundleDir(join(workspaceDir, 'dsh-installed-local'), '@miorin/dsh-installed-local', '0.1.0')
  createBundleDir(join(workspaceDir, 'dsh-installed-npm'), '@miorin/dsh-installed-npm', '0.1.0')
  createBundleDir(join(workspaceDir, 'dsh-disabled'), '@miorin/dsh-disabled', '0.1.0')
  createBundleDir(join(workspaceDir, 'dsh-atlas-dev'), PACKAGE, '0.1.3')
  createBundleDir(join(workspaceDir, 'dsh-base'), '@deepseek-ai/dsh-base', '0.4.0-alpha.1')

  // 5. Component mounted via another installed bundle's rows.
  createBundleDir(join(workspaceDir, 'dsh-mounted-member'), '@miorin/dsh-mounted-member', '0.1.0')

  // 6. Pure meta carrier whose dependencies are all installed (excluded) vs partially installed (included).
  const satisfiedCarrier = join(workspaceDir, 'dsh-carrier-full')
  mkdirSync(satisfiedCarrier, { recursive: true })
  writeFileSync(join(satisfiedCarrier, 'cordis.patch.yml'), '- insert: []\n')
  writeFileSync(join(satisfiedCarrier, 'package.json'), JSON.stringify({
    name: '@miorin/dsh-carrier-full',
    version: '0.1.0',
    dsh: { bundle: { patch: './cordis.patch.yml' } },
    dependencies: {
      '@miorin/dsh-installed-local': '^0.1.0',
      '@miorin/dsh-mounted-member': '^0.1.0',
    },
  }))
  const partialCarrier = join(workspaceDir, 'dsh-carrier-partial')
  mkdirSync(partialCarrier, { recursive: true })
  writeFileSync(join(partialCarrier, 'cordis.patch.yml'), '- insert: []\n')
  writeFileSync(join(partialCarrier, 'package.json'), JSON.stringify({
    name: '@miorin/dsh-carrier-partial',
    version: '0.1.0',
    dsh: { bundle: { patch: './cordis.patch.yml' } },
    dependencies: {
      '@miorin/dsh-installed-local': '^0.1.0',
      '@miorin/dsh-new-private': '^0.1.0',
    },
  }))

  // 7. Noise directories: dot dir, non-bundle package, malformed package.json, escaping symlink.
  createBundleDir(join(workspaceDir, '.hidden-plugin'), '@miorin/dsh-hidden-dir', '0.1.0')
  const nonBundle = join(workspaceDir, 'plain-npm-lib')
  mkdirSync(nonBundle, { recursive: true })
  writeFileSync(join(nonBundle, 'package.json'), JSON.stringify({ name: '@miorin/plain-lib', version: '1.0.0' }))
  const malformed = join(workspaceDir, 'broken-json')
  mkdirSync(malformed, { recursive: true })
  writeFileSync(join(malformed, 'package.json'), '{not-json')
  const escaped = join(outsideDir, 'dsh-escaped')
  createBundleDir(escaped, '@miorin/dsh-escaped', '0.1.0')
  symlinkSync(escaped, join(workspaceDir, 'dsh-escaped'))

  // 8. Duplicate package name: canonical directory name wins over alias directory name.
  const aliasDir = join(workspaceDir, 'aaa-alias-plain')
  createBundleDir(aliasDir, '@miorin/dsh-plain-desc', '0.9.9')

  const { manager, installed } = createMemoryManager(profileDir, new Map())
  installed.set(PACKAGE, {
    name: PACKAGE, version: '0.1.3', source: `link:${workspaceDir}/dsh-atlas-dev`, enabled: true, official: false, removable: true,
  })
  installed.set('@miorin/dsh-installed-local', {
    name: '@miorin/dsh-installed-local', version: '0.1.0', source: `link:${workspaceDir}/dsh-installed-local`, enabled: true, official: false, removable: true,
  })
  installed.set('@miorin/dsh-installed-npm', {
    name: '@miorin/dsh-installed-npm', version: '0.1.0', source: '@miorin/dsh-installed-npm@0.1.0', enabled: true, official: false, removable: true, update: 'registry',
  })
  installed.set('@miorin/dsh-disabled', {
    name: '@miorin/dsh-disabled', version: '0.1.0', source: `link:${workspaceDir}/dsh-disabled`, enabled: false, official: false, removable: true,
  })
  const baseListBundles = manager.listBundles.bind(manager)
  const scanManager: PluginManagerLike = {
    ...manager,
    async listBundles() {
      return [
        ...(await baseListBundles()),
        {
          name: '@deepseek-ai/dsh-base',
          official: true,
          availability: 'installation',
          version: '0.4.0-alpha.1',
          enabled: true,
          installed: false,
          optional: false,
          removable: false,
          rows: [],
          overrides: [],
        },
        {
          name: '@miorin/dsh-carrier-existing',
          official: false,
          availability: 'profile',
          version: '0.1.0',
          enabled: true,
          installed: true,
          source: 'link:/elsewhere',
          optional: false,
          removable: true,
          rows: [{ rowId: 'member', moduleName: '@miorin/dsh-mounted-member/sub' }],
          overrides: [],
        },
      ]
    },
  }

  let currentWorkspace = ''
  const service = new LocalDevService({
    manager: scanManager,
    profileDir,
    getWorkspaceDir: () => currentWorkspace,
  })

  // Empty or invalid workspace directory yields empty uninstalled list.
  assert.deepEqual((await service.overview()).uninstalled, [])
  currentWorkspace = join(root, 'does-not-exist')
  assert.deepEqual((await service.overview()).uninstalled, [])

  currentWorkspace = workspaceDir
  const ov = await service.overview()
  const uninstalled = ov.uninstalled ?? []
  assert.deepEqual(
    uninstalled.map(item => item.packageName),
    ['@miorin/dsh-carrier-partial', '@miorin/dsh-new-private', '@miorin/dsh-plain-desc', '@miorin/dsh-unbuilt'],
  )

  const priv = uninstalled.find(item => item.packageName === '@miorin/dsh-new-private')!
  assert.deepEqual(priv.checkout, { status: 'ready', dir: privateDir, version: '0.1.0' })
  assert.deepEqual(priv.meta?.title, { zh: '新私有插件', en: 'New Private Plugin' })
  assert.deepEqual(priv.meta?.description, { zh: '用于测试未安装扫描', en: 'Tests uninstalled scanning' })
  assert.ok(priv.meta?.icon?.startsWith('data:image/svg+xml;base64,'))

  const plain = uninstalled.find(item => item.packageName === '@miorin/dsh-plain-desc')!
  assert.deepEqual(plain.checkout, { status: 'ready', dir: plainDir, version: '0.2.3' })
  assert.equal(plain.meta?.description, 'Plain manifest summary')

  const unbuilt = uninstalled.find(item => item.packageName === '@miorin/dsh-unbuilt')!
  assert.equal(unbuilt.checkout.status, 'invalid')
  if (unbuilt.checkout.status === 'invalid') {
    assert.equal(unbuilt.checkout.dir, brokenDir)
    assert.equal(unbuilt.checkout.version, '0.0.1')
    assert.match(unbuilt.checkout.issue, /client\.js|not found/i)
  }
})
