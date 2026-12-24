import type { BundleInfo } from '@deepseek-ai/dsh-api-remotes/client'
import { Button, IconCloseOutlineRegular, IconSearchOutlineRegular, Input } from '@deepseek-ai/dsh-client-ui-primitives'
import { useMemo, useRef } from 'react'
import { createBundleSearch, type BundleFilter } from '../lib/bundle-search.js'
import type { BundleLocalDevStatus } from '../lib/local-dev-types.js'
import type { TranslateFn } from './local-dev-detail.js'

export function useBundleSearch(
  bundles: readonly BundleLocalDevStatus[] | undefined,
  metadata: ReadonlyMap<string, BundleInfo>,
  query: string,
  filter: BundleFilter,
) {
  const search = useMemo(() => createBundleSearch(bundles ?? [], metadata), [bundles, metadata])
  const result = useMemo(() => search(query, filter), [search, query, filter])
  const visible = (bundles ?? []).filter(bundle => !result || result.has(bundle.packageName))
  /** How many bundles a filter holds, whatever the user is searching for. */
  const count = (filter: BundleFilter) => search('', filter)?.size ?? bundles?.length ?? 0
  return { result, visible, count }
}

export function BundleSearchField({ query, change, t }: {
  readonly query: string
  readonly change: (query: string) => void
  readonly t: TranslateFn
}) {
  const input = useRef<HTMLInputElement>(null)
  const clear = () => {
    change('')
    input.current?.focus()
  }
  return (
    <div className="dsh-atlas-dev-search" data-atlas-dev-search="" role="search" aria-label={t('installedBundles')}>
      <Input ref={input} type="search" icon={<IconSearchOutlineRegular size={14} aria-hidden />}
        placeholder={t('searchShort')} aria-label={t('search')} autoComplete="off" spellCheck={false} value={query}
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
  )
}
