import { createHash } from 'node:crypto'
import { lstat, readdir, readFile, readlink, realpath, symlink, unlink } from 'node:fs/promises'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { isInside, parseAggregateMetadata, validateWorkspaceDir } from './bundle-inspector.js'
import { isPackageName, packageBasename } from './local-dev-types.js'
import { isManagedOverlayDir } from './overlay-builder.js'

// DSH compares loaded Host files below direct profile links on recomposition.
// A private name leaves both package resolution and the aggregate's member links intact.
const PREFIX = '.dsh-atlas-hmr-'
const linkName = (target: string) => PREFIX + createHash('sha256').update(target).digest('hex')
type Warn = (message: string) => void

async function directLinks(modules: string): Promise<string[]> {
  const links: string[] = []
  for (const entry of await readdir(modules, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) links.push(entry.name)
    else if (entry.isDirectory() && entry.name.startsWith('@')) {
      for (const child of await readdir(join(modules, entry.name), { withFileTypes: true })) {
        if (child.isSymbolicLink()) links.push(`${entry.name}/${child.name}`)
      }
    }
  }
  return links
}

async function manifest(root: string): Promise<Record<string, unknown>> {
  return JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
}

async function memberRoots(profile: string, workspace: string, links: Map<string, string>, warn: Warn) {
  const wanted = new Set<string>()
  const covered = [profile, ...links.values()]
  for (const [name, root] of links) {
    if (!isPackageName(name)) continue
    if (root !== join(workspace, packageBasename(name)) && !await isManagedOverlayDir(profile, name, root)) continue
    try {
      // A profile alias can already cover a member without naming an aggregate.
      const data = await manifest(root)
      if (data?.name !== name) continue
      const aggregate = parseAggregateMetadata(data, name)
      for (const member of aggregate?.plugins ?? []) {
        const link = join(root, 'node_modules', member)
        if (!(await lstat(link).catch(() => undefined))?.isSymbolicLink()) continue
        const target = await realpath(link).catch(() => undefined)
        if (!target || dirname(target) !== workspace || covered.some(parent => isInside(parent, target))) continue
        if (await realpath(join(workspace, packageBasename(member))).catch(() => undefined) !== target) continue
        try {
          if ((await manifest(target))?.name !== member) throw new Error(`Unexpected package at ${target}`)
          wanted.add(target)
        } catch (error) {
          warn(`${member}: ${String(error)}`)
        }
      }
    } catch (error) {
      warn(`${name}: ${String(error)}`)
    }
  }
  return wanted
}

/** Reconstruct ownership from the link itself, including after a crash or a deleted checkout. */
export async function syncMemberLinks(profileDir: string, workspaceDir: string, warn: Warn): Promise<void> {
  const profile = await realpath(profileDir)
  const modules = join(profile, 'node_modules')
  if (await realpath(modules) !== modules) throw new Error(`Refusing redirected ${modules}`)
  const external = new Map<string, string>()
  const owned = new Map<string, string>()
  for (const name of await directLinks(modules)) {
    const path = join(modules, name)
    if (name.startsWith(PREFIX)) {
      const target = await readlink(path)
      if (isAbsolute(target) && name === linkName(resolve(target))) owned.set(resolve(target), path)
    } else if (workspaceDir.trim()) {
      const target = await realpath(path).catch(() => undefined)
      if (target) external.set(name, target)
    }
  }
  const workspace = workspaceDir.trim() && await validateWorkspaceDir(workspaceDir).catch(error => {
    warn(String(error))
    return undefined
  })
  const wanted = workspace ? await memberRoots(profile, workspace, external, warn) : new Set<string>()
  for (const target of wanted) {
    if (owned.has(target)) continue
    try {
      await symlink(target, join(modules, linkName(target)), process.platform === 'win32' ? 'junction' : 'dir')
    } catch (error) {
      warn(`Cannot register Host reload for ${target}: ${String(error)}`)
    }
  }
  for (const [target, path] of owned) {
    if (wanted.has(target)) continue
    try {
      const current = await readlink(path)
      if (isAbsolute(current) && resolve(current) === target) await unlink(path)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') warn(`Cannot retire ${path}: ${String(error)}`)
    }
  }
}

/** Serialize overlapping profile updates and drain them before disposal. */
export function trackMemberLinks(profile: string, workspace: () => string, warn: Warn) {
  let pending = Promise.resolve()
  let queued = false
  let disposed = false
  function refresh() {
    if (disposed || queued) return pending
    queued = true
    pending = pending.then(async () => {
      queued = false
      if (!disposed) await syncMemberLinks(profile, workspace(), warn)
    }).catch(error => warn(`Host reload links: ${String(error)}`))
    return pending
  }
  refresh()
  return {
    refresh,
    async dispose() {
      disposed = true
      await pending
      await syncMemberLinks(profile, '', warn).catch(error => warn(`Host reload cleanup: ${String(error)}`))
    },
  }
}
