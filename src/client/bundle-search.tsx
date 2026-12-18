import type { BundleInfo, PluginInfo } from '@deepseek-ai/dsh-api-remotes/client'
import { Button, IconCloseOutlineRegular, IconSearchOutlineRegular, Input } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMemo, useRef, useState } from 'react'
import { createBundleSearch } from '../lib/bundle-search.js'
import type { BundleLocalDevStatus } from '../lib/local-dev-types.js'
import type { SearchFilter } from '../lib/search-state.js'
import type { TranslateFn } from './local-dev-detail.js'
import { SearchFilters } from './search-filters.js'

export function useBundleSearch(
  bundles: readonly BundleLocalDevStatus[] | undefined,
  metadata: ReadonlyMap<string, BundleInfo>,
  plugins: readonly PluginInfo[] | undefined,
) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<SearchFilter>('all')
  const [original, setOriginal] = useState<ReadonlyMap<string, boolean>>(new Map())
  const [overrides, setOverrides] = useState<ReadonlyMap<string, boolean>>(new Map())
  const search = useMemo(() => createBundleSearch(bundles ?? [], metadata, plugins ?? []), [bundles, metadata, plugins])
  const result = useMemo(() => search(query, filter), [search, query, filter])
  const visible = (bundles ?? []).filter(bundle => !result || result.matches.has(bundle.packageName))
  const expandable = visible.filter(bundle => bundle.isAggregate && bundle.members.length &&
    (filter === 'all' || result?.matches.get(bundle.packageName)?.members.size)).map(bundle => bundle.packageName)
  const expanded = (name: string) => result
    ? overrides.get(name) ?? Boolean(result.matches.get(name)?.members.size)
    : Boolean(original.get(name))
  const allExpanded = expandable.length > 0 && expandable.every(expanded)
  function expand(names: readonly string[], value: boolean) {
    const update = result ? setOverrides : setOriginal
    update(previous => {
      const next = new Map(previous)
      for (const name of names) next.set(name, value)
      return next
    })
  }
  return {
    query, filter, result, visible, expandable, expanded, allExpanded,
    toggle: (name: string) => expand([name], !expanded(name)),
    toggleAll: () => expand(expandable, !allExpanded),
    change(value: string) {
      setQuery(value)
      setOverrides(new Map())
    },
    select(value: SearchFilter) {
      if (value === filter) return
      setFilter(value)
      setOverrides(new Map())
    },
  }
}

export function BundleSearch({ search, t }: { search: ReturnType<typeof useBundleSearch>; t: TranslateFn }) {
  const { query, result, filter, change, select } = search
  const input = useRef<HTMLInputElement>(null)
  const clear = () => {
    change('')
    input.current?.focus()
  }
  const summary = !result ? '' : result.matches.size
    ? t(result.memberCount ? 'searchResults' : 'bundleMatches', { bundles: result.matches.size, members: result.memberCount })
    : result.incomplete ? '' : t(filter === 'all' ? 'noResults' : 'noFilteredResults')
  return (
    <div className="dsh-atlas-dev-search" data-atlas-dev-search="" role="search" aria-label={t('installedBundles')}>
      <div className="dsh-atlas-dev-search-field">
        <Input ref={input} type="search" icon={<IconSearchOutlineRegular size={16} aria-hidden />}
          placeholder={t('search')} aria-label={t('search')} autoComplete="off" spellCheck={false} value={query}
          onChange={event => change(event.currentTarget.value)}
          onKeyDown={event => {
            if (event.key !== 'Escape' || !query || event.nativeEvent.isComposing || event.keyCode === 229) return
            event.preventDefault()
            event.stopPropagation()
            clear()
          }} />
        {query && <Button variant="ghost" size="sm" className="dsh-atlas-dev-search-clear" aria-label={t('clearSearch')}
          icon={<IconCloseOutlineRegular size={14} aria-hidden />} onClick={clear} />}
      </div>
      <div className="dsh-atlas-dev-search-options">
        <SearchFilters value={filter} onChange={select} t={t} />
        <span role="status" aria-atomic="true">
          {[summary, result?.incomplete && t('stateUnavailable')].filter(Boolean).join(' · ')}
        </span>
      </div>
    </div>
  )
}
