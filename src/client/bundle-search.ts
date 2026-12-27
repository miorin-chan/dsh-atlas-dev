import type { BundleInfo } from '@deepseek-ai/dsh-api-remotes/client'
import type { BundleLocalDevStatus, UninstalledWorkspaceBundle } from '../lib/local-dev-types.js'
import { aliasesFor, combine, fields, matchParts, searchTerms, type Match } from '@miorin/dsh-plugin-manager-ui/search-match'

/** Ways to narrow the plugin bundle lists. Installed bundles stay in `all`, while workspace-only bundles appear in `notInstalled`. */
export const BUNDLE_FILTERS = ['all', 'enabled', 'disabled', 'notInstalled', 'local', 'npm'] as const
export type BundleFilter = typeof BUNDLE_FILTERS[number]

function rowFields(row: BundleInfo['rows'][number]) {
  return [
    ...fields('title', row.meta?.title), ...fields('description', row.meta?.description),
    ...fields('identifier', row.moduleName), ...fields('identifier', row.rowId),
  ]
}

function indexEntry(
  name: string,
  filters: readonly BundleFilter[],
  meta: BundleInfo['meta'] | UninstalledWorkspaceBundle['meta'],
  extraDescription?: string,
  rawRows: readonly BundleInfo['rows'][number][] = [],
) {
  const sources = [
    ...fields('title', meta?.title),
    ...fields('identifier', name),
    ...aliasesFor(name),
    ...fields('description', meta?.description),
    ...fields('description', extraDescription),
  ]
  // A bundle can declare several rows. Never pool terms across siblings.
  const rows = rawRows.map(row => {
    const rowSources = rowFields(row)
    return { sources: rowSources, text: combine(rowSources) }
  })
  return { name, filters, sources, text: combine(sources), rows }
}

/** The overview determines order and source controls. Manager metadata only enriches those entries. */
export function createBundleSearch(
  bundles: readonly BundleLocalDevStatus[],
  metadata: ReadonlyMap<string, BundleInfo>,
  uninstalled: readonly UninstalledWorkspaceBundle[] = [],
) {
  const index = [
    ...bundles.map(status => {
      const bundle = metadata.get(status.packageName)
      const filters: readonly BundleFilter[] = ['all', (bundle?.enabled ?? status.enabled) ? 'enabled' : 'disabled', status.mode]
      return indexEntry(status.packageName, filters, bundle?.meta, bundle?.description, bundle?.rows)
    }),
    ...uninstalled.map(item => indexEntry(item.packageName, ['notInstalled'], item.meta)),
  ]

  return (query: string, filter: BundleFilter) => {
    const terms = searchTerms(query)
    if (!terms.length && filter === 'all') return undefined
    const matches = new Map<string, Match>()
    for (const group of index) {
      if (!group.filters.includes(filter)) continue
      const missing = terms.filter(term => !matchParts(group.text, term))
      const row = missing.length ? group.rows.find(row => missing.every(term => matchParts(row.text, term))) : undefined
      if (missing.length && !row) continue
      matches.set(group.name, { sources: row ? [...group.sources, ...row.sources] : group.sources, terms })
    }
    return matches
  }
}
