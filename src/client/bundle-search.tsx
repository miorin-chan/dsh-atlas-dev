import type { BundleInfo } from '@deepseek-ai/dsh-api-remotes/client'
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
) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<SearchFilter>('all')
  const search = useMemo(() => createBundleSearch(bundles ?? [], metadata), [bundles, metadata])
  const result = useMemo(() => search(query, filter), [search, query, filter])
  const visible = (bundles ?? []).filter(bundle => !result || result.has(bundle.packageName))
  return { query, filter, result, visible, change: setQuery, select: setFilter }
}

export function BundleSearch({ search, t }: { search: ReturnType<typeof useBundleSearch>; t: TranslateFn }) {
  const { query, result, filter, change, select } = search
  const input = useRef<HTMLInputElement>(null)
  const clear = () => {
    change('')
    input.current?.focus()
  }
  const summary = !result ? ''
    : result.size ? t('bundleMatches', { bundles: result.size })
    : t(filter === 'all' ? 'noResults' : 'noFilteredResults')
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
        <span role="status" aria-atomic="true">{summary}</span>
      </div>
    </div>
  )
}
