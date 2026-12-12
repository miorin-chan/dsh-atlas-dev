import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { NPM_REGISTRY } from './local-dev-types.js'

const DEFAULT_LOOKUP_TIMEOUT_MS = 10_000

const SEMVER_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/
const NUMERIC_ID_RE = /^(?:0|[1-9]\d*)$/
const COMPARATOR_RE = /^(>=|<=|>|<|=)?(.+)$/

export interface ParsedSemver {
  readonly major: number
  readonly minor: number
  readonly patch: number
  readonly prerelease: readonly (number | string)[]
}

export interface RegistryConfigLike {
  readonly registry: string | null
  readonly fallbackRegistries: readonly string[]
  readonly resolved: string | null
}

export interface RegistryInstallTarget {
  readonly spec: string
  readonly registry: string
  readonly incompatibleWithRuntime?: boolean
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

export function parseSemver(raw: string): ParsedSemver | undefined {
  const match = SEMVER_RE.exec(raw.trim())
  if (match === null) return undefined
  const prerelease = match[4] === undefined
    ? []
    : match[4].split('.').map(part => (NUMERIC_ID_RE.test(part) ? Number(part) : part))
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease,
  }
}

function compareParsed(a: ParsedSemver, b: ParsedSemver): number {
  if (a.major !== b.major) return a.major - b.major
  if (a.minor !== b.minor) return a.minor - b.minor
  if (a.patch !== b.patch) return a.patch - b.patch
  const aLen = a.prerelease.length
  const bLen = b.prerelease.length
  if (aLen === 0 && bLen === 0) return 0
  if (aLen === 0) return 1
  if (bLen === 0) return -1
  const common = Math.min(aLen, bLen)
  for (let i = 0; i < common; i += 1) {
    const left = a.prerelease[i]!
    const right = b.prerelease[i]!
    if (left === right) continue
    if (typeof left === 'number' && typeof right === 'number') return left - right
    if (typeof left === 'number') return -1
    if (typeof right === 'number') return 1
    return left < right ? -1 : 1
  }
  return aLen - bLen
}

export function compareSemver(a: string, b: string): number {
  const left = parseSemver(a)
  const right = parseSemver(b)
  if (left === undefined || right === undefined) {
    throw new Error(`Invalid SemVer comparison: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`)
  }
  return compareParsed(left, right)
}

/**
 * Evaluate simple `engines.dsh` ranges (`||` clauses of space-separated `>=`, `>`, `<=`, `<`, `=`, exact, or `*`).
 * Prereleases participate in comparator checks, matching DSH's `evaluatePluginCompatibility`.
 */
export function satisfiesDshRange(dshVersion: string, range: string): boolean {
  const current = parseSemver(dshVersion)
  if (current === undefined) return false
  const trimmed = range.trim()
  if (trimmed === '') return false
  const clauses = trimmed.split(/\s*\|\|\s*/)
  for (const clause of clauses) {
    const tokens = clause.trim().split(/\s+/).filter(Boolean)
    if (tokens.length === 0) continue
    let clauseMatched = true
    for (const token of tokens) {
      if (token === '*') continue
      const match = COMPARATOR_RE.exec(token)
      if (match === null) {
        clauseMatched = false
        break
      }
      const op = match[1] ?? '='
      const target = parseSemver(match[2]!)
      if (target === undefined) {
        clauseMatched = false
        break
      }
      const cmp = compareParsed(current, target)
      const ok = op === '>=' ? cmp >= 0
        : op === '>' ? cmp > 0
          : op === '<=' ? cmp <= 0
            : op === '<' ? cmp < 0
              : cmp === 0
      if (!ok) {
        clauseMatched = false
        break
      }
    }
    if (clauseMatched) return true
  }
  return false
}

export async function readDshRuntimeVersion(installAnchor: string | undefined): Promise<string | undefined> {
  if (typeof installAnchor !== 'string' || installAnchor.trim() === '') return undefined
  const manifestPath = installAnchor.endsWith('.json') ? installAnchor : join(installAnchor, 'package.json')
  try {
    const manifest = asRecord(JSON.parse(await readFile(manifestPath, 'utf8')))
    const version = manifest?.version
    return typeof version === 'string' && parseSemver(version) !== undefined ? version.trim() : undefined
  } catch {
    return undefined
  }
}

function normalizeRegistryUrl(raw: string | null | undefined): string | undefined {
  if (typeof raw !== 'string' || raw.trim() === '') return undefined
  try {
    const url = new URL(raw.trim())
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined
    const href = url.href
    return href.endsWith('/') ? href : `${href}/`
  } catch {
    return undefined
  }
}

export function resolveRegistryList(registries?: RegistryConfigLike): string[] {
  const candidates = [
    registries?.registry ?? registries?.resolved ?? NPM_REGISTRY,
    ...(registries?.fallbackRegistries ?? []),
  ]
  const out: string[] = []
  for (const candidate of candidates) {
    const normalized = normalizeRegistryUrl(candidate)
    if (normalized !== undefined && !out.includes(normalized)) out.push(normalized)
  }
  if (out.length === 0) out.push(NPM_REGISTRY)
  return out
}

function isUsableVersionEntry(versionKey: string, rawEntry: unknown, dshVersion: string): boolean {
  if (parseSemver(versionKey) === undefined) return false
  const entry = asRecord(rawEntry)
  if (entry === undefined) return false
  if (entry.deprecated !== undefined && entry.deprecated !== '' && entry.deprecated !== false) return false
  if (Object.prototype.hasOwnProperty.call(entry, 'dsh') && entry.dsh !== undefined) {
    if (asRecord(asRecord(entry.dsh)?.bundle) === undefined) return false
  }
  const enginesDsh = asRecord(entry.engines)?.dsh
  if (enginesDsh !== undefined) {
    if (typeof enginesDsh !== 'string' || !satisfiesDshRange(dshVersion, enginesDsh)) return false
  }
  return true
}

export function resolveTargetVersion(packument: unknown, dshVersion: string): string | undefined {
  const parsedDsh = parseSemver(dshVersion)
  if (parsedDsh === undefined) return undefined
  const doc = asRecord(packument)
  const versions = asRecord(doc?.versions)
  if (versions === undefined) return undefined
  const distTags = asRecord(doc?.['dist-tags'])

  // Priority 1: authoritative DSH release-train dist-tag.
  const candidateTags = parsedDsh.major === 0
    ? [`dsh-${parsedDsh.major}.${parsedDsh.minor}.${parsedDsh.patch}`]
    : [`dsh-${parsedDsh.major}.${parsedDsh.minor}.${parsedDsh.patch}`, `dsh-${parsedDsh.major}.${parsedDsh.minor}`]
  for (const tag of candidateTags) {
    const tagged = distTags?.[tag]
    if (typeof tagged === 'string' && Object.prototype.hasOwnProperty.call(versions, tagged)) {
      if (isUsableVersionEntry(tagged, versions[tagged], dshVersion)) return tagged
    }
  }

  // Priority 2: highest compatible active dist-tag head (`latest` or `dsh-*`) declaring a matching `engines.dsh`.
  // Never fall back to untagged historical versions in `versions`, which may lack upper bounds.
  const activeTagged = new Set<string>()
  for (const [tag, rawVersion] of Object.entries(distTags ?? {})) {
    if (tag !== 'latest' && !tag.startsWith('dsh-')) continue
    if (typeof rawVersion === 'string' && Object.prototype.hasOwnProperty.call(versions, rawVersion)) {
      activeTagged.add(rawVersion)
    }
  }
  const compatible: string[] = []
  for (const versionKey of activeTagged) {
    const entry = asRecord(versions[versionKey])
    const enginesDsh = asRecord(entry?.engines)?.dsh
    if (typeof enginesDsh !== 'string') continue
    if (!isUsableVersionEntry(versionKey, entry, dshVersion)) continue
    compatible.push(versionKey)
  }
  if (compatible.length === 0) return undefined
  compatible.sort((left, right) => compareSemver(right, left))

  if (parsedDsh.prerelease.length === 0) {
    const stable = compatible.find(version => parseSemver(version)!.prerelease.length === 0)
    if (stable !== undefined) return stable
  }
  return compatible[0]
}

export async function resolveRegistryInstallSpec(options: {
  readonly packageName: string
  readonly dshVersion?: string
  readonly registries?: readonly string[]
  readonly fetchImpl?: typeof fetch
  readonly timeoutMs?: number
}): Promise<RegistryInstallTarget> {
  const registries = options.registries && options.registries.length > 0 ? options.registries : [NPM_REGISTRY]
  const defaultRegistry = registries[0]!
  if (options.dshVersion === undefined || parseSemver(options.dshVersion) === undefined) {
    return { spec: options.packageName, registry: defaultRegistry }
  }
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const timeoutMs = options.timeoutMs ?? DEFAULT_LOOKUP_TIMEOUT_MS
  if (typeof fetchImpl !== 'function') {
    return { spec: options.packageName, registry: defaultRegistry }
  }

  let sawPackument = false
  for (const registry of registries) {
    const url = `${registry}${encodeURIComponent(options.packageName)}`
    try {
      const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(timeoutMs)
        : undefined
      const response = await fetchImpl(url, {
        method: 'GET',
        headers: { accept: 'application/json' },
        ...(signal !== undefined ? { signal } : {}),
      })
      if (!response.ok) continue
      const packument = await response.json()
      const doc = asRecord(packument)
      const versions = asRecord(doc?.versions)
      if (versions === undefined) continue
      sawPackument = true
      const resolved = resolveTargetVersion(packument, options.dshVersion)
      if (resolved !== undefined) {
        return { spec: `${options.packageName}@${resolved}`, registry }
      }
      const latest = asRecord(doc?.['dist-tags'])?.latest
      if (
        typeof latest === 'string'
        && Object.prototype.hasOwnProperty.call(versions, latest)
        && isUsableVersionEntry(latest, versions[latest], options.dshVersion)
      ) {
        return { spec: options.packageName, registry }
      }
    } catch {
      // Try next configured registry or fall back to bare packageName.
    }
  }

  if (sawPackument) {
    return { spec: options.packageName, registry: defaultRegistry, incompatibleWithRuntime: true }
  }
  return { spec: options.packageName, registry: defaultRegistry }
}
