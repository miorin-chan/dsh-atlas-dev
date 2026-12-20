// Run `node fixtures/check-host-reload.mjs` in DSH with Atlas Dev already built.
// Add --control to reproduce stale nested imports without Atlas Dev on DSH 0.3.0-rc.4.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { readCheckedBundle } from '../lib/bundle-inspector.js'
import { buildLocalOverlay } from '../lib/overlay-builder.js'

const { DSH_INSTALL_DIR, DSH_NODE_EXECUTABLE } = process.env
assert.ok(DSH_INSTALL_DIR && DSH_NODE_EXECUTABLE, 'Run inside a DSH installation')
const args = process.argv.slice(2)
const profile = 'atlas-check'
const member = '@fixture/dsh-reload-member'
const aggregate = '@fixture/dsh-atlas-reload'
const atlasDev = '@miorin/dsh-atlas-dev'
const control = args.includes('--control')
const here = fileURLToPath(import.meta.url)
const checkout = resolve(dirname(here), '..')

if (!args.includes('--child')) {
  const base = realpathSync(tmpdir())
  const root = mkdtempSync(join(base, 'atlas-host-reload-'))
  try {
    const launch = (...flags) => spawnSync(DSH_NODE_EXECUTABLE, ['--expose-internals', here, '--child', ...flags], {
      cwd: root, stdio: 'inherit', timeout: 60000, killSignal: 'SIGKILL',
      env: {
        PATH: process.env.PATH, TMPDIR: base, DSH_INSTALL_DIR, DSH_NODE_EXECUTABLE, ELECTRON_RUN_AS_NODE: '1',
        DSH_HOME: join(root, 'home'), DSH_TELEMETRY_DISABLED: '1',
      },
    })
    for (const flags of control ? [['--control']] : [[], ['--restart']]) {
      const child = launch(...flags)
      if (child.error) throw child.error
      assert.equal(child.status, 0, `DSH host reload child exited with ${child.status ?? child.signal}`)
    }
  } finally {
    assert.equal(dirname(realpathSync(root)), base)
    assert.equal(realpathSync(root), root)
    rmSync(root, { recursive: true })
  }
} else {
  const root = process.cwd()
  assert.match(root, /atlas-host-reload-\w+$/)
  assert.equal(dirname(root), realpathSync(tmpdir()))
  assert.equal(process.env.DSH_HOME, join(root, 'home'))
  await run(root)
}

async function run(root) {
  const load = createRequire(join(DSH_INSTALL_DIR, 'package.json'))
  const { runProfile } = load('@deepseek-ai/dsh/profile-boot')
  const { initProfile, resolveProfileDir, getDshRuntimeVersion } = load('@deepseek-ai/dsh-app-boot')
  const { createLaunchEnvironmentSnapshot } = load('@deepseek-ai/dsh-launch-environment')
  const dir = resolveProfileDir(profile)
  assert.equal(dir, join(root, 'home', 'profiles', profile))
  const workspaceDir = join(root, 'workspace')
  const runtimeRowId = 'dsh-atlas-reload'
  const memberId = 'dsh-reload-member'
  const bundle = { patch: './cordis.patch.yml' }
  const memberDir = join(workspaceDir, memberId)
  const modules = join(dir, 'node_modules')
  const patch = join(root, 'services.yml')
  const boot = () => runProfile({
    environment: createLaunchEnvironmentSnapshot([{ source: 'process', values: process.env }]),
    profile, args: [], patchFiles: [patch],
  })
  const links = () => readdirSync(modules).filter(n => n.startsWith('.dsh-atlas-hmr-'))
  const checkLink = async () => {
    for (let i = 0; i < 100 && !links().length; i++) await delay(50)
    assert.deepEqual(links().map(n => realpathSync(join(modules, n))), [memberDir])
  }
  if (args.includes('--restart')) {
    assert.deepEqual(links(), [])
    const { ctx } = await boot()
    try {
      await checkLink()
      assert.equal(ctx.get('atlasFixture')?.version(), 'v2')
      const entry = join(memberDir, 'index.js')
      writeFileSync(entry, readFileSync(entry, 'utf8').replace('() => value', "() => value + '-new-entry'"))
      const result = await ctx.get('pluginManager').setPluginEnabled(`include:${memberId}`, true)
      assert.equal(result.application, 'applied')
      assert.equal(ctx.get('atlasFixture')?.version(), 'v2-new-entry')
      console.log('Independent restart restored monitoring and loaded a changed Host entry')
    } finally {
      await ctx.fiber.dispose()
      assert.deepEqual(links(), [])
    }
    return
  }
  initProfile(dir, [])
  const aggregateDir = join(workspaceDir, runtimeRowId)
  function makePackage(folder, name, id, source, metadata = {}) {
    mkdirSync(folder, { recursive: true })
    writeFileSync(join(folder, 'package.json'), JSON.stringify({
      name, version: '1.0.0', type: 'module', exports: { '.': './index.js' }, dsh: { bundle }, ...metadata,
    }))
    writeFileSync(join(folder, 'cordis.patch.yml'), `- insert:\n    - id: ${id}\n      name: '${name}'\n`)
    writeFileSync(join(folder, 'index.js'), source)
  }
  makePackage(aggregateDir, aggregate, runtimeRowId, 'export function apply() {}', {
    dependencies: { [member]: '1.0.0' },
    dsh: { bundle, aggregate: { version: 1, runtimeRowId, plugins: [member] } },
  })
  makePackage(memberDir, member, memberId, `
    import { value } from './lib/version.js'
    export function apply(ctx) {
      ctx.provide('atlasFixture', { version: () => value })
    }
  `)
  mkdirSync(join(memberDir, 'lib'))
  // Change the file size as well so timestamp granularity cannot mask a change.
  const update = version => writeFileSync(join(memberDir, 'lib/version.js'),
    `export const value = '${version}'\n${version === 'v1' ? '' : '// rebuilt\n'}`)
  update('v1')
  const { overlayDir } = await buildLocalOverlay({
    profileDir: dir, workspaceDir, baseBundle: await readCheckedBundle(aggregateDir, aggregate),
  })
  const packages = control ? [overlayDir] : [checkout, overlayDir]
  const install = spawnSync('dsh', ['plugin', '--profile', profile, 'add', ...packages.map(p => `link:${p}`)], {
    cwd: root, timeout: 30000, encoding: 'utf8',
    env: { PATH: process.env.PATH, DSH_HOME: process.env.DSH_HOME, DSH_TELEMETRY_DISABLED: '1' },
  })
  if (install.error) throw install.error
  assert.equal(install.status, 0, install.stderr + install.stdout)
  assert.equal(realpathSync(join(modules, aggregate, 'node_modules', member)), memberDir)
  // Only carrier-neutral registries and the real plugin manager. HMR watches no source directories.
  writeFileSync(patch, JSON.stringify([
    { insert: [
      { id: 'timer', name: '@deepseek-ai/cordis-plugin-timer' },
      { id: 'hmr', name: '@deepseek-ai/dsh-hmr', config: { root: [] } },
      { id: 'plugin-manager', name: '@deepseek-ai/dsh-plugin-manager' },
      { id: 'connection', name: '@deepseek-ai/dsh-client-connection' },
    ] },
    ...(control ? [] : [{ id: 'dsh-atlas-dev', config: { localWorkspaceDir: workspaceDir } }]),
  ]))
  const { ctx } = await boot()
  try {
    const manager = ctx.get('pluginManager')
    assert.ok(manager && ctx.get('hmr') && ctx.get('connection'))
    const lookup = async name => (await manager.listPlugins()).find(row => row.moduleName === name)
    const toggle = async (name, enabled) => {
      const entry = await lookup(name)
      assert.ok(entry, `Missing ${name}`)
      const result = await manager.setPluginEnabled(entry.entryId, enabled)
      assert.equal(result.application, 'applied', JSON.stringify(result))
      assert.equal((await lookup(name)).enabled, enabled)
    }
    const version = () => ctx.get('atlasFixture')?.version()
    assert.equal(version(), 'v1')
    if (!control) {
      assert.equal((await lookup(atlasDev))?.fiberPhase, 'active')
      await checkLink()
    } else assert.deepEqual(links(), [])
    await toggle(member, true)
    const original = ctx.get('atlasFixture')
    const settings = () => readFileSync(join(dir, 'cordis.patch.yml'))
    const before = settings()
    update('v2')
    assert.equal(version(), 'v1')
    await toggle(member, true)
    assert.deepEqual(settings(), before)
    console.log(`DSH ${getDshRuntimeVersion()} nested lib change, same enabled state: v1 → ${version()}`)
    if (control) {
      assert.equal(version(), 'v1')
      assert.equal(ctx.get('atlasFixture'), original)
      return
    }
    assert.equal(version(), 'v2')
    assert.notEqual(ctx.get('atlasFixture'), original)
    await toggle(member, false)
    assert.equal(version(), undefined)
    await toggle(member, true)
    assert.equal(version(), 'v2')
    await toggle(atlasDev, false)
    assert.deepEqual(links(), [])
    assert.equal(version(), 'v2')
    await toggle(atlasDev, true)
    await checkLink()
    assert.equal(version(), 'v2')
    console.log('Member and Atlas Dev disabled and re-enabled with v2, direct link restored')
  } finally {
    await ctx.fiber.dispose()
    assert.deepEqual(links(), [])
  }
}
