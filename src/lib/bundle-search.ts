import type { BundleInfo, PluginInfo } from '@deepseek-ai/dsh-api-remotes/client'
import type { BundleLocalDevStatus } from './local-dev-types.js'
import { aliasesFor, combine, fields, matchParts, searchTerms, type Match } from './search-match.js'
import { memberState, type SearchFilter } from './search-state.js'

type Row = BundleInfo['rows'][number]
export type MemberMatch = Match & { readonly row?: Row }

export interface BundleMatch {
  readonly heading: Match
  readonly members: ReadonlyMap<string, MemberMatch>
}

/** Match the same source checkout as the member controls, including package subpaths. */
export function memberRows(bundle: BundleInfo | undefined, name: string): Row[] {
  return bundle?.rows.filter(row => row.moduleName === name || row.moduleName.startsWith(`${name}/`)) ?? []
}

function rowFields(row: Row) {
  return [
    ...fields('title', row.meta?.title), ...fields('description', row.meta?.description),
    ...fields('identifier', row.moduleName), ...fields('identifier', row.rowId),
  ]
}

/** The overview determines order and source controls. Manager metadata only enriches those entries. */
export function createBundleSearch(
  bundles: readonly BundleLocalDevStatus[], metadata: ReadonlyMap<string, BundleInfo>, plugins: readonly PluginInfo[],
) {
  const switches = new Map(plugins.map(plugin => [plugin.entryId, plugin.enabled]))
  const index = bundles.map(status => {
    const name = status.packageName
    const bundle = metadata.get(name)
    const state = (bundle?.enabled ?? status.enabled) ? 'enabled' : 'disabled'
    const titles = [...fields('title', bundle?.meta?.title), ...fields('identifier', name)]
    const sources = [
      ...titles, ...aliasesFor(name), ...fields('description', bundle?.meta?.description),
      ...fields('description', bundle?.description),
    ]
    // A standalone package can also declare multiple rows. Never pool terms across siblings.
    const standaloneRows = status.isAggregate ? [] : bundle?.rows.map(row => {
      const sources = rowFields(row)
      return { sources, text: combine(sources) }
    }) ?? []
    const members = status.members.flatMap(member => {
      const rows = memberRows(bundle, member.name)
      // Some local checkouts declare a member before the installed manifest has its rows.
      return (rows.length ? rows : [undefined]).map(row => {
        const sources = [...fields('identifier', member.name), ...aliasesFor(member.name), ...(row ? rowFields(row) : [])]
        const enabled = row?.entryId ? switches.get(row.entryId) : undefined
        return { name: member.name, row, sources, text: combine(sources), state: memberState(state, enabled) }
      })
    })
    return { name, state, sources, titles, title: combine(titles), text: combine(sources), members, standaloneRows }
  })

  return (query: string, filter: SearchFilter) => {
    const terms = searchTerms(query)
    if (!terms.length && filter === 'all') return undefined
    const matches = new Map<string, BundleMatch>()
    let incomplete = false
    let memberCount = 0
    for (const group of index) {
      const rest = terms.filter(term => !matchParts(group.title, term))
      const scoped = filter !== 'all' && !rest.length && group.titles.some(source => source.key === terms.join(''))
      const required = rest.length || scoped ? rest : terms
      const members = new Map<string, MemberMatch>()
      for (const member of group.members) {
        if (members.has(member.name) || !required.every(term => matchParts(member.text, term))) continue
        if (filter !== 'all' && member.state !== filter) {
          if (member.state === undefined) incomplete = true
          continue
        }
        members.set(member.name, { row: member.row, sources: member.sources, terms: required })
      }
      if (members.size) {
        const heading = { sources: group.sources, terms: terms.filter(term => !rest.includes(term)) }
        matches.set(group.name, { heading, members })
        memberCount += members.size
        continue
      }
      if (filter !== 'all' && group.state !== filter) continue
      const missing = terms.filter(term => !matchParts(group.text, term))
      const row = missing.length ? group.standaloneRows.find(row => missing.every(term => matchParts(row.text, term))) : undefined
      if (missing.length && !row) continue
      const sources = row ? [...group.sources, ...row.sources] : group.sources
      matches.set(group.name, { heading: { sources, terms }, members })
    }
    return { matches, memberCount, incomplete }
  }
}
