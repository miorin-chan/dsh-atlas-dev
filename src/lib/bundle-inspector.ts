import { glob, readdir, readFile, realpath, stat } from 'node:fs/promises'
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import {
  isPackageName,
  LocalDevError,
  packageBasename,
  type UninstalledCheckout,
  type WorkspaceBundleMeta,
} from './local-dev-types.js'

const EXACT_VERSION = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[a-z-][a-z\d-]*)(?:\.(?:0|[1-9]\d*|\d*[a-z-][a-z\d-]*))*)?(?:\+[a-z\d-]+(?:\.[a-z\d-]+)*)?$/i
const EXCLUDED_ENTRIES = new Set(['node_modules', '.git', '.cordis'])
const MAX_MANIFEST_BYTES = 256 * 1024
const MAX_LOCALE_BYTES = 64 * 1024
const MAX_ICON_BYTES = 256 * 1024
const LOCALE_FILE_PATTERN = /^([a-z]{2,8}(?:-[a-z0-9]{1,8})*)\.json$/i
const ICON_MEDIA_TYPES = new Map([
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
])

export interface CheckedBundle {
  readonly root: string
  readonly name: string
  readonly version: string
}

export interface ScannedWorkspaceBundle {
  readonly packageName: string
  readonly meta?: WorkspaceBundleMeta
  readonly checkout: UninstalledCheckout
  readonly pureMetaCarrier: boolean
  readonly dependencies: readonly string[]
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

function isMissing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT'
}

function isInside(parent: string, child: string): boolean {
  const rel = relative(parent, child)
  return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${sep}`))
}

function hasExcludedSegment(path: string): boolean {
  return path.split(sep).some(part => EXCLUDED_ENTRIES.has(part))
}

function resolveInside(root: string, value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '' || /[\\\0]/.test(value)
    || isAbsolute(value) || /^[a-z]:/i.test(value)
    || value.split('/').some(part => part === '..' || EXCLUDED_ENTRIES.has(part))) {
    throw new Error(`${label} must name a relative file inside ${root}: ${JSON.stringify(value)}`)
  }
  const target = resolve(root, value)
  if (target === root || !isInside(root, target)) {
    throw new Error(`${label} escapes ${root}: ${value}`)
  }
  return target
}

async function checkedFile(root: string, value: unknown, label: string): Promise<string> {
  const path = resolveInside(root, value, label)
  try {
    const actual = await realpath(path)
    if (!isInside(root, actual) || hasExcludedSegment(relative(root, actual)) || !(await stat(actual)).isFile()) {
      throw new Error(`${label} must resolve to a file inside ${root}: ${path}`)
    }
  } catch (error) {
    if (isMissing(error)) throw new Error(`${label} not found: ${path}`, { cause: error })
    throw error
  }
  return path
}

async function checkExport(root: string, value: unknown, label: string): Promise<void> {
  if (value === null) return
  if (typeof value === 'string') {
    if (!value.startsWith('./')) throw new Error(`${label} must start with "./": ${value}`)
    resolveInside(root, value, label)
    if (!value.includes('*')) {
      await checkedFile(root, value, label)
      return
    }
    const pattern = value.slice(2).split('/').map(seg => seg === '*' ? '**/*' : seg).join('/')
    let found = false
    for await (const match of glob(pattern, { cwd: root, exclude: ['**/node_modules', '**/.git'] })) {
      await checkedFile(root, match, label)
      found = true
    }
    if (!found) throw new Error(`${label} matches no built files for ${value}`)
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) await checkExport(root, item, label)
    return
  }
  const conditions = asRecord(value)
  if (!conditions) throw new Error(`${label} must be an export target`)
  for (const [key, target] of Object.entries(conditions)) {
    if (key === 'types' || key.startsWith('types@')) continue
    await checkExport(root, target, label === 'exports' ? `exports[${JSON.stringify(key)}]` : label)
  }
}

export async function readCheckedBundle(dir: string, expectedName?: string): Promise<CheckedBundle> {
  const root = await realpath(dir)
  const manifestPath = await checkedFile(root, 'package.json', 'package.json')
  let manifest: Record<string, unknown> | undefined
  try {
    manifest = asRecord(JSON.parse(await readFile(manifestPath, 'utf8')))
  } catch (error) {
    throw new Error(`Invalid JSON in ${manifestPath}: ${error instanceof Error ? error.message : String(error)}`, { cause: error })
  }
  if (!manifest || !isPackageName(manifest.name) || typeof manifest.version !== 'string' || !EXACT_VERSION.test(manifest.version)) {
    throw new Error(`${manifestPath} must declare a valid package name and exact semver version`)
  }
  if (expectedName !== undefined && manifest.name !== expectedName) {
    throw new Error(`${manifestPath} declares ${manifest.name}, expected ${expectedName}`)
  }

  const dsh = asRecord(manifest.dsh)
  const patchRaw = asRecord(dsh?.bundle)?.patch
  const patchRelativePaths = Array.isArray(patchRaw) ? patchRaw : [patchRaw]
  if (patchRelativePaths.length === 0 || !patchRelativePaths.every((p): p is string => typeof p === 'string')) {
    throw new Error(`${manifest.name}: package.json must declare dsh.bundle.patch`)
  }
  await Promise.all(patchRelativePaths.map(p => checkedFile(root, p, `${manifest.name} patch`)))

  if (manifest.exports !== undefined) {
    await checkExport(root, manifest.exports, 'exports')
  } else if (manifest.main !== undefined) {
    await checkedFile(root, manifest.main, `${manifest.name} main`)
  }

  if (dsh?.client !== undefined) {
    const client = asRecord(manifest.exports)?.['./client']
    const target = typeof client === 'string' ? client : asRecord(client)?.default
    if (typeof target !== 'string') {
      throw new Error(`${manifest.name}: dsh.client requires a built ./client export`)
    }
  }
  if (manifest.icon !== undefined) {
    await checkedFile(root, manifest.icon, `${manifest.name} icon`)
  }

  return { root, name: manifest.name, version: manifest.version }
}

export async function validateWorkspaceDir(workspaceDir: string): Promise<string> {
  const trimmed = workspaceDir.trim()
  if (trimmed === '') throw new LocalDevError('no-workspace-dir', 'Local workspace directory is not configured')
  if (!isAbsolute(trimmed) || /[\u0000-\u001f]/u.test(trimmed)) {
    throw new LocalDevError('invalid-request', `Workspace directory must be an absolute path: ${workspaceDir}`)
  }
  try {
    const resolved = await realpath(trimmed)
    if (!(await stat(resolved)).isDirectory()) {
      throw new LocalDevError('missing-checkout', `${resolved} is not a directory`)
    }
    return resolved
  } catch (error) {
    if (error instanceof LocalDevError) throw error
    throw new LocalDevError('missing-checkout', `${trimmed}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

export async function inspectSiblingCheckout(workspaceDir: string, packageName: string): Promise<CheckedBundle> {
  const realWorkspace = await validateWorkspaceDir(workspaceDir)
  const candidate = join(realWorkspace, packageBasename(packageName))
  let realCandidate: string
  try {
    realCandidate = await realpath(candidate)
  } catch (error) {
    if (isMissing(error)) throw new LocalDevError('missing-checkout', candidate)
    throw new LocalDevError('invalid-checkout', `${candidate}: ${error instanceof Error ? error.message : String(error)}`)
  }
  if (dirname(realCandidate) !== realWorkspace) {
    throw new LocalDevError('invalid-checkout', `${candidate} must resolve directly inside ${realWorkspace}`)
  }
  try {
    return await readCheckedBundle(realCandidate, packageName)
  } catch (error) {
    throw new LocalDevError('invalid-checkout', `${realCandidate}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

function hasCodeExport(value: unknown): boolean {
  if (typeof value === 'string') return true
  if (Array.isArray(value)) return value.length > 0
  const exportsMap = asRecord(value)
  if (!exportsMap) return false
  return Object.hasOwn(exportsMap, '.') || Object.hasOwn(exportsMap, './client')
}

async function readPassiveIcon(root: string, manifest: Record<string, unknown>): Promise<string | undefined> {
  const manifestIcon = typeof manifest.icon === 'string' && manifest.icon.trim() !== ''
    ? manifest.icon
    : undefined
  const exportedIcon = asRecord(manifest.exports)?.['./icon']
  const iconSpec = manifestIcon
    ?? (typeof exportedIcon === 'string'
      ? exportedIcon
      : typeof asRecord(exportedIcon)?.default === 'string'
        ? asRecord(exportedIcon)!.default as string
        : undefined)
  if (iconSpec === undefined) return undefined
  try {
    const target = await checkedFile(root, iconSpec, 'icon')
    const actual = await realpath(target)
    const mediaType = ICON_MEDIA_TYPES.get(extname(actual).toLowerCase())
    if (mediaType === undefined) return undefined
    const info = await stat(actual)
    if (!info.isFile() || info.size > MAX_ICON_BYTES) return undefined
    const bytes = await readFile(actual)
    if (bytes.length > MAX_ICON_BYTES) return undefined
    return `data:${mediaType};base64,${bytes.toString('base64')}`
  } catch {
    return undefined
  }
}

async function readPassiveBundleMeta(
  root: string,
  manifest: Record<string, unknown>,
): Promise<WorkspaceBundleMeta | undefined> {
  const titles: Record<string, string> = {}
  const descriptions: Record<string, string> = {}
  const localeCandidate = join(root, 'locale')
  try {
    const localeDir = await realpath(localeCandidate)
    if (dirname(localeDir) === root && (await stat(localeDir)).isDirectory()) {
      const files = await readdir(localeDir, { withFileTypes: true })
      for (const file of files) {
        const match = LOCALE_FILE_PATTERN.exec(file.name)
        if (!match) continue
        const lang = match[1].toLowerCase()
        try {
          const path = await checkedFile(root, `locale/${file.name}`, `locale/${file.name}`)
          const actual = await realpath(path)
          const info = await stat(actual)
          if (!info.isFile() || info.size > MAX_LOCALE_BYTES) continue
          const parsed = asRecord(JSON.parse(await readFile(actual, 'utf8')))
          const meta = asRecord(parsed?.meta)
          if (typeof meta?.title === 'string' && meta.title.trim() !== '') {
            titles[lang] = meta.title.trim()
          }
          if (typeof meta?.description === 'string' && meta.description.trim() !== '') {
            descriptions[lang] = meta.description.trim()
          }
        } catch {
          // Skip malformed or escaping locale files without dropping the bundle.
        }
      }
    }
  } catch {
    // Missing or unreadable locale directory is optional.
  }

  const titleKeys = Object.keys(titles)
  const title = titleKeys.length > 0
    ? { ...titles, en: titles.en ?? titles.zh ?? titles[titleKeys[0]] }
    : undefined

  const pkgDesc = typeof manifest.description === 'string' && manifest.description.trim() !== ''
    ? manifest.description.trim()
    : undefined
  const descriptionKeys = Object.keys(descriptions)
  const description = descriptionKeys.length > 0
    ? { ...descriptions, en: descriptions.en ?? pkgDesc ?? descriptions.zh ?? descriptions[descriptionKeys[0]] }
    : pkgDesc

  const icon = await readPassiveIcon(root, manifest)
  if (title === undefined && description === undefined && icon === undefined) return undefined
  return {
    ...(title !== undefined ? { title } : {}),
    ...(description !== undefined ? { description } : {}),
    ...(icon !== undefined ? { icon } : {}),
  }
}

export async function scanWorkspaceBundles(realWorkspaceDir: string): Promise<ScannedWorkspaceBundle[]> {
  const entries = (await readdir(realWorkspaceDir, { withFileTypes: true }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  const found = new Map<string, { readonly dirName: string; readonly bundle: ScannedWorkspaceBundle }>()

  for (const entry of entries) {
    if (entry.name.startsWith('.') || EXCLUDED_ENTRIES.has(entry.name)) continue
    if (!entry.isDirectory() && !entry.isSymbolicLink()) continue

    const candidate = join(realWorkspaceDir, entry.name)
    let realCandidate: string
    try {
      realCandidate = await realpath(candidate)
      if (dirname(realCandidate) !== realWorkspaceDir || !(await stat(realCandidate)).isDirectory()) {
        continue
      }
    } catch {
      continue
    }

    let manifest: Record<string, unknown> | undefined
    try {
      const manifestPath = await checkedFile(realCandidate, 'package.json', 'package.json')
      const actualManifest = await realpath(manifestPath)
      const info = await stat(actualManifest)
      if (!info.isFile() || info.size > MAX_MANIFEST_BYTES) continue
      manifest = asRecord(JSON.parse(await readFile(actualManifest, 'utf8')))
    } catch {
      continue
    }
    if (!manifest || !isPackageName(manifest.name)) continue
    const dsh = asRecord(manifest.dsh)
    if (asRecord(dsh?.bundle) === undefined) continue

    const packageName = manifest.name
    const hasRuntimeEntry = manifest.main !== undefined
      || dsh?.client !== undefined
      || hasCodeExport(manifest.exports)
    const dependencies = Object.keys(asRecord(manifest.dependencies) ?? {}).filter(isPackageName)
    const pureMetaCarrier = !hasRuntimeEntry && dependencies.length > 0

    let checkout: UninstalledCheckout
    try {
      const checked = await readCheckedBundle(realCandidate, packageName)
      checkout = { status: 'ready', dir: checked.root, version: checked.version }
    } catch (error) {
      const version = typeof manifest.version === 'string' && EXACT_VERSION.test(manifest.version)
        ? manifest.version
        : undefined
      checkout = {
        status: 'invalid',
        dir: realCandidate,
        ...(version !== undefined ? { version } : {}),
        issue: error instanceof Error ? error.message : String(error),
      }
    }

    const meta = await readPassiveBundleMeta(realCandidate, manifest)
    const scanned: ScannedWorkspaceBundle = {
      packageName,
      ...(meta !== undefined ? { meta } : {}),
      checkout,
      pureMetaCarrier,
      dependencies,
    }
    const existing = found.get(packageName)
    const canonicalDirName = packageBasename(packageName)
    if (existing === undefined || (existing.dirName !== canonicalDirName && entry.name === canonicalDirName)) {
      found.set(packageName, { dirName: entry.name, bundle: scanned })
    }
  }

  return [...found.values()]
    .map(item => item.bundle)
    .sort((a, b) => (a.packageName < b.packageName ? -1 : a.packageName > b.packageName ? 1 : 0))
}

export function resolveBundleRootFromInfo(profileDir: string, bundle: { readonly name: string; readonly source?: string }): string {
  if (bundle.source?.startsWith('link:')) {
    return bundle.source.slice(5)
  }
  return join(profileDir, 'node_modules', ...bundle.name.split('/'))
}
