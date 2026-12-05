/**
 * Authoritative runtime plugin/bundle catalog and fault attribution helpers for
 * `@miorin/dsh-atlas-dev`.
 *
 * Resolves raw Cordis / SlotRegistry clues (`registrant`, `locale`, `entryKey`,
 * `entryId`, `moduleId`, `scriptUrl`) against the live installed bundle and
 * client-module roster instead of guessing npm package names from raw strings.
 */

import type { BundleInfo } from '@deepseek-ai/dsh-api-remotes/client'
import type { BundleLocalDevStatus } from '../lib/local-dev-types.js'

export interface RawFaultClues {
  readonly moduleId?: string
  readonly registrant?: string
  readonly locale?: string
  readonly entryKey?: string
  readonly entryId?: string
  readonly scriptUrl?: string
}

export interface FaultAttribution {
  /** Canonical package name (e.g. `@miorin/dsh-acp-agents`), set only when verified or explicitly `@scope/name`. */
  readonly packageName?: string
  /** Installed top-level bundle in Plugin Manager that owns `packageName`; safe to pass to `openBundle()`. */
  readonly bundleName?: string
  /** Human-readable subject label (`packageName` when resolved, otherwise raw clue for display only). */
  readonly displaySubject?: string
}

export interface FaultTargetQuery {
  readonly packageName: string
  readonly memberName?: string
}

export interface PluginCatalog {
  readonly knownPackages: ReadonlySet<string>
  readonly installedBundles: ReadonlySet<string>
  readonly bundleMembers: ReadonlyMap<string, ReadonlySet<string>>
  readonly packageToBundle: ReadonlyMap<string, string>
  /** Unscoped slug → canonical package name, or `null` when multiple installed packages share the same slug. */
  readonly unscopedIndex: ReadonlyMap<string, string | null>
}

export interface PluginCatalogInput {
  readonly moduleIds?: readonly string[]
  readonly bundles?: readonly BundleInfo[]
  readonly statuses?: ReadonlyMap<string, BundleLocalDevStatus>
}

const NON_PLUGIN_TOKENS = new Set(['WC', 'apply', '(built-in)', 'anonymous', 'default'])
const EXPLICIT_SCOPED_PACKAGE_RE = /^@[^/\s]+\/[^/\s:]+$/

/** Extract canonical package name (`@scope/name` or `name`) from a module specifier. */
export function packageNameOfSpecifier(specifier: string): string {
  const trimmed = specifier.trim()
  if (trimmed === '') return ''
  const parts = trimmed.split('/')
  if (trimmed.startsWith('@')) {
    return parts.length >= 2 && parts[0].length > 1 && parts[1].length > 0
      ? `${parts[0]}/${parts[1]}`
      : trimmed
  }
  return parts[0]
}

/** Normalize a raw registrant / slot id / key clue, stripping `:sub-id` suffixes and ignoring wrapper tokens. */
export function normalizeCandidateBase(raw: string | undefined): string | undefined {
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  if (trimmed === '' || NON_PLUGIN_TOKENS.has(trimmed)) return undefined
  const colon = trimmed.indexOf(':')
  const base = colon > 0 ? trimmed.slice(0, colon) : trimmed
  if (base === '' || NON_PLUGIN_TOKENS.has(base)) return undefined
  if (base.startsWith('@')) {
    const parts = base.split('/')
    return parts.length >= 2 && parts[0].length > 1 && parts[1].length > 0
      ? `${parts[0]}/${parts[1]}`
      : base
  }
  const slash = base.indexOf('/')
  const normalized = slash === -1 ? base : base.slice(0, slash)
  return normalized === '' || NON_PLUGIN_TOKENS.has(normalized) ? undefined : normalized
}

function unscopedTailOf(pkg: string): string {
  if (!pkg.startsWith('@')) return pkg
  const slash = pkg.indexOf('/')
  return slash === -1 ? pkg : pkg.slice(slash + 1)
}

/**
 * Attribute a browser script URL to a single DSH plugin package when unambiguous.
 * Multi-plugin startup combo URLs (`/plugins/??a/client.js,b/client.js&rev=...`)
 * intentionally return `undefined` to avoid blaming an unrelated neighbor.
 */
export function extractPluginFromScriptUrl(sourceUrl: string | undefined): string | undefined {
  if (typeof sourceUrl !== 'string' || sourceUrl === '') return undefined
  const comboMatch = /\/plugins\/\?\?([^&?#]+)/.exec(sourceUrl)
  if (comboMatch !== null) {
    const items = comboMatch[1].split(',').filter(Boolean)
    if (items.length !== 1) return undefined
    const single = /^((?:@[^/]+\/)?[^/]+)\/client(?:\.[^/]+)?\.js$/.exec(items[0])
    return single ? normalizeCandidateBase(single[1]) : undefined
  }
  const directMatch = /\/plugins\/((?:@[^/?#]+\/)?[^/?#]+)\/client(?:\.[^/?#]+)?\.js(?:[?#]|$)/.exec(sourceUrl)
  return directMatch ? normalizeCandidateBase(directMatch[1]) : undefined
}

/** Build an immutable plugin/bundle catalog from runtime module manifests and Plugin Manager metadata. */
export function createPluginCatalog(input: PluginCatalogInput = {}): PluginCatalog {
  const knownPackages = new Set<string>()
  const installedBundles = new Set<string>()
  const mutableMembers = new Map<string, Set<string>>()

  const addMember = (bundleName: string, memberName: string) => {
    if (memberName === '' || memberName === bundleName) return
    knownPackages.add(memberName)
    let members = mutableMembers.get(bundleName)
    if (members === undefined) {
      members = new Set<string>()
      mutableMembers.set(bundleName, members)
    }
    members.add(memberName)
  }

  for (const id of input.moduleIds ?? []) {
    const normalized = normalizeCandidateBase(id)
    if (normalized !== undefined) knownPackages.add(normalized)
  }

  for (const bundle of input.bundles ?? []) {
    const bundleName = normalizeCandidateBase(bundle.name)
    if (bundleName === undefined) continue
    installedBundles.add(bundleName)
    knownPackages.add(bundleName)
    for (const row of bundle.rows ?? []) {
      const memberName = packageNameOfSpecifier(row.moduleName)
      if (memberName !== '') addMember(bundleName, memberName)
    }
  }

  for (const status of input.statuses?.values() ?? []) {
    const bundleName = normalizeCandidateBase(status.packageName)
    if (bundleName === undefined) continue
    installedBundles.add(bundleName)
    knownPackages.add(bundleName)
    if (status.isAggregate) {
      for (const member of status.members) {
        const memberName = normalizeCandidateBase(member.name)
        if (memberName !== undefined) addMember(bundleName, memberName)
      }
    }
  }

  const packageToBundle = new Map<string, string>()
  for (const bundleName of installedBundles) {
    packageToBundle.set(bundleName, bundleName)
  }
  for (const [bundleName, members] of mutableMembers) {
    for (const memberName of members) {
      if (!packageToBundle.has(memberName)) {
        packageToBundle.set(memberName, bundleName)
      }
    }
  }

  const unscopedIndex = new Map<string, string | null>()
  for (const pkg of knownPackages) {
    const tail = unscopedTailOf(pkg)
    if (tail === '') continue
    const existing = unscopedIndex.get(tail)
    if (existing === undefined) {
      unscopedIndex.set(tail, pkg)
    } else if (existing !== pkg) {
      unscopedIndex.set(tail, null)
    }
  }

  return {
    knownPackages,
    installedBundles,
    bundleMembers: mutableMembers,
    packageToBundle,
    unscopedIndex,
  }
}

/**
 * Resolve structured fault clues against the live `PluginCatalog`.
 *
 * Guarantees that `bundleName` is only populated with a verified installed bundle
 * (mapping aggregate members to their parent bundle) and never with an unverified
 * slot `options.id` clue such as `acp-activity` or `orphan-widget`.
 */
export function resolveFaultAttribution(clues: RawFaultClues, catalog: PluginCatalog): FaultAttribution {
  const fromModule = normalizeCandidateBase(clues.moduleId)
  const fromScript = extractPluginFromScriptUrl(clues.scriptUrl)
  const fromRegistrant = normalizeCandidateBase(clues.registrant)
  const fromLocale = normalizeCandidateBase(clues.locale)
  const fromKey = normalizeCandidateBase(clues.entryKey)
  const fromId = normalizeCandidateBase(clues.entryId)

  let packageName: string | undefined = fromModule ?? fromScript

  if (packageName === undefined) {
    for (const candidate of [fromRegistrant, fromKey, fromId, fromLocale]) {
      if (candidate !== undefined && catalog.knownPackages.has(candidate)) {
        packageName = candidate
        break
      }
    }
  }

  if (packageName === undefined) {
    for (const candidate of [fromRegistrant, fromKey, fromId]) {
      if (candidate !== undefined && EXPLICIT_SCOPED_PACKAGE_RE.test(candidate)) {
        packageName = candidate
        break
      }
    }
  }

  if (packageName === undefined) {
    for (const candidate of [fromRegistrant, fromLocale, fromKey, fromId]) {
      if (candidate === undefined) continue
      const resolved = catalog.unscopedIndex.get(unscopedTailOf(candidate))
      if (typeof resolved === 'string') {
        packageName = resolved
        break
      }
    }
  }

  let bundleName: string | undefined
  if (packageName !== undefined) {
    bundleName = catalog.installedBundles.size > 0
      ? catalog.packageToBundle.get(packageName)
      : packageName
  }

  const displaySubject = packageName
    ?? fromId
    ?? fromKey
    ?? fromLocale
    ?? (typeof clues.registrant === 'string' && clues.registrant.trim() !== '' ? clues.registrant.trim() : undefined)

  return {
    ...(packageName !== undefined ? { packageName } : {}),
    ...(bundleName !== undefined ? { bundleName } : {}),
    ...(displaySubject !== undefined ? { displaySubject } : {}),
  }
}

/** Return whether a resolved fault attribution belongs to a target bundle or aggregate member. */
export function matchesFaultTarget(
  attribution: Pick<FaultAttribution, 'packageName' | 'bundleName'>,
  target: FaultTargetQuery,
  catalog: PluginCatalog,
): boolean {
  if (attribution.packageName === undefined) return false
  if (target.memberName !== undefined) {
    return attribution.packageName === target.memberName
  }
  return (
    attribution.packageName === target.packageName
    || attribution.bundleName === target.packageName
    || Boolean(catalog.bundleMembers.get(target.packageName)?.has(attribution.packageName))
  )
}
