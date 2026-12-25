import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BUNDLE_FILTERS, createBundleSearch } from '../lib/bundle-search.js'
import { describeMatch } from '../lib/search-match.js'

const kit = '@scope/toolkit'
const solo = '@miorin/dsh-plugin-search'
const catalog = {
  name: kit, enabled: true, meta: { title: { en: 'Tools', zh: '工具集' }, description: { zh: '自动将会话置顶' } }, rows: [
    { rowId: 'chat', moduleName: `${kit}/chat`, meta: { title: { en: 'Chat', fr: 'Épinglé' } } },
    { rowId: 'archive', moduleName: `${kit}/history`, meta: { title: 'History' } },
  ],
}
const standalone = {
  name: solo, enabled: false, meta: { title: 'Finder', description: { es: 'Búsqueda rápida' } },
  rows: [{ rowId: 'first', moduleName: `${solo}/a` }, { rowId: 'second', moduleName: `${solo}/b` }],
}
const statuses = [{ packageName: kit, enabled: true, mode: 'local' }, { packageName: solo, enabled: false, mode: 'npm' }]
const uninstalled = [
  {
    packageName: '@miorin/dsh-file-based-context-continuation',
    meta: { title: { en: 'Context Continuation', zh: '文件化上下文接续' }, description: { zh: '把工作记录写进指定目录' } },
    checkout: { status: 'ready' as const, dir: '/repos/dsh-file-based-context-continuation', version: '0.1.0' },
  },
]
const search = createBundleSearch(
  statuses,
  new Map([catalog, standalone, { name: 'other', rows: [] }].map(bundle => [bundle.name, bundle])),
  uninstalled,
)

test('searches the overview across translations, feature aliases, identifiers and components', () => {
  assert.equal(search('  \n　', 'all'), undefined)
  for (const query of ['工具集', 'Tools epingle', '自动置顶', 'toolkit/history', 'archive', kit]) {
    assert.deepEqual([...search(query, 'all')!.keys()], [kit], query)
  }
  assert.deepEqual(describeMatch(search('epingle', 'all')!.get(kit)!, 'Tools').reasons, [
    { kind: 'title', language: 'fr', text: 'Épinglé', ranges: [{ start: 0, end: 7 }] },
  ])
  for (const query of ['finder', 'busqueda', '搜索插件', 'first', solo]) {
    assert.deepEqual([...search(query, 'all')!.keys()], [solo], query)
  }
  // Every keyword must hold for one component. Words from two siblings never add up to a match.
  for (const query of ['other', 'chat history', 'first second', '[.*]']) {
    assert.equal(search(query, 'all')?.size, 0, query)
  }
})

test('combines one filter with every keyword and prefers the live state over the overview', () => {
  assert.deepEqual(BUNDLE_FILTERS, ['all', 'enabled', 'disabled', 'notInstalled', 'local', 'npm'])
  assert.deepEqual([...search('', 'enabled')!.keys()], [kit])
  assert.deepEqual([...search('', 'disabled')!.keys()], [solo])
  assert.deepEqual([...search('', 'notInstalled')!.keys()], ['@miorin/dsh-file-based-context-continuation'])
  assert.deepEqual([...search('', 'local')!.keys()], [kit])
  assert.deepEqual([...search('', 'npm')!.keys()], [solo])
  assert.equal(search('Context Continuation', 'all')!.size, 0)
  assert.equal(search('Context Continuation', 'enabled')!.size, 0)
  assert.equal(search('Context Continuation', 'disabled')!.size, 0)
  assert.equal(search('Context Continuation', 'local')!.size, 0)
  assert.equal(search('Context Continuation', 'npm')!.size, 0)
  assert.deepEqual([...search('上下文接续', 'notInstalled')!.keys()], ['@miorin/dsh-file-based-context-continuation'])
  assert.deepEqual([...search('工作记录', 'notInstalled')!.keys()], ['@miorin/dsh-file-based-context-continuation'])
  assert.deepEqual([...search('dsh-file-based-context-continuation', 'notInstalled')!.keys()], ['@miorin/dsh-file-based-context-continuation'])
  assert.equal(search('history', 'notInstalled')!.size, 0)
  assert.equal(search('history', 'disabled')!.size, 0)
  assert.equal(search('history', 'npm')!.size, 0)
  const off = createBundleSearch(statuses, new Map([[kit, { ...catalog, enabled: false }]]))
  assert.equal(off('', 'enabled')!.size, 0)
  assert.deepEqual([...off('history', 'disabled')!.keys()], [kit])
})

test('keeps names searchable with missing inventory', () => {
  const partial = createBundleSearch(statuses, new Map())
  assert.deepEqual([...partial(kit, 'enabled')!.keys()], [kit])
  assert.deepEqual([...partial('搜索插件', 'all')!.keys()], [solo])
  assert.equal(partial('history', 'all')!.size, 0)
})
