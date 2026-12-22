// Same effective states as Modules. The development overview only includes installed bundles.
export const SEARCH_FILTERS = ['all', 'enabled', 'disabled'] as const
export type SearchFilter = typeof SEARCH_FILTERS[number]
