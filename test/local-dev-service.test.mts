import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { apply as applyHost } from '../index.js'
import { isInside, resolveInstalledDependency } from '../lib/bundle-inspector.js'
import { LocalDevService, type PluginManagerLike } from '../lib/local-dev-service.js'
import { ATLAS_MANAGER_PACKAGE, LOCAL_DEV_ROUTE, LocalDevError, PACKAGE, parseLocalDevRequest } from '../lib/local-dev-types.js'
import { OperationGate } from '../lib/operation-gate.js'
import { readDshRuntimeVersion, resolveRegistryInstallSpec, resolveTargetVersion } from '../lib/registry-target.js'

function createBundleDir(dir: string, name: string, version: string, extra: {
  patch?: string
  enginesDsh?: string
  dependencies?: Record<string, string>
  aggregate?: { version: 1; runtimeRowId: string; plugins: string[] }
} = {}) {
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'index.js'), `export const name = ${JSON.stringify(name)}; export function apply() {}\n`)
  writeFileSync(join(dir, 'client.js'), `window.__ModuleLoader__.load({ id: ${JSON.stringify(name)}, factory: () => ({}) });\n`)
  writeFileSync(join(dir, 'cordis.patch.yml'), extra.patch ?? `- insert:\n    - id: ${name.split('/')[1]}\n      name: ${JSON.stringify(name)}\n`)
  writeFileSync(join(dir, 'package.json'), `${JSON.stringify({
    name,
    version,
    type: 'module',
    ...(extra.enginesDsh ? { engines: { dsh: extra.enginesDsh } } : {}),
    exports: { '.': './index.js', './client': './client.js' },
    ...(extra.dependencies ? { dependencies: extra.dependencies } : {}),
    dsh: {
      bundle: { patch: './cordis.patch.yml' },
      client: { platform: 'web', immediately: true },
      ...(extra.aggregate ? { aggregate: extra.aggregate } : {}),
    },
  }, null, 2)}\n`)
}

function addBundledDependency(baseDir: string, name: string, version: string, patch?: string): string {
  const pnpmDir = join(baseDir, 'node_modules', '.pnpm', `${name.replace('/', '+')}@${version}`, 'node_modules', ...name.split('/'))
  createBundleDir(pnpmDir, name, version, patch ? { patch } : {})
  const linkPath = join(baseDir, 'node_modules', ...name.split('/'))
  mkdirSync(join(linkPath, '..'), { recursive: true })
  symlinkSync(pnpmDir, linkPath, 'junction')
  return realpathSync(pnpmDir)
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
  assert.deepEqual(parseLocalDevRequest({
    action: 'switch-member',
    packageName: '@miorin/agg',
    memberName: '@miorin/sub',
    mode: 'local',
  }), {
    action: 'switch-member',
    packageName: '@miorin/agg',
    memberName: '@miorin/sub',
    mode: 'local',
  })

  for (const invalid of [
    null,
    [],
    {},
    { action: 'prepare-local', packageName: '@miorin/a' },
    { action: 'switch', packageName: '../evil', mode: 'local' },
    { action: 'switch', packageName: 'alpha', mode: 'baseline' },
    { action: 'switch-member', packageName: '@miorin/agg', memberName: '../evil', mode: 'local' },
    { action: 'switch-member', packageName: '@miorin/agg', memberName: '@miorin/sub', mode: 'bundled' },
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

test('switches @miorin/dsh-atlas-atlas and standalone bundles while protecting only @miorin/dsh-atlas-dev', async t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'atlas-dev-single-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))

  const profileDir = join(root, 'profile')
  mkdirSync(profileDir, { recursive: true })
  let workspaceDir = join(root, 'workspace')

  const regAtlasOld = join(root, 'reg', 'atlas@0.2.0')
  const regAtlasLatest = join(root, 'reg', 'atlas@0.2.1')
  createBundleDir(regAtlasOld, ATLAS_MANAGER_PACKAGE, '0.2.0')
  createBundleDir(regAtlasLatest, ATLAS_MANAGER_PACKAGE, '0.2.1')
  createBundleDir(join(workspaceDir, 'dsh-atlas-atlas'), ATLAS_MANAGER_PACKAGE, '0.2.2')

  const regSingleOld = join(root, 'reg', 'single@0.1.0')
  const regSingleLatest = join(root, 'reg', 'single@0.3.0')
  createBundleDir(regSingleOld, '@miorin/dsh-single', '0.1.0')
  createBundleDir(regSingleLatest, '@miorin/dsh-single', '0.3.0')
  createBundleDir(join(workspaceDir, 'dsh-single'), '@miorin/dsh-single', '0.2.0')

  const registry = new Map([
    [`${ATLAS_MANAGER_PACKAGE}@0.2.0`, regAtlasOld],
    [ATLAS_MANAGER_PACKAGE, regAtlasLatest],
    ['@miorin/dsh-single@0.1.0', regSingleOld],
    ['@miorin/dsh-single', regSingleLatest],
  ])
  const { manager, installed } = createMemoryManager(profileDir, registry)
  await manager.installBundle(`${ATLAS_MANAGER_PACKAGE}@0.2.0`, { enabled: true })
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

  // overview lists dsh-atlas-atlas first, excludes self (@miorin/dsh-atlas-dev) and official bundles.
  const ov = await service.overview()
  assert.deepEqual(
    ov.bundles.map(item => item.packageName),
    [ATLAS_MANAGER_PACKAGE, '@miorin/dsh-single', '@miorin/git-plugin'],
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

  // Switches @miorin/dsh-atlas-atlas from npm -> local -> npm cleanly!
  const atlasLocal = await service.switchSource(ATLAS_MANAGER_PACKAGE, 'local')
  assert.equal(atlasLocal.mode, 'local')
  assert.equal(atlasLocal.currentVersion, '0.2.2')
  assert.equal(atlasLocal.enabled, true)

  const atlasNpm = await service.switchSource(ATLAS_MANAGER_PACKAGE, 'npm')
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

test('supports parent-gated per-member local/npm switching, partial checkouts, and full-local promotion', async t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'atlas-dev-members-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))

  const profilesDir = join(root, 'profiles')
  const profileDir = join(profilesDir, 'demo')
  const workspaceDir = join(root, 'workspace')
  mkdirSync(profileDir, { recursive: true })
  const regAgg = join(root, 'reg', 'agg@0.1.0')
  const localAgg = join(workspaceDir, 'dsh-atlas-demo')
  const localM1 = join(workspaceDir, 'm-one')
  const localM2 = join(workspaceDir, 'm-two')

  const aggDef = {
    patch: `- insert:\n    - id: m-one\n      name: "@miorin/m-one"\n    - id: m-two\n      name: "@miorin/m-two"\n    - id: dsh-atlas-demo\n      name: "@miorin/dsh-atlas-demo"\n`,
    dependencies: { '@miorin/m-one': '0.1.0', '@miorin/m-two': '0.1.0' },
    aggregate: { version: 1 as const, runtimeRowId: 'dsh-atlas-demo', plugins: ['@miorin/m-one', '@miorin/m-two'] },
  }
  createBundleDir(regAgg, '@miorin/dsh-atlas-demo', '0.1.0', aggDef)
  createBundleDir(localAgg, '@miorin/dsh-atlas-demo', '0.2.0', aggDef)
  const bundledM1 = addBundledDependency(localAgg, '@miorin/m-one', '0.1.0')
  const bundledM2 = addBundledDependency(localAgg, '@miorin/m-two', '0.1.0')

  // Only m-one is cloned locally at first; m-two only exists as bundled npm dependency under localAgg.
  createBundleDir(localM1, '@miorin/m-one', '0.1.1', {
    patch: `- insert:\n    - id: m-one\n      name: "@miorin/m-one"\n`,
  })

  const registry = new Map([
    ['@miorin/dsh-atlas-demo@0.1.0', regAgg],
    ['@miorin/dsh-atlas-demo', regAgg],
  ])
  const { manager } = createMemoryManager(profileDir, registry)
  await manager.installBundle('@miorin/dsh-atlas-demo@0.1.0', { enabled: true })

  const service = new LocalDevService({
    manager,
    profileDir,
    getWorkspaceDir: () => workspaceDir,
  })

  // 1. While parent aggregate is on npm: member switching is gated off, but aggregate switch to local IS allowed.
  const npmOverview = await service.overview()
  assert.equal(npmOverview.bundles.length, 1)
  const npmAggStatus = npmOverview.bundles[0]
  assert.equal(npmAggStatus.isAggregate, true)
  assert.equal(npmAggStatus.mode, 'npm')
  assert.equal(npmAggStatus.canSwitchToLocal, true)
  assert.equal(npmAggStatus.membersReady, false)
  assert.equal(npmAggStatus.members[0].mode, 'npm')
  assert.equal(npmAggStatus.members[0].available, true)
  assert.equal(npmAggStatus.members[0].bundledAvailable, true)
  assert.equal(npmAggStatus.members[0].canSwitchToLocal, false)
  assert.equal(npmAggStatus.members[1].available, false)
  assert.equal(npmAggStatus.members[1].bundledAvailable, true)

  await assert.rejects(
    () => service.switchMember('@miorin/dsh-atlas-demo', '@miorin/m-one', 'local'),
    (err: unknown) => err instanceof LocalDevError && err.code === 'not-manageable',
  )

  // 2. Switching aggregate to local with partial member checkouts links localAgg directly (0 overlays).
  const localDirectStatus = await service.switchSource('@miorin/dsh-atlas-demo', 'local')
  assert.equal(localDirectStatus.mode, 'local')
  assert.equal(localDirectStatus.currentSource, `link:${localAgg}`)
  assert.equal(localDirectStatus.activeOverlayDir, undefined)
  assert.equal(localDirectStatus.canSwitchToLocal, false)
  assert.equal(localDirectStatus.canSwitchToNpm, true)
  assert.equal(localDirectStatus.members[0].mode, 'npm')
  assert.equal(localDirectStatus.members[0].canSwitchToLocal, true)
  assert.equal(localDirectStatus.members[1].mode, 'npm')
  assert.equal(localDirectStatus.members[1].canSwitchToLocal, false)

  // 3. Switch m-one to local -> builds partial overlay (m-one local, m-two bundled) outside profiles/.
  const partialStatus = await service.switchMember('@miorin/dsh-atlas-demo', '@miorin/m-one', 'local')
  assert.equal(partialStatus.mode, 'local')
  const overlay1 = partialStatus.activeOverlayDir!
  assert.ok(overlay1)
  assert.equal(existsSync(overlay1), true)
  assert.equal(isInside(profilesDir, overlay1), false)
  assert.equal(isInside(profileDir, overlay1), false)
  assert.equal(await resolveInstalledDependency(overlay1, '@miorin/m-one'), localM1)
  assert.equal(await resolveInstalledDependency(overlay1, '@miorin/m-two'), bundledM2)
  assert.equal(partialStatus.members[0].mode, 'local')
  assert.equal(partialStatus.members[0].canSwitchToNpm, true)
  assert.equal(partialStatus.members[1].mode, 'npm')
  assert.equal(partialStatus.members[1].canSwitchToLocal, false)
  assert.equal(partialStatus.canSwitchToLocal, false)

  // 4. Clone m-two locally -> m-two and aggregate full-local promotion become available.
  createBundleDir(localM2, '@miorin/m-two', '0.1.2', {
    patch: `- insert:\n    - id: m-two\n      name: "@miorin/m-two"\n`,
  })
  const afterCloneStatus = await service.inspectBundle('@miorin/dsh-atlas-demo')
  assert.equal(afterCloneStatus.members[1].canSwitchToLocal, true)
  assert.equal(afterCloneStatus.canSwitchToLocal, true)

  // 5. Switch m-two to local -> both members local, previous overlay GC'd.
  const fullStatus = await service.switchMember('@miorin/dsh-atlas-demo', '@miorin/m-two', 'local')
  const overlay2 = fullStatus.activeOverlayDir!
  assert.ok(overlay2)
  assert.notEqual(overlay2, overlay1)
  assert.equal(existsSync(overlay1), false)
  assert.equal(existsSync(overlay2), true)
  assert.equal(fullStatus.members[0].mode, 'local')
  assert.equal(fullStatus.members[1].mode, 'local')
  assert.equal(fullStatus.canSwitchToLocal, false)

  // 6. Switch m-one back to npm -> m-one npm (bundledM1), m-two local, previous overlay GC'd.
  const mixedAgain = await service.switchMember('@miorin/dsh-atlas-demo', '@miorin/m-one', 'npm')
  const overlay3 = mixedAgain.activeOverlayDir!
  assert.ok(overlay3)
  assert.notEqual(overlay3, overlay2)
  assert.equal(existsSync(overlay2), false)
  assert.equal(await resolveInstalledDependency(overlay3, '@miorin/m-one'), bundledM1)
  assert.equal(await resolveInstalledDependency(overlay3, '@miorin/m-two'), localM2)
  assert.equal(mixedAgain.members[0].mode, 'npm')
  assert.equal(mixedAgain.members[1].mode, 'local')
  assert.equal(mixedAgain.canSwitchToLocal, true)

  // 7. Switch m-two back to npm -> returns cleanly to link:localAgg with 0 overlays on disk.
  const allBundledLocal = await service.switchMember('@miorin/dsh-atlas-demo', '@miorin/m-two', 'npm')
  assert.equal(existsSync(overlay3), false)
  assert.equal(allBundledLocal.mode, 'local')
  assert.equal(allBundledLocal.currentSource, `link:${localAgg}`)
  assert.equal(allBundledLocal.activeOverlayDir, undefined)
  assert.equal(allBundledLocal.members[0].mode, 'npm')
  assert.equal(allBundledLocal.members[1].mode, 'npm')
  assert.equal(allBundledLocal.canSwitchToLocal, true)
  assert.equal(allBundledLocal.canSwitchToNpm, true)

  // 8. Promote back to full-local overlay via switchSource(..., 'local').
  const promotedFull = await service.switchSource('@miorin/dsh-atlas-demo', 'local')
  const overlay4 = promotedFull.activeOverlayDir!
  assert.ok(overlay4)
  assert.equal(existsSync(overlay4), true)
  assert.equal(promotedFull.members[0].mode, 'local')
  assert.equal(promotedFull.members[1].mode, 'local')

  // 9. Switch entire aggregate back to npm: retains overlay4 during this process and requests restart.
  const backToNpm = await service.switchSource('@miorin/dsh-atlas-demo', 'npm')
  assert.equal(backToNpm.mode, 'npm')
  assert.equal(backToNpm.currentVersion, '0.1.0')
  assert.equal(backToNpm.activeOverlayDir, undefined)
  assert.equal(backToNpm.restartRequired, true)
  assert.equal(existsSync(overlay4), true)

  // 9b. Switching back to local in the same process allocates overlay5 and GC's overlay4 once relocated.
  const backToLocal = await service.switchSource('@miorin/dsh-atlas-demo', 'local')
  const overlay5 = backToLocal.activeOverlayDir!
  assert.ok(overlay5)
  assert.notEqual(overlay5, overlay4)
  assert.equal(existsSync(overlay5), true)
  assert.equal(existsSync(overlay4), false)

  // 9c. Switching back to npm again keeps overlay5 alive; a fresh LocalDevService (restarted host) cleans unreferenced overlays.
  const backToNpm2 = await service.switchSource('@miorin/dsh-atlas-demo', 'npm')
  assert.equal(backToNpm2.restartRequired, true)
  assert.equal(existsSync(overlay5), true)

  const restartedService = new LocalDevService({
    manager,
    profileDir,
    getWorkspaceDir: () => workspaceDir,
  })
  await restartedService.overview()
  assert.equal(existsSync(overlay5), false)

  // 10. Member linked locally inside aggregate node_modules without a bundled npm copy reports bundledAvailable = false.
  const localOnlyAgg = join(workspaceDir, 'dsh-atlas-local-only')
  const localOnlyMember = join(workspaceDir, 'm-local-only')
  createBundleDir(localOnlyMember, '@miorin/m-local-only', '0.1.0')
  createBundleDir(localOnlyAgg, '@miorin/dsh-atlas-local-only', '0.1.0', {
    patch: `- insert:\n    - id: m-local-only\n      name: "@miorin/m-local-only"\n    - id: dsh-atlas-local-only\n      name: "@miorin/dsh-atlas-local-only"\n`,
    dependencies: { '@miorin/m-local-only': 'link:../m-local-only' },
    aggregate: { version: 1, runtimeRowId: 'dsh-atlas-local-only', plugins: ['@miorin/m-local-only'] },
  })
  mkdirSync(join(localOnlyAgg, 'node_modules', '@miorin'), { recursive: true })
  symlinkSync(localOnlyMember, join(localOnlyAgg, 'node_modules', '@miorin', 'm-local-only'), 'junction')
  await manager.installBundle(`link:${localOnlyAgg}`, { enabled: true })

  const localOnlyStatus = await service.inspectBundle('@miorin/dsh-atlas-local-only')
  assert.equal(localOnlyStatus.mode, 'local')
  assert.equal(localOnlyStatus.members[0].mode, 'local')
  assert.equal(localOnlyStatus.members[0].bundledAvailable, false)
  assert.equal(localOnlyStatus.members[0].canSwitchToNpm, false)
  await assert.rejects(
    () => service.switchMember('@miorin/dsh-atlas-local-only', '@miorin/m-local-only', 'npm'),
    (err: unknown) => err instanceof LocalDevError && err.code === 'not-manageable',
  )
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

test('uninstalling a local aggregate keeps checkouts and leaves its overlay for the next Host start', async t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'atlas-dev-uninstall-overlay-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const profileDir = join(root, 'profiles', 'demo')
  const workspaceDir = join(root, 'workspace')
  mkdirSync(profileDir, { recursive: true })
  const localAgg = join(workspaceDir, 'dsh-atlas-demo')
  const localMember = join(workspaceDir, 'm-one')
  createBundleDir(localAgg, '@miorin/dsh-atlas-demo', '0.2.0', {
    patch: `- insert:\n    - id: m-one\n      name: "@miorin/m-one"\n    - id: dsh-atlas-demo\n      name: "@miorin/dsh-atlas-demo"\n`,
    dependencies: { '@miorin/m-one': '0.1.0' },
    aggregate: { version: 1, runtimeRowId: 'dsh-atlas-demo', plugins: ['@miorin/m-one'] },
  })
  createBundleDir(localMember, '@miorin/m-one', '0.1.1')
  const { manager, installed } = createMemoryManager(profileDir, new Map())
  await manager.installBundle(`link:${localAgg}`, { enabled: false })
  const createService = () => new LocalDevService({ manager, profileDir, getWorkspaceDir: () => workspaceDir })
  const overlay = (await createService().switchSource('@miorin/dsh-atlas-demo', 'local')).activeOverlayDir!
  assert.equal(existsSync(overlay), true)

  // Uninstall can be this Host's first request, so startup cleanup must not mistake the live overlay for a leftover.
  const service = createService()
  await service.uninstall('@miorin/dsh-atlas-demo')
  await service.overview()
  assert.equal(installed.size, 0)
  assert.equal(existsSync(overlay), true)

  await createService().overview()
  assert.equal(existsSync(overlay), false)
  for (const dir of [localAgg, localMember]) assert.equal(existsSync(join(dir, 'package.json')), true)
})

test('restores previous bundle and cleans failed overlays on switch failure', async t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'atlas-dev-rb-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))

  const profileDir = join(root, 'profile')
  const workspaceDir = join(root, 'workspace')
  mkdirSync(profileDir, { recursive: true })
  const regAgg = join(root, 'reg', 'agg@0.1.0')
  const aggDef = {
    patch: `- insert:\n    - id: m-one\n      name: "@miorin/m-one"\n    - id: dsh-atlas-demo\n      name: "@miorin/dsh-atlas-demo"\n`,
    aggregate: { version: 1 as const, runtimeRowId: 'dsh-atlas-demo', plugins: ['@miorin/m-one'] },
  }
  createBundleDir(regAgg, '@miorin/dsh-atlas-demo', '0.1.0', aggDef)
  createBundleDir(join(workspaceDir, 'dsh-atlas-demo'), '@miorin/dsh-atlas-demo', '0.2.0', aggDef)
  createBundleDir(join(workspaceDir, 'm-one'), '@miorin/m-one', '0.1.1')

  const registry = new Map([['@miorin/dsh-atlas-demo@0.1.0', regAgg]])
  const { manager, installed } = createMemoryManager(profileDir, registry)
  await manager.installBundle('@miorin/dsh-atlas-demo@0.1.0', { enabled: true })

  const origInstall = manager.installBundle.bind(manager)
  let failLinks = true
  let failRegistry = false
  manager.installBundle = async (spec, opts) => {
    if (failLinks && spec.startsWith('link:')) {
      return { application: 'failed', changed: false, error: { code: 'operation-error', diagnostic: 'simulated local fail' } }
    }
    if (failRegistry && !spec.startsWith('link:')) {
      return { application: 'failed', changed: false, error: { code: 'operation-error', diagnostic: 'simulated npm 404' } }
    }
    return origInstall(spec, opts)
  }

  const service = new LocalDevService({
    manager,
    profileDir,
    getWorkspaceDir: () => workspaceDir,
  })

  // 1. npm -> local fails: restores npm bundle and deletes the failed newly built overlay.
  await assert.rejects(
    () => service.switchSource('@miorin/dsh-atlas-demo', 'local'),
    (err: unknown) => err instanceof LocalDevError && err.code === 'switch-failed',
  )
  assert.equal(installed.get('@miorin/dsh-atlas-demo')?.source, '@miorin/dsh-atlas-demo@0.1.0')
  assert.equal(installed.get('@miorin/dsh-atlas-demo')?.enabled, true)

  // Switch successfully to local overlay, then simulate npm failure on local -> npm.
  failLinks = false
  const localStatus = await service.switchSource('@miorin/dsh-atlas-demo', 'local')
  const activeOverlay = localStatus.activeOverlayDir!
  assert.equal(existsSync(activeOverlay), true)

  // 2. local -> npm fails (e.g. unpublished package): preserves overlay on disk and restores local bundle.
  failRegistry = true
  await assert.rejects(
    () => service.switchSource('@miorin/dsh-atlas-demo', 'npm'),
    (err: unknown) => err instanceof LocalDevError && err.code === 'switch-failed',
  )
  assert.equal(existsSync(activeOverlay), true)
  assert.equal(installed.get('@miorin/dsh-atlas-demo')?.source, `link:${activeOverlay}`)
  assert.equal(installed.get('@miorin/dsh-atlas-demo')?.enabled, true)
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

test('detects and rebuilds stale full-local overlays and blocks destructive local -> npm switches on unreleased DSH trains', async t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'atlas-dev-stale-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))

  const profileDir = join(root, 'profiles', 'desktop')
  const workspaceDir = join(root, 'workspace')
  mkdirSync(profileDir, { recursive: true })

  const localAgg = join(workspaceDir, 'dsh-atlas-demo')
  createBundleDir(join(workspaceDir, 'member-a'), '@miorin/member-a', '0.1.2', {
    enginesDsh: '>=0.2.3-alpha.4 <0.2.4-0',
  })
  createBundleDir(localAgg, '@miorin/dsh-atlas-demo', '0.1.2', {
    enginesDsh: '>=0.2.3-alpha.4 <0.2.4-0',
    dependencies: { '@miorin/member-a': '0.1.2' },
    aggregate: { version: 1, runtimeRowId: 'dsh-atlas-demo', plugins: ['@miorin/member-a'] },
  })

  const { manager: baseManager, installed, ops } = createMemoryManager(profileDir, new Map())
  let simulateIncompatibleError = false
  const manager: PluginManagerLike = {
    ...baseManager,
    async listBundles() {
      const list = await baseManager.listBundles()
      return list.map(item => (
        simulateIncompatibleError && item.name === '@miorin/dsh-atlas-demo'
          ? { ...item, error: { code: 'incompatible-version' as const } }
          : item
      ))
    },
  }

  // Install initial 0.2.3 full-local overlay.
  await manager.installBundle(`link:${localAgg}`, { enabled: true })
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

  // Promote direct link to managed overlay.
  await manager.removeBundle('@miorin/dsh-atlas-demo')
  await manager.installBundle(`link:${localAgg}`, { enabled: true })
  const regDir = join(root, 'reg', 'demo@0.1.2')
  createBundleDir(regDir, '@miorin/dsh-atlas-demo', '0.1.2', {
    enginesDsh: '>=0.2.3-alpha.4 <0.2.4-0',
    dependencies: { '@miorin/member-a': '0.1.2' },
    aggregate: { version: 1, runtimeRowId: 'dsh-atlas-demo', plugins: ['@miorin/member-a'] },
  })
  const { manager: aggManager, installed: aggInstalled, ops: aggOps } = createMemoryManager(
    profileDir,
    new Map([['@miorin/dsh-atlas-demo@0.1.2', regDir]]),
  )
  let aggBundleError = false
  const wrappedAggManager: PluginManagerLike = {
    ...aggManager,
    async listBundles() {
      const list = await aggManager.listBundles()
      return list.map(item => (
        aggBundleError && item.name === '@miorin/dsh-atlas-demo'
          ? { ...item, error: { code: 'incompatible-version' as const } }
          : item
      ))
    },
  }
  await wrappedAggManager.installBundle('@miorin/dsh-atlas-demo@0.1.2', { enabled: true })
  const aggService = new LocalDevService({
    manager: wrappedAggManager,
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

  const freshOverlay = await aggService.switchSource('@miorin/dsh-atlas-demo', 'local')
  const oldOverlayDir = freshOverlay.activeOverlayDir!
  assert.equal(freshOverlay.overlayStale, undefined)
  assert.equal(freshOverlay.canSwitchToLocal, false)

  // Workspace checkout migrates to DSH 0.3.0-alpha.1 while overlay still carries 0.2.3 engines.dsh.
  createBundleDir(join(workspaceDir, 'member-a'), '@miorin/member-a', '0.1.2', {
    enginesDsh: '>=0.3.0-alpha.1 <0.3.1-0',
  })
  createBundleDir(localAgg, '@miorin/dsh-atlas-demo', '0.1.2', {
    enginesDsh: '>=0.3.0-alpha.1 <0.3.1-0',
    dependencies: { '@miorin/member-a': '0.1.2' },
    aggregate: { version: 1, runtimeRowId: 'dsh-atlas-demo', plugins: ['@miorin/member-a'] },
  })
  aggBundleError = true

  const staleStatus = await aggService.inspectBundle('@miorin/dsh-atlas-demo')
  assert.equal(staleStatus.overlayStale, true)
  assert.equal(staleStatus.canSwitchToLocal, true)

  // Trying local -> npm while npm has no 0.3.0-compatible release fails BEFORE removeBundle.
  aggOps.length = 0
  await assert.rejects(
    () => aggService.switchSource('@miorin/dsh-atlas-demo', 'npm'),
    (err: unknown) => err instanceof LocalDevError && err.code === 'switch-failed' && /0\.3\.0-alpha\.1/.test(err.message),
  )
  assert.deepEqual(aggOps, [])
  assert.equal(aggInstalled.get('@miorin/dsh-atlas-demo')?.source, `link:${oldOverlayDir}`)

  // Rebuilding in place via switchSource(..., 'local') writes new 0.3.0 overlay and GCs old overlay.
  aggBundleError = false
  const rebuilt = await aggService.switchSource('@miorin/dsh-atlas-demo', 'local')
  assert.notEqual(rebuilt.activeOverlayDir, oldOverlayDir)
  assert.equal(existsSync(oldOverlayDir), false)
  assert.equal(rebuilt.overlayStale, undefined)
  assert.equal(rebuilt.canSwitchToLocal, false)
  const rebuiltPkg = JSON.parse(readFileSync(join(rebuilt.activeOverlayDir!, 'package.json'), 'utf8')) as { engines?: { dsh?: string } }
  assert.equal(rebuiltPkg.engines?.dsh, '>=0.3.0-alpha.1 <0.3.1-0')

  // Offline local -> npm failure on a stale overlay whose previousSpec is rejected falls back to rebuilding fresh overlay.
  const staleOverlayDir = rebuilt.activeOverlayDir!
  writeFileSync(join(staleOverlayDir, 'package.json'), `${JSON.stringify({
    ...JSON.parse(readFileSync(join(staleOverlayDir, 'package.json'), 'utf8')),
    engines: { dsh: '>=0.2.3-alpha.4 <0.2.4-0' },
  }, null, 2)}\n`)
  const origAggInstall = wrappedAggManager.installBundle.bind(wrappedAggManager)
  wrappedAggManager.installBundle = async (spec, opts) => {
    if (!spec.startsWith('link:')) {
      return { application: 'failed', changed: false, error: { code: 'incompatible-version', diagnostic: 'npm 0.2.3 rejected' } }
    }
    const pkg = JSON.parse(readFileSync(join(spec.slice(5), 'package.json'), 'utf8')) as { engines?: { dsh?: string } }
    if (pkg.engines?.dsh?.includes('0.2.3')) {
      return { application: 'failed', changed: false, error: { code: 'incompatible-version', diagnostic: 'stale overlay rejected' } }
    }
    return origAggInstall(spec, opts)
  }
  const offlineService = new LocalDevService({
    manager: wrappedAggManager,
    profileDir,
    dshVersion: '0.3.0-alpha.1',
    getWorkspaceDir: () => workspaceDir,
    fetchImpl: (async () => { throw new Error('offline') }) as unknown as typeof fetch,
  })
  await assert.rejects(
    () => offlineService.switchSource('@miorin/dsh-atlas-demo', 'npm'),
    (err: unknown) => err instanceof LocalDevError && err.code === 'switch-failed',
  )
  const recovered = aggInstalled.get('@miorin/dsh-atlas-demo')
  assert.ok(recovered, 'bundle must remain installed after stale-overlay restore fallback')
  assert.notEqual(recovered.source, `link:${staleOverlayDir}`)
  const recoveredPkg = JSON.parse(readFileSync(join(recovered.source.slice(5), 'package.json'), 'utf8')) as { engines?: { dsh?: string } }
  assert.equal(recoveredPkg.engines?.dsh, '>=0.3.0-alpha.1 <0.3.1-0')
  assert.equal(existsSync(staleOverlayDir), false)

  // Suppress unused locals from initial setup block check.
  assert.equal(typeof service.overview, 'function')
  assert.equal(installed.size, 1)
  assert.equal(simulateIncompatibleError, false)
  assert.ok(ops.length > 0)
})
