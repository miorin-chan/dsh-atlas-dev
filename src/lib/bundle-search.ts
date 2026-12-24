import type { BundleInfo } from '@deepseek-ai/dsh-api-remotes/client'
import type { BundleLocalDevStatus } from './local-dev-types.js'
import { aliasesFor, combine, fields, matchParts, searchTerms, type Match } from './search-match.js'

/** Ways to narrow the installed bundles. Each bundle is either on or off, and comes from either source. */
export const BUNDLE_FILTERS = ['all', 'enabled', 'disabled', 'local', 'npm'] as const
export type BundleFilter = typeof BUNDLE_FILTERS[number]

function rowFields(row: BundleInfo['rows'][number]) {
  return [
    ...fields('title', row.meta?.title), ...fields('description', row.meta?.description),
    ...fields('identifier', row.moduleName), ...fields('identifier', row.rowId),
  ]
}

/** The overview determines order and source controls. Manager metadata only enriches those entries. */
export function createBundleSearch(
  bundles: readonly BundleLocalDevStatus[], metadata: ReadonlyMap<string, BundleInfo>,
) {
  const index = bundles.map(status => {
    const name = status.packageName
    const bundle = metadata.get(name)
    const filters: readonly BundleFilter[] = ['all', (bundle?.enabled ?? status.enabled) ? 'enabled' : 'disabled', status.mode]
    const sources = [
      ...fields('title', bundle?.meta?.title), ...fields('identifier', name), ...aliasesFor(name),
      ...fields('description', bundle?.meta?.description), ...fields('description', bundle?.description),
    ]
    // A bundle can declare several rows. Never pool terms across siblings.
    const rows = bundle?.rows.map(row => {
      const sources = rowFields(row)
      return { sources, text: combine(sources) }
    }) ?? []
    return { name, filters, sources, text: combine(sources), rows }
  })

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
