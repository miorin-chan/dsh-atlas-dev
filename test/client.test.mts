import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { createElement } from 'react'
import { act, create, type ReactTestInstance } from 'react-test-renderer'

let registration: { id: string; factory: (require: (id: string) => unknown) => { inject: string[]; apply: (ctx: unknown) => void } }
;(globalThis as Record<string, unknown>).window = {
  __ModuleLoader__: { load(entry: typeof registration) { registration = entry } },
}
await import('../client.js')
delete (globalThis as Record<string, unknown>).window
assert.equal(registration!.id, '@miorin/dsh-atlas-dev')

const testRequire = createRequire(import.meta.url)

interface StubSegmentOption {
  readonly value: string
  readonly label: string
  readonly disabled?: boolean
  readonly title?: string
}

const testPrimitivesStub = {
  Button: ({
    icon,
    children,
    variant,
    size,
    ...rest
  }: Record<string, unknown>) => createElement('button', {
    type: 'button',
    'data-button-variant': variant,
    'data-button-size': size,
    ...rest,
  }, icon as never, children as never),
  IconChevronRightOutlineRegular: (props: Record<string, unknown>) => createElement('svg', { 'data-icon': 'chevron-right', ...props }),
  IconChevronsUpDownOutlineMedium: (props: Record<string, unknown>) => createElement('svg', { 'data-icon': 'chevrons-up-down', ...props }),
  IconRightUpOutlineRegular: (props: Record<string, unknown>) => createElement('svg', { 'data-icon': 'right-up', ...props }),
  Input: ({
    className,
    ...rest
  }: Record<string, unknown>) => createElement('span', { className, 'data-primitive-input': '' }, createElement('input', rest)),
  PluginArtworkDefault: (props: Record<string, unknown>) => createElement('svg', { 'data-artwork': 'default', ...props }),
  PluginArtworkSubagent: (props: Record<string, unknown>) => createElement('svg', { 'data-artwork': 'subagent', ...props }),
  SegmentedControl: ({
    id,
    value,
    options,
    onChange,
    label,
    disabled,
    className,
  }: {
    id: string
    value: string
    options: readonly StubSegmentOption[]
    onChange: (next: string) => void
    label: string
    disabled?: boolean
    className?: string
  }) => createElement(
    'div',
    {
      role: 'tablist',
      id,
      'aria-label': label,
      'data-segmented-value': value,
      className,
    },
    options.map(option => createElement('button', {
      key: option.value,
      type: 'button',
      role: 'tab',
      id: `${id}-${option.value}`,
      'data-segment-value': option.value,
      'aria-selected': option.value === value,
      disabled: Boolean(disabled || option.disabled),
      title: option.title,
      onClick: () => {
        if (!disabled && !option.disabled && option.value !== value) {
          onChange(option.value)
        }
      },
    }, option.label)),
  ),
  StateDot: ({ state, size, className }: Record<string, unknown>) => createElement('span', {
    'data-state-dot': state,
    'data-state-dot-size': size,
    className,
  }),
  Tag: ({ tone, className, children }: Record<string, unknown>) => createElement('span', {
    'data-tag-tone': tone,
    className,
  }, children as never),
  Tooltip: ({
    children,
    label,
  }: {
    children: unknown
    label?: string
  }) => createElement('span', { 'data-test-tooltip-label': label }, children as never),
}

const plugin = registration!.factory(id => id === '@deepseek-ai/dsh-client-ui-primitives' ? testPrimitivesStub : testRequire(id))

function textContent(node: ReactTestInstance): string {
  return node.children
    .map(child => (typeof child === 'string' ? child : textContent(child)))
    .join('')
}

test('declares services, registers slots and 8 locales, and disposes cleanly', () => {
  const effects: Array<() => void> = []
  const subscriptions = new Set<string>()
  const slots = new Map<string, { name: string; options: Record<string, unknown>; render: (p: Record<string, unknown>) => unknown }>()
  const locales = new Map<string, Record<string, Record<string, string>>>()

  const form = {
    snapshot: { status: 'ready', writable: true, revision: 1, value: { localWorkspaceDir: '' } },
    getSnapshot() { return this.snapshot },
    subscribe() { return () => {} },
  }
  const subscribe = (event: string) => {
    subscriptions.add(event)
    return () => subscriptions.delete(event)
  }

  assert.deepEqual(plugin.inject, ['locale', 'slots', 'remote', 'remote.pluginManager', 'configForms'])
  plugin.apply({
    effect(install: () => () => void) { effects.push(install()) },
    on: subscribe,
    remote: { pluginManager: {}, $on: subscribe },
    configForms: { get(id: string) { assert.equal(id, 'dsh-atlas-dev'); return form } },
    locale: {
      bind: () => (key: string) => key,
      subscribe: () => () => {},
      getSnapshot: () => 'en',
      register(namespace: string, labels: Record<string, Record<string, string>>) {
        locales.set(namespace, labels)
        return () => locales.delete(namespace)
      },
    },
    slots: {
      inject(slot: string, register: () => () => void) {
        assert.ok(slot === 'plugins.bundle.config' || slot === 'plugins.detail.badge' || slot === 'plugins.detail.section')
        return register()
      },
      register(options: Record<string, unknown>, render: (p: Record<string, unknown>) => unknown) {
        slots.set(`${options.name}:${options.key ?? options.id}`, { name: String(options.name), options, render })
        return () => slots.delete(`${options.name}:${options.key ?? options.id}`)
      },
    },
  })

  assert.equal(slots.get('plugins.bundle.config:@miorin/dsh-atlas-dev')?.name, 'plugins.bundle.config')
  assert.equal(slots.get('plugins.detail.badge:@miorin/dsh-atlas-dev')?.options.locale, 'dsh-atlas-dev')
  assert.equal(slots.get('plugins.detail.section:@miorin/dsh-atlas-dev')?.options.locale, 'dsh-atlas-dev')
  assert.deepEqual([...subscriptions].sort(), ['connection/reset', 'plugin-manager/changed'])

  const labels = locales.get('dsh-atlas-dev')!
  const expectedLocales = ['en', 'zh', 'ja', 'de', 'es', 'fr', 'pt', 'ru']
  assert.deepEqual(Object.keys(labels).sort(), [...expectedLocales].sort())
  for (const [language, localized] of Object.entries(labels)) {
    assert.deepEqual(Object.keys(localized).sort(), Object.keys(labels.en).sort(), language)
    const { meta } = JSON.parse(readFileSync(new URL(`../locale/${language}.json`, import.meta.url), 'utf8')) as {
      meta: { title: string; description: string; detail: string }
    }
    assert.ok(meta.title.length > 0, language)
    assert.ok(meta.description.length > 0, language)
    assert.equal(meta.detail, `docs/DETAIL.${language}.md`, language)
    assert.equal(existsSync(new URL(`../${meta.detail}`, import.meta.url)), true, meta.detail)
    if (language === 'zh') assert.equal(meta.title, '开发模块化改良计划')
    if (language === 'en') assert.equal(meta.title, 'Development Modular Improvement Plan')
  }

  for (const dispose of effects.reverse()) dispose()
  assert.equal(locales.size, 0)
  assert.equal(slots.size, 0)
  assert.equal(subscriptions.size, 0)
})

test('renders dev workspace panel, handles @miorin/dsh-atlas-atlas and member switches, and excludes self', async () => {
  const effects: Array<() => void> = []
  const mutations: unknown[][] = []
  const fetchRequests: Array<{ action: string; packageName?: string; memberName?: string; mode?: string }> = []
  const openedBundles: string[] = []
  const originalFetch = globalThis.fetch

  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as { action: string; packageName?: string; memberName?: string; mode?: string }
    fetchRequests.push(body)
    if (body.action === 'overview') {
      return {
        async json() {
          return {
            ok: true,
            value: {
              workspaceDir: form.snapshot.value.localWorkspaceDir,
              workspaceDirValid: form.snapshot.value.localWorkspaceDir.startsWith('/'),
              bundles: [
                {
                  packageName: '@miorin/dsh-atlas-atlas',
                  installed: true,
                  enabled: true,
                  official: false,
                  isAggregate: false,
                  manageable: true,
                  mode: 'npm',
                  currentSource: '@miorin/dsh-atlas-atlas@0.2.1',
                  currentVersion: '0.2.1',
                  canSwitchToLocal: true,
                  canSwitchToNpm: false,
                  localCheckoutAvailable: true,
                  members: [],
                  membersReady: false,
                },
                {
                  packageName: '@miorin/dsh-atlas-list',
                  installed: true,
                  enabled: true,
                  official: false,
                  isAggregate: true,
                  manageable: true,
                  mode: 'local',
                  currentSource: 'link:/repos/dsh-atlas-list',
                  currentVersion: '0.1.0',
                  canSwitchToLocal: true,
                  canSwitchToNpm: true,
                  localCheckoutAvailable: true,
                  members: [
                    {
                      name: '@miorin/dsh-watched-sessions',
                      checkoutDir: '/repos/dsh-watched-sessions',
                      available: true,
                      bundledAvailable: true,
                      mode: 'local',
                      canSwitchToLocal: false,
                      canSwitchToNpm: true,
                      version: '0.1.3',
                    },
                    {
                      name: '@miorin/dsh-session-draft',
                      checkoutDir: '/repos/dsh-session-draft',
                      available: true,
                      bundledAvailable: true,
                      mode: 'npm',
                      canSwitchToLocal: true,
                      canSwitchToNpm: false,
                      version: '0.1.1',
                    },
                  ],
                  membersReady: true,
                },
                {
                  packageName: '@miorin/dsh-atlas-session',
                  installed: true,
                  enabled: false,
                  official: false,
                  isAggregate: true,
                  manageable: true,
                  mode: 'npm',
                  currentSource: '@miorin/dsh-atlas-session@0.1.0',
                  currentVersion: '0.1.0',
                  canSwitchToLocal: true,
                  canSwitchToNpm: false,
                  localCheckoutAvailable: true,
                  members: [
                    {
                      name: '@miorin/dsh-next-actions',
                      checkoutDir: '/repos/dsh-next-actions',
                      available: true,
                      bundledAvailable: true,
                      mode: 'npm',
                      canSwitchToLocal: false,
                      canSwitchToNpm: false,
                      version: '0.1.9',
                    },
                  ],
                  membersReady: true,
                },
              ],
            },
          }
        },
      } as unknown as Response
    }
    if (body.action === 'inspect') {
      const isSession = body.packageName === '@miorin/dsh-atlas-session'
      const isList = body.packageName === '@miorin/dsh-atlas-list'
      const isAtlas = body.packageName === '@miorin/dsh-atlas-atlas'
      return {
        async json() {
          return {
            ok: true,
            value: {
              packageName: body.packageName,
              installed: true,
              enabled: !isSession,
              official: false,
              isAggregate: isList || isSession,
              manageable: true,
              mode: isList ? 'local' : 'npm',
              currentSource: isList ? 'link:/repos/dsh-atlas-list' : `${body.packageName}@0.1.0`,
              canSwitchToLocal: true,
              canSwitchToNpm: isList,
              localCheckoutAvailable: true,
              members: isList
                ? [
                  {
                    name: '@miorin/dsh-watched-sessions',
                    checkoutDir: '/repos/dsh-watched-sessions',
                    available: true,
                    bundledAvailable: true,
                    mode: 'local',
                    canSwitchToLocal: false,
                    canSwitchToNpm: true,
                    version: '0.1.3',
                  },
                  {
                    name: '@miorin/dsh-session-draft',
                    checkoutDir: '/repos/dsh-session-draft',
                    available: true,
                    bundledAvailable: true,
                    mode: 'npm',
                    canSwitchToLocal: true,
                    canSwitchToNpm: false,
                    version: '0.1.1',
                  },
                ]
                : isSession
                  ? [{
                    name: '@miorin/dsh-next-actions',
                    checkoutDir: '/repos/dsh-next-actions',
                    available: true,
                    bundledAvailable: true,
                    mode: 'npm',
                    canSwitchToLocal: false,
                    canSwitchToNpm: false,
                    version: '0.1.9',
                  }]
                  : [],
              membersReady: !isAtlas,
            },
          }
        },
      } as unknown as Response
    }
    return {
      async json() {
        return {
          ok: true,
          value: {
            packageName: body.packageName,
            installed: true,
            enabled: true,
            official: false,
            isAggregate: body.packageName === '@miorin/dsh-atlas-list',
            manageable: true,
            mode: body.mode === 'npm' && body.action === 'switch' ? 'npm' : 'local',
            currentSource: body.mode === 'npm' && body.action === 'switch'
              ? `${body.packageName}@0.2.1`
              : `link:/repos/${body.packageName?.split('/')[1]}`,
            canSwitchToLocal: false,
            canSwitchToNpm: true,
            localCheckoutAvailable: true,
            members: body.packageName === '@miorin/dsh-atlas-list'
              ? [{
                name: '@miorin/dsh-watched-sessions',
                checkoutDir: '/repos/dsh-watched-sessions',
                available: true,
                bundledAvailable: true,
                mode: 'local',
                canSwitchToLocal: false,
                canSwitchToNpm: true,
                version: '0.1.3',
              }]
              : [],
            membersReady: true,
          },
        }
      },
    } as unknown as Response
  }) as unknown as typeof fetch

  const form = {
    snapshot: { status: 'ready', writable: true, revision: 1, value: { localWorkspaceDir: '/repos' } },
    listeners: new Set<() => void>(),
    getSnapshot() { return this.snapshot },
    subscribe(listener: () => void) {
      this.listeners.add(listener)
      return () => { this.listeners.delete(listener) }
    },
    async mutate(ops: unknown[]) {
      mutations.push(ops)
      return true
    },
  }

  const slots = new Map<string, (props: Record<string, unknown>) => unknown>()
  plugin.apply({
    effect(install: () => () => void) { effects.push(install()) },
    on: () => () => {},
    get(service: string) {
      if (service === 'pluginNavigation') {
        return {
          openBundle(packageName: string) { openedBundles.push(packageName) },
        }
      }
      return undefined
    },
    remote: {
      pluginManager: {
        async listBundles() {
          return {
            ok: true,
            value: [
              { name: '@miorin/dsh-atlas-atlas', meta: { title: 'Atlas Manager', icon: 'data:image/svg+xml,atlas' }, rows: [] },
              {
                name: '@miorin/dsh-atlas-list',
                meta: { title: 'List Atlas' },
                rows: [
                  { rowId: 'watched', moduleName: '@miorin/dsh-watched-sessions', meta: { title: 'Watched Sessions', icon: 'data:image/svg+xml,watched' } },
                  { rowId: 'draft', moduleName: '@miorin/dsh-session-draft', meta: { title: 'Session Draft' } },
                ],
              },
              {
                name: '@miorin/dsh-atlas-session',
                meta: { title: 'Session Atlas' },
                rows: [
                  { rowId: 'next', moduleName: '@miorin/dsh-next-actions', meta: { title: 'Next Actions' } },
                ],
              },
            ],
          }
        },
      },
      $on: () => () => {},
    },
    configForms: { get: () => form },
    locale: {
      bind: () => (key: string) => key,
      resolveText: (text: unknown) => (typeof text === 'string' ? text : ''),
      register: () => () => {},
      subscribe: () => () => {},
      getSnapshot: () => 'en',
    },
    slots: {
      inject: (_: string, register: () => () => void) => register(),
      register(options: { name: string }, render: (props: Record<string, unknown>) => unknown) {
        slots.set(options.name, render)
        return () => {}
      },
    },
  })

  const Panel = slots.get('plugins.bundle.config')!
  const DetailSection = slots.get('plugins.detail.section')!
  const DetailBadge = slots.get('plugins.detail.badge')!

  let summaryView: ReturnType<typeof create> | undefined
  let pageView: ReturnType<typeof create> | undefined
  let atlasDetailView: ReturnType<typeof create> | undefined
  let selfDetailView: ReturnType<typeof create> | undefined
  let listDetailView: ReturnType<typeof create> | undefined
  let badgeView: ReturnType<typeof create> | undefined
  let npmDetailView: ReturnType<typeof create> | undefined
  let rowDetailView: ReturnType<typeof create> | undefined
  let rowBadgeView: ReturnType<typeof create> | undefined
  let npmRowDetailView: ReturnType<typeof create> | undefined

  try {
    await act(async () => {
      summaryView = create(createElement(Panel as never, { view: 'summary', useRemoteAccess: () => true }))
      pageView = create(createElement(Panel as never, { view: 'page', useRemoteAccess: () => true }))
    })
    assert.equal(summaryView!.toJSON(), null)

    // Panel renders workspace path editor, @miorin/dsh-atlas-atlas, @miorin/dsh-atlas-list, and @miorin/dsh-atlas-session without raw link paths.
    const pageText = textContent(pageView!.root)
    assert.equal(pageText.includes('link:/repos'), false)

    const input = pageView!.root.findByType('input')
    assert.equal(input.props.value, '/repos')
    await act(async () => {
      input.props.onChange({ currentTarget: { value: 'relative/path' } })
    })
    assert.equal(pageView!.root.findByType('input').props['aria-invalid'], true)
    assert.ok(pageView!.root.findAll(n => n.type === 'p' && n.children.includes('invalidWorkspaceDir')).length > 0)

    await act(async () => {
      pageView!.root.findByType('input').props.onChange({ currentTarget: { value: '/next-repos' } })
    })
    await act(async () => {
      pageView!.root.findByProps({ className: 'dsh-atlas-dev-save' }).props.onClick()
    })
    assert.deepEqual(mutations, [[{ op: 'set', path: ['localWorkspaceDir'], value: '/next-repos' }]])

    // Icons render custom SVG URLs when available and fall back to PluginArtworkDefault otherwise.
    const atlasRow = pageView!.root.findByProps({ 'data-atlas-dev-bundle': '@miorin/dsh-atlas-atlas' })
    assert.equal(atlasRow.findByType('img').props.src, 'data:image/svg+xml,atlas')
    const listRow = pageView!.root.findByProps({ 'data-atlas-dev-bundle': '@miorin/dsh-atlas-list' })
    assert.ok(listRow.findByProps({ 'data-artwork': 'default' }))
    assert.equal(textContent(listRow.findByProps({ className: 'dsh-atlas-dev-count' })), '1/2')

    const sessionRow = pageView!.root.findByProps({ 'data-atlas-dev-bundle': '@miorin/dsh-atlas-session' })
    assert.equal(sessionRow.props['data-bundle-state'], 'off')

    // Open-bundle jump arrow triggers pluginNavigation.openBundle.
    pageView!.root.findByProps({ 'data-atlas-dev-open': '@miorin/dsh-atlas-atlas' }).props.onClick()
    assert.deepEqual(openedBundles, ['@miorin/dsh-atlas-atlas'])

    // Members start collapsed and expand individually or via expand-all.
    assert.equal(pageView!.root.findAllByProps({ 'data-atlas-dev-members-body': '@miorin/dsh-atlas-list' }).length, 0)
    await act(async () => {
      pageView!.root.findByProps({ 'data-atlas-dev-expand': '@miorin/dsh-atlas-list' }).props.onClick()
    })
    const listBody = pageView!.root.findByProps({ 'data-atlas-dev-members-body': '@miorin/dsh-atlas-list' })
    const watchedMemberRow = listBody.findByProps({ 'data-local-dev-member': '@miorin/dsh-watched-sessions' })
    assert.equal(textContent(watchedMemberRow.findByProps({ className: 'dsh-atlas-dev-member-title' })), 'Watched Sessions')
    assert.equal(watchedMemberRow.findByType('img').props.src, 'data:image/svg+xml,watched')
    const draftMemberRow = listBody.findByProps({ 'data-local-dev-member': '@miorin/dsh-session-draft' })
    assert.ok(draftMemberRow.findByProps({ 'data-artwork': 'subagent' }))

    // Master expand-all expands remaining aggregates, then collapses all when pressed again.
    await act(async () => {
      pageView!.root.findByProps({ 'data-atlas-dev-expand-all': '' }).props.onClick()
    })
    const sessionBody = pageView!.root.findByProps({ 'data-atlas-dev-members-body': '@miorin/dsh-atlas-session' })
    assert.equal(sessionBody.findAllByProps({ role: 'tablist' }).length, 0)
    assert.ok(sessionBody.findAll(n => n.type === 'p' && n.children.includes('parentNpmHint')).length > 0)
    await act(async () => {
      pageView!.root.findByProps({ 'data-atlas-dev-expand-all': '' }).props.onClick()
    })
    assert.equal(pageView!.root.findAllByProps({ 'data-atlas-dev-members-body': '@miorin/dsh-atlas-list' }).length, 0)
    assert.equal(pageView!.root.findAllByProps({ 'data-atlas-dev-members-body': '@miorin/dsh-atlas-session' }).length, 0)

    // Bundle-level SegmentedControl & Promote-all switches fire expected requests.
    await act(async () => {
      atlasRow.findByProps({ 'data-segment-value': 'local' }).props.onClick()
    })
    assert.ok(fetchRequests.some(req => req.action === 'switch' && req.packageName === '@miorin/dsh-atlas-atlas' && req.mode === 'local'))

    await act(async () => {
      pageView!.root.findByProps({ 'data-atlas-dev-promote': '@miorin/dsh-atlas-list' }).props.onClick()
    })
    assert.ok(fetchRequests.some(req => req.action === 'switch' && req.packageName === '@miorin/dsh-atlas-list' && req.mode === 'local'))

    // Re-expand list after promote test to verify member switch from pageView.
    await act(async () => {
      pageView!.root.findByProps({ 'data-atlas-dev-expand': '@miorin/dsh-atlas-list' }).props.onClick()
    })
    await act(async () => {
      pageView!.root.findByProps({ 'data-local-dev-member': '@miorin/dsh-session-draft' })
        .findByProps({ 'data-segment-value': 'local' })
        .props.onClick()
    })
    assert.ok(fetchRequests.some(req =>
      req.action === 'switch-member'
      && req.packageName === '@miorin/dsh-atlas-list'
      && req.memberName === '@miorin/dsh-session-draft'
      && req.mode === 'local',
    ))

    // Detail slots render for @miorin/dsh-atlas-atlas, aggregates, and row subjects, but return null for self (@miorin/dsh-atlas-dev).
    await act(async () => {
      atlasDetailView = create(createElement(DetailSection as never, {
        subject: { kind: 'bundle', pkg: { name: '@miorin/dsh-atlas-atlas', installed: true, availability: 'profile', official: false, enabled: true, rows: [] } },
        t: (key: string) => key,
        useRemoteAccess: () => true,
      }))
      selfDetailView = create(createElement(DetailSection as never, {
        subject: { kind: 'bundle', pkg: { name: '@miorin/dsh-atlas-dev', installed: true, availability: 'profile', official: false, enabled: true, rows: [] } },
        t: (key: string) => key,
        useRemoteAccess: () => true,
      }))
      listDetailView = create(createElement(DetailSection as never, {
        subject: { kind: 'bundle', pkg: { name: '@miorin/dsh-atlas-list', installed: true, availability: 'profile', official: false, enabled: true, rows: [] } },
        t: (key: string) => key,
        useRemoteAccess: () => true,
      }))
      badgeView = create(createElement(DetailBadge as never, {
        subject: { kind: 'bundle', pkg: { name: '@miorin/dsh-atlas-list', installed: true, availability: 'profile', official: false, enabled: true, rows: [] } },
        t: (key: string) => key,
      }))
      npmDetailView = create(createElement(DetailSection as never, {
        subject: { kind: 'bundle', pkg: { name: '@miorin/dsh-atlas-session', installed: true, availability: 'profile', official: false, enabled: true, rows: [] } },
        t: (key: string) => key,
        useRemoteAccess: () => true,
      }))
      rowDetailView = create(createElement(DetailSection as never, {
        subject: {
          kind: 'row',
          pkg: { name: '@miorin/dsh-atlas-list', installed: true, availability: 'profile', official: false, enabled: true, rows: [] },
          row: { rowId: 'watched', moduleName: '@miorin/dsh-watched-sessions', enabled: true },
        },
        t: (key: string) => key,
        useRemoteAccess: () => true,
      }))
      rowBadgeView = create(createElement(DetailBadge as never, {
        subject: {
          kind: 'row',
          pkg: { name: '@miorin/dsh-atlas-list', installed: true, availability: 'profile', official: false, enabled: true, rows: [] },
          row: { rowId: 'watched', moduleName: '@miorin/dsh-watched-sessions', enabled: true },
        },
        t: (key: string) => key,
      }))
      npmRowDetailView = create(createElement(DetailSection as never, {
        subject: {
          kind: 'row',
          pkg: { name: '@miorin/dsh-atlas-session', installed: true, availability: 'profile', official: false, enabled: true, rows: [] },
          row: { rowId: 'next', moduleName: '@miorin/dsh-next-actions', enabled: true },
        },
        t: (key: string) => key,
        useRemoteAccess: () => true,
      }))
    })

    assert.equal(selfDetailView!.toJSON(), null)
    const atlasSection = atlasDetailView!.root.findByProps({ 'data-atlas-local-dev-section': '@miorin/dsh-atlas-atlas' })
    fetchRequests.length = 0
    await act(async () => {
      atlasSection.findByProps({ 'data-segment-value': 'local' }).props.onClick()
    })
    assert.ok(fetchRequests.some(req => req.action === 'switch' && req.packageName === '@miorin/dsh-atlas-atlas' && req.mode === 'local'))

    const badgeTag = badgeView!.root.findByProps({ 'data-tag-tone': 'info' })
    assert.deepEqual(badgeTag.children, ['localSourceTag (1/2)'])

    const draftRow = listDetailView!.root.findByProps({ 'data-local-dev-member': '@miorin/dsh-session-draft' })
    assert.ok(textContent(draftRow).includes('Session Draft'))
    await act(async () => { draftRow.findByProps({ 'data-segment-value': 'local' }).props.onClick() })
    assert.ok(fetchRequests.some(req =>
      req.action === 'switch-member'
      && req.packageName === '@miorin/dsh-atlas-list'
      && req.memberName === '@miorin/dsh-session-draft'
      && req.mode === 'local',
    ))

    const npmMemberItem = npmDetailView!.root.findByProps({ 'data-local-dev-member': '@miorin/dsh-next-actions' })
    assert.equal(npmMemberItem.findAllByProps({ role: 'tablist' }).length, 0)
    assert.ok(npmDetailView!.root.findAll(n => n.type === 'p' && n.children.includes('parentNpmHint')).length > 0)
    assert.equal(npmRowDetailView!.toJSON(), null)

    assert.ok(rowBadgeView!.root.findByProps({ 'data-atlas-local-badges': '@miorin/dsh-watched-sessions' }))
    const rowFeature = rowDetailView!.root.findByProps({ 'data-local-dev-member': '@miorin/dsh-watched-sessions' })
    await act(async () => { rowFeature.findByProps({ 'data-segment-value': 'npm' }).props.onClick() })
    assert.ok(fetchRequests.some(req =>
      req.action === 'switch-member'
      && req.packageName === '@miorin/dsh-atlas-list'
      && req.memberName === '@miorin/dsh-watched-sessions'
      && req.mode === 'npm',
    ))
  } finally {
    globalThis.fetch = originalFetch
    for (const mounted of [summaryView, pageView, atlasDetailView, selfDetailView, listDetailView, badgeView, npmDetailView, rowDetailView, rowBadgeView, npmRowDetailView]) {
      if (mounted !== undefined) act(() => mounted.unmount())
    }
    for (const dispose of effects.reverse()) dispose()
  }
  assert.equal(form.listeners.size, 0)
})
