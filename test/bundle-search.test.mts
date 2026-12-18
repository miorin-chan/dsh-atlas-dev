import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createBundleSearch } from '../lib/bundle-search.js'
import { describeMatch } from '../lib/search-match.js'
import { SEARCH_FILTERS } from '../lib/search-state.js'

const kit = '@scope/toolkit'
const watched = '@miorin/dsh-watched-sessions'
const draft = '@miorin/dsh-session-draft'
const solo = '@miorin/dsh-plugin-search'
const group = {
  packageName: kit, enabled: true, isAggregate: true,
  members: [watched, draft, 'local-only'].map(name => ({ name })),
}
const catalog = {
  name: kit, enabled: true, meta: { title: { en: 'Tools', zh: '工具集' } }, rows: [
    { rowId: 'watch-1', moduleName: `${watched}/client`, entryId: 'a',
      meta: { title: { en: 'Watched', fr: 'Épinglé' }, description: { zh: '自动将会话置顶' } } },
    { rowId: 'archive', moduleName: `${watched}/history`, entryId: 'b', meta: { title: 'History' } },
    { rowId: 'draft', moduleName: draft, entryId: 'c', meta: { title: 'Scratch' } },
    { rowId: 'runtime', moduleName: `${kit}/client` },
  ],
}
const standalone = {
  name: solo, enabled: false, meta: { title: 'Finder', description: { es: 'Búsqueda rápida' } },
  rows: [{ rowId: 'first', moduleName: `${solo}/a` }, { rowId: 'second', moduleName: `${solo}/b` }],
}
const switches = [{ entryId: 'a', enabled: true }, { entryId: 'b', enabled: false }, { entryId: 'c', enabled: false }]
const search = createBundleSearch([group, { packageName: solo, enabled: false, members: [] }],
  new Map([catalog, standalone, { name: 'other', rows: [] }].map(bundle => [bundle.name, bundle])), switches)

test('searches the overview across translations, feature aliases, identifiers and checkout subpaths', () => {
  assert.equal(search('  \n　', 'all'), undefined)
  for (const query of ['工具集 bookmarks', 'Tools epingle', '自动置顶', 'watched_sessions/client', 'watch_1']) {
    const hit = search(query, 'all')!
    assert.equal(hit.memberCount, 1, query)
    assert.equal(hit.matches.get(kit)?.members.get(watched)?.row?.rowId, 'watch-1', query)
  }
  const match = search('epingle', 'all')!.matches.get(kit)!.members.get(watched)!
  assert.deepEqual(describeMatch(match, 'Watched').reasons, [
    { kind: 'title', language: 'fr', text: 'Épinglé', ranges: [{ start: 0, end: 7 }] },
  ])
  assert.equal(search(kit, 'all')?.matches.get(kit)?.members.size, 0)
  for (const query of ['finder', 'busqueda', '搜索插件', 'first', solo]) {
    assert.deepEqual([...search(query, 'all')!.matches.keys()], [solo], query)
  }
  for (const query of ['other', 'runtime', 'watch-1 history', 'watch-1 scratch', 'first second', '[.*]']) {
    assert.equal(search(query, 'all')?.matches.size, 0, query)
  }
})

test('combines the status and every keyword on one row, counting each source checkout once', () => {
  assert.deepEqual(SEARCH_FILTERS, ['all', 'enabled', 'disabled'])
  assert.deepEqual([...search('', 'enabled')!.matches.keys()], [kit])
  assert.deepEqual([...search('', 'disabled')!.matches.keys()], [kit, solo])
  assert.equal(search('tools', 'disabled')!.matches.get(kit)?.members.get(watched)?.row?.rowId, 'archive')
  assert.equal(search('history', 'enabled')!.matches.size, 0)
  assert.equal(search('archive', 'disabled')!.memberCount, 1)
  assert.equal(search(watched, 'all')!.memberCount, 1)
  const off = createBundleSearch([group], new Map([[kit, { ...catalog, enabled: false }]]), switches)
  assert.equal(off('', 'enabled')!.matches.size, 0)
  assert.equal(off('', 'disabled')!.memberCount, 3)
  assert.equal(off('watch-1', 'disabled')!.memberCount, 1)
})

test('keeps names searchable with missing inventory and never infers a disabled row from a failed read', () => {
  const partial = createBundleSearch([group], new Map(), [])
  assert.equal(partial(kit, 'enabled')!.matches.size, 1)
  assert.equal(partial('bookmarks', 'all')!.memberCount, 1)
  for (const filter of ['enabled', 'disabled'] as const) {
    const result = partial('local-only', filter)!
    assert.equal(result.matches.size, 0)
    assert.equal(result.incomplete, true)
    assert.equal(partial('something-else', filter)!.incomplete, false)
  }
})
