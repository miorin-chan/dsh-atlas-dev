import assert from 'node:assert/strict'
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { syncMemberLinks, trackMemberLinks } from '../lib/member-hmr.js'
import { allocateOverlayDir } from '../lib/overlay-builder.js'

function link(target: string, path: string) {
  symlinkSync(target, path, process.platform === 'win32' ? 'junction' : 'dir')
}

async function setup(t: TestContext) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'atlas-member-hmr-')))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const profile = join(root, 'profiles', 'desktop')
  const modules = join(profile, 'node_modules')
  const workspace = join(root, 'checkouts')
  const local = join(workspace, 'one')
  const bundled = join(root, 'registry', 'two')
  mkdirSync(join(modules, '@demo'), { recursive: true })
  const aggregate = await allocateOverlayDir(profile, '@demo/pack')
  const nested = join(aggregate, 'node_modules', '@demo')
  const installed = join(modules, '@demo', 'pack')
  mkdirSync(nested, { recursive: true })
  for (const path of [local, bundled]) {
    mkdirSync(path, { recursive: true })
    writeFileSync(join(path, 'package.json'), JSON.stringify({ name: `@demo/${basename(path)}` }))
    link(path, join(nested, basename(path)))
  }
  writeFileSync(join(aggregate, 'package.json'), JSON.stringify({
    name: '@demo/pack', dsh: { aggregate: { plugins: ['@demo/one', '@demo/two'] } },
  }))
  link(aggregate, installed)
  const warnings: string[] = []
  const warn = (message: string) => warnings.push(message)
  const sync = () => syncMemberLinks(profile, workspace, warn)
  const aliases = () => readdirSync(modules).filter(n => n.startsWith('.dsh-atlas-hmr-')).map(n => join(modules, n))
  return { root, profile, modules, workspace, aggregate, installed, local, bundled, nested, warn, warnings, sync, aliases }
}

test('mixed overlay covers only declared workspace members, survives startup and retires on a source switch', async t => {
  const f = await setup(t)
  const extra = join(f.workspace, 'other')
  mkdirSync(extra)
  link(extra, join(f.nested, 'other'))
  await f.sync()
  const [alias] = f.aliases()
  assert.deepEqual(f.aliases().map(path => realpathSync(path)), [f.local])
  const inode = lstatSync(alias).ino
  await f.sync()
  assert.equal(lstatSync(alias).ino, inode)
  unlinkSync(join(f.nested, 'one'))
  link(f.bundled, join(f.nested, 'one'))
  await f.sync()
  assert.deepEqual(f.aliases(), [])
  assert.equal(realpathSync(f.installed), f.aggregate)
  assert.equal(realpathSync(join(f.nested, 'one')), f.bundled)
  assert.deepEqual(f.warnings, [])
})

test('a direct profile link takes priority and remains untouched when Atlas is disabled', async t => {
  const f = await setup(t)
  const direct = join(f.modules, 'one')
  link(f.local, direct)
  const tracker = trackMemberLinks(f.profile, () => f.workspace, f.warn)
  await tracker.refresh()
  assert.deepEqual(f.aliases(), [])
  unlinkSync(direct)
  await tracker.refresh()
  assert.equal(f.aliases().length, 1)
  link(f.local, direct)
  await tracker.refresh()
  assert.deepEqual(f.aliases(), [])
  await tracker.dispose()
  assert.equal(realpathSync(direct), f.local)
  assert.deepEqual(f.warnings, [])
})

test('refresh repairs missing links, serializes updates and cannot recreate links after disposal', async t => {
  const f = await setup(t)
  let workspace = f.workspace
  const tracker = trackMemberLinks(f.profile, () => workspace, f.warn)
  await tracker.refresh()
  unlinkSync(f.aliases()[0])
  await Promise.all([tracker.refresh(), tracker.refresh()])
  assert.equal(f.aliases().length, 1)
  workspace = ''
  await tracker.refresh()
  assert.deepEqual(f.aliases(), [])
  workspace = f.workspace
  await tracker.refresh()
  assert.equal(f.aliases().length, 1)
  await Promise.all([tracker.refresh(), tracker.dispose()])
  await tracker.refresh()
  assert.deepEqual(f.aliases(), [])
  assert.deepEqual(f.warnings, [])
})

test('a collision or a substituted symlink is never overwritten or unlinked', async t => {
  const f = await setup(t)
  await f.sync()
  const [path] = f.aliases()
  unlinkSync(path)
  writeFileSync(path, 'belongs to another tool')
  await f.sync()
  assert.match(f.warnings[0], /EEXIST/)
  assert.equal(readFileSync(path, 'utf8'), 'belongs to another tool')
  unlinkSync(path)
  link(f.bundled, path)
  await f.sync()
  await syncMemberLinks(f.profile, '', f.warn)
  assert.equal(realpathSync(path), f.bundled)
})

test('wrong package identity and removed checkouts cannot leave active links', async t => {
  const f = await setup(t)
  await f.sync()
  writeFileSync(join(f.local, 'package.json'), JSON.stringify({ name: '@demo/not-one' }))
  await f.sync()
  assert.deepEqual(f.aliases(), [])
  assert.match(f.warnings[0], /Unexpected package/)
  writeFileSync(join(f.local, 'package.json'), JSON.stringify({ name: '@demo/one' }))
  await f.sync()
  assert.equal(f.aliases().length, 1)
  rmSync(f.local, { recursive: true })
  await f.sync()
  assert.deepEqual(f.aliases(), [])
  unlinkSync(f.installed)
  await f.sync()
  assert.deepEqual(f.aliases(), [])
})

test('direct local aggregates work, unrelated package trees and redirected profile directories are excluded', async t => {
  const f = await setup(t)
  unlinkSync(f.installed)
  for (const parent of [f.root, f.workspace]) {
    const pack = join(parent, 'pack')
    mkdirSync(join(pack, 'node_modules', '@demo'), { recursive: true })
    writeFileSync(join(pack, 'package.json'), readFileSync(join(f.aggregate, 'package.json')))
    link(f.local, join(pack, 'node_modules', '@demo', 'one'))
    link(pack, f.installed)
    await f.sync()
    assert.equal(f.aliases().length, parent === f.workspace ? 1 : 0)
    unlinkSync(f.installed)
  }
  await f.sync()
  assert.deepEqual(f.aliases(), [])
  const other = join(f.root, 'redirected')
  mkdirSync(other)
  link(f.modules, join(other, 'node_modules'))
  await assert.rejects(syncMemberLinks(other, f.workspace, f.warn), /Refusing redirected/)
})
