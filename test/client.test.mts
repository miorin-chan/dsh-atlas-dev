import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { createElement } from 'react'
import { act, create, type ReactTestInstance } from 'react-test-renderer'
import { COLLECTION_MEMBER_LIMIT, COLLECTIONS_ROUTE } from '../lib/collection-types.js'
import { LOCAL_DEV_ROUTE } from '../lib/local-dev-types.js'

;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true

let registration: { id: string; factory: (require: (id: string) => unknown) => { name?: string; inject: string[]; apply: (ctx: unknown) => void } }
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
  IconCheckOutlineMedium: (props: Record<string, unknown>) => createElement('svg', { 'data-icon': 'check', ...props }),
  IconChevronRightOutlineRegular: (props: Record<string, unknown>) => createElement('svg', { 'data-icon': 'chevron-right', ...props }),
  IconChevronsUpDownOutlineMedium: (props: Record<string, unknown>) => createElement('svg', { 'data-icon': 'chevrons-up-down', ...props }),
  IconCloseOutlineRegular: (props: Record<string, unknown>) => createElement('svg', { 'data-icon': 'close', ...props }),
  IconEditOutlineRegular: (props: Record<string, unknown>) => createElement('svg', { 'data-icon': 'edit', ...props }),
  IconEyeOutlineRegular: (props: Record<string, unknown>) => createElement('svg', { 'data-icon': 'eye', ...props }),
  IconPlusOutlineRegular: (props: Record<string, unknown>) => createElement('svg', { 'data-icon': 'plus', ...props }),
  IconRightUpOutlineRegular: (props: Record<string, unknown>) => createElement('svg', { 'data-icon': 'right-up', ...props }),
  IconSearchOutlineRegular: (props: Record<string, unknown>) => createElement('svg', { 'data-icon': 'search', ...props }),
  IconTrashOutlineRegular: (props: Record<string, unknown>) => createElement('svg', { 'data-icon': 'trash', ...props }),
  Modal: ({
    open,
    title,
    description,
    className,
    children,
    footer,
  }: Record<string, unknown>) => open
    ? createElement('div', { role: 'dialog', className, 'data-modal-title': title }, description as never, children as never, footer as never)
    : null,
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
  Switch: ({ checked, disabled, label, title, describedBy, onChange }: {
    checked: boolean; disabled: boolean; label: string; title?: string; describedBy: string; onChange: (checked: boolean) => void
  }) => createElement('button', {
    type: 'button', role: 'switch', 'aria-checked': checked, 'aria-label': label, 'aria-describedby': describedBy,
    disabled, title, onClick: () => { if (!disabled) onChange(!checked) },
  }),
  Tag: ({ tone, className, children }: Record<string, unknown>) => createElement('span', {
    'data-tag-tone': tone,
    className,
  }, children as never),
  Toast: ({ text }: { text: string }) => createElement('div', { 'data-test-toast': '' }, text),
  Tooltip: ({
    children,
    label,
  }: {
    children: unknown
    label?: string
  }) => createElement('span', { 'data-test-tooltip-label': label }, children as never),
}

const plugin = registration!.factory(id => id === '@deepseek-ai/dsh-client-ui-primitives' ? testPrimitivesStub : testRequire(id))

function mountSync(element: Parameters<typeof create>[0]): ReturnType<typeof create> {
  let view: ReturnType<typeof create>
  act(() => { view = create(element) })
  return view!
}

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
  const opened: string[] = []
  let navigationAvailable = true
  let currentLanguage = 'zh'

  const form = {
    snapshot: { status: 'ready', writable: true, revision: 1, value: { localWorkspaceDir: '' } },
    getSnapshot() { return this.snapshot },
    subscribe() { return () => {} },
  }
  const subscribe = (event: string) => {
    subscriptions.add(event)
    return () => subscriptions.delete(event)
  }

  assert.equal(plugin.name, '@miorin/dsh-atlas-dev')
  assert.deepEqual(plugin.inject, ['locale', 'slots', 'remote', 'remote.pluginManager', 'configForms'])
  plugin.apply({
    effect(install: () => () => void) { effects.push(install()) },
    on: subscribe,
    get: (name: string) => name === 'pluginNavigation' && navigationAvailable
      ? { openBundle: (bundle: string) => opened.push(bundle) }
      : undefined,
    remote: { pluginManager: {}, $on: subscribe },
    configForms: { get(id: string) { assert.equal(id, 'dsh-atlas-dev'); return form } },
    locale: {
      bind: (namespace: string) => (key: string, params?: { name: string }) =>
        locales.get(namespace)?.[currentLanguage][key].replace('{name}', params?.name ?? ''),
      subscribe: () => () => {},
      getSnapshot: () => currentLanguage,
      register(namespace: string, labels: Record<string, Record<string, string>>) {
        locales.set(namespace, labels)
        return () => locales.delete(namespace)
      },
    },
    slots: {
      inject(slot: string, register: () => () => void) {
        assert.ok(['plugins.tab', 'plugins.bundle.config', 'plugins.detail.actions', 'plugins.detail.badge', 'plugins.detail.section', 'shell.overlay'].includes(slot))
        return register()
      },
      registerFactory(options: Record<string, unknown>, render: (p: Record<string, unknown>) => unknown) {
        const name = String(options.name)
        slots.set(name, { name, options, render })
        return () => slots.delete(name)
      },
      register(options: Record<string, unknown>, render: (p: Record<string, unknown>) => unknown) {
        slots.set(`${options.name}:${options.key ?? options.id}`, { name: String(options.name), options, render })
        return () => slots.delete(`${options.name}:${options.key ?? options.id}`)
      },
    },
  })

  assert.equal(slots.get('plugins.bundle.config:@miorin/dsh-atlas-dev')?.name, 'plugins.bundle.config')
  const tab = slots.get('plugins.tab:dsh-atlas-dev')!
  assert.equal(tab.options.order, -800)
  assert.equal(slots.get('shell.overlay:miorin.plugin-tab-order')?.options.priority, -800)
  assert.equal(typeof tab.options.label, 'function')
  const tabLabel = tab.options.label as () => string
  assert.equal(slots.get('plugins.detail.actions:@miorin/dsh-atlas-dev')?.options.locale, 'dsh-atlas-dev')
  assert.equal(slots.get('plugins.detail.badge:@miorin/dsh-atlas-dev')?.options.locale, 'dsh-atlas-dev')
  assert.equal(slots.get('plugins.detail.section:@miorin/dsh-atlas-dev')?.options.locale, 'dsh-atlas-dev')
  assert.equal(slots.get('shell.overlay:@miorin/dsh-atlas-dev:diagnostics')?.options.locale, 'dsh-atlas-dev')
  assert.deepEqual([...subscriptions].sort(), ['connection/reset', 'plugin-manager/changed', 'slots/changed'])

  // Healthy state: shell.overlay pill renders null (completely invisible)
  const overlaySlot = slots.get('shell.overlay:@miorin/dsh-atlas-dev:diagnostics')!
  const healthyOverlay = mountSync(createElement(overlaySlot.render as never, {
    t: (key: string) => locales.get('dsh-atlas-dev')?.zh[key] ?? key,
  }))
  assert.equal(healthyOverlay.toJSON(), null)
  act(() => healthyOverlay.unmount())

  const labels = locales.get('dsh-atlas-dev')!
  const expectedLocales = ['en', 'zh', 'ja', 'de', 'es', 'fr', 'pt', 'ru']
  assert.deepEqual(Object.keys(labels).sort(), [...expectedLocales].sort())
  assert.equal('notInstalled' in labels.en, false)
  assert.equal('sourceLocal' in labels.en, false)
  for (const [language, localized] of Object.entries(labels)) {
    currentLanguage = language
    assert.ok(localized.devTab.length > 0, language)
    assert.equal(tabLabel(), localized.devTab, language)
    assert.deepEqual(Object.keys(localized).sort(), Object.keys(labels.en).sort(), language)
    const { meta } = JSON.parse(readFileSync(new URL(`../locale/${language}.json`, import.meta.url), 'utf8')) as {
      meta: { title: string; description: string; detail: string }
    }
    assert.ok(meta.title.length > 0, language)
    assert.equal(localized.devBundleTitle, meta.title, language)
    assert.ok(meta.description.length > 0, language)
    assert.equal(localized.devBundleDescription, meta.description, language)
    assert.equal(meta.detail, `docs/DETAIL.${language}.md`, language)
    assert.equal(existsSync(new URL(`../${meta.detail}`, import.meta.url)), true, meta.detail)
    if (language === 'zh') assert.equal(meta.title, '开发模块化改良计划')
    if (language === 'en') assert.equal(meta.title, 'Development Modular Improvement Plan')
  }

  currentLanguage = 'en'
  assert.equal(tabLabel(), 'Dev')
  currentLanguage = 'zh'
  assert.equal(tabLabel(), '开发')
  navigationAvailable = false
  const restricted = mountSync(createElement(tab.render as never, { openPackage: assert.fail, useRemoteAccess: () => false }))
  assert.equal(textContent(restricted.root.findByType('h2')), labels.zh.devBundleTitle)
  assert.equal(textContent(restricted.root.findByType('p')), labels.zh.readDenied)
  assert.equal(restricted.root.findAllByType('input').length, 0)
  assert.equal(restricted.root.findAllByType('button').length, 0)
  act(() => restricted.unmount())

  const shortcutId = 'dsh-atlas-dev.manager-shortcut'
  const shortcut = slots.get(shortcutId)
  assert.ok(shortcut)
  assert.equal(shortcut.options.scope, 'root')
  assert.equal(slots.has('plugins.detail.actions:@miorin/dsh-atlas-dev:open-dev-details'), false)
  const renderShortcut = () => createElement(shortcut.render as never)
  const view = mountSync(renderShortcut())
  assert.equal(view.toJSON(), null)
  navigationAvailable = true
  act(() => view.update(renderShortcut()))
  const button = view.root.findByType('button')
  assert.equal(button.props['data-atlas-dev-shortcut'], '')
  assert.equal(button.parent?.props['data-test-tooltip-label'], labels.zh.devBundleDescription)
  const title = button.findByProps({ className: 'dsh-atlas-dev-shortcut-title' })
  assert.equal(textContent(title), '开发模块化改良计划')
  assert.equal(textContent(button), '开发模块化改良计划')
  const icon = button.findByType('img')
  assert.match(icon.props.src, /^data:image\/svg\+xml[;,]/)
  assert.equal(icon.props.alt, '')
  assert.equal(button.children[0], icon)
  assert.equal(button.findByProps({ className: 'dsh-atlas-dev-shortcut-open' }).props['aria-hidden'], 'true')
  act(() => button.props.onClick())
  assert.deepEqual(opened, ['@miorin/dsh-atlas-dev'])
  const fromModules: string[] = []
  act(() => view.update(createElement(shortcut.render as never, { openPackage: (name: string) => fromModules.push(name) })))
  act(() => view.root.findByType('button').props.onClick())
  assert.deepEqual(fromModules, ['@miorin/dsh-atlas-dev'])
  assert.deepEqual(opened, ['@miorin/dsh-atlas-dev'])
  act(() => view.unmount())

  for (const dispose of effects.reverse()) dispose()
  assert.equal(slots.has(shortcutId), false)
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
  let finishStandaloneSwitch: (() => void) | undefined
  let holdSource: Promise<void> | undefined
  let releaseEntry!: () => void
  let watchedEnabled = true
  let sessionEnabled = false
  let nextEnabled = true
  const writes: Array<[string, boolean]> = []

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
                  enabled: sessionEnabled,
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
      const missingCheckout = body.packageName === '@example/missing-checkout'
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
              manageable: body.packageName !== '@example/read-only',
              mode: isList ? 'local' : 'npm',
              currentSource: isList ? 'link:/repos/dsh-atlas-list' : `${body.packageName}@0.1.0`,
              canSwitchToLocal: !missingCheckout,
              canSwitchToNpm: isList,
              localCheckoutAvailable: !missingCheckout,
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
    if (body.packageName === '@example/standalone') {
      await new Promise<void>(resolve => { finishStandaloneSwitch = resolve })
      return { async json() { return { ok: false, error: 'switch-failed', detail: 'fixture failure' } } } as Response
    }
    if (body.action === 'switch-member') await holdSource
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
                mode: body.memberName === '@miorin/dsh-watched-sessions' ? body.mode : 'local',
                canSwitchToLocal: body.mode === 'npm',
                canSwitchToNpm: body.mode !== 'npm',
                version: '0.1.3',
              }]
              : [],
            membersReady: true,
            restartRequired: body.memberName === '@miorin/dsh-watched-sessions',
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
        async listPlugins() {
          return { ok: true, value: [
            { entryId: 'watched/entry', enabled: watchedEnabled, fiberPhase: 'active' },
            { entryId: 'draft/entry', enabled: true, fiberPhase: 'active' },
            { entryId: 'draft/other', enabled: false, fiberPhase: null },
            ...(sessionEnabled ? [{ entryId: 'next/entry', enabled: nextEnabled, fiberPhase: 'active' }] : []),
          ] }
        },
        async setBundleEnabled(name: string, enabled: boolean) {
          writes.push([name, enabled])
          sessionEnabled = enabled
          return { ok: true, value: { application: 'applied' } }
        },
        async setPluginEnabled(id: string, enabled: boolean) {
          writes.push([id, enabled])
          if (id === 'next/entry') nextEnabled = enabled
          else {
            await new Promise<void>(resolve => { releaseEntry = resolve })
            watchedEnabled = enabled
          }
          return { ok: true, value: { application: 'applied' } }
        },
        async listBundles(...args: unknown[]) {
          if (args.length !== 1) {
            throw new Error(`client api: pluginManager/listBundles expected 1 argument(s), got ${args.length}`)
          }
          assert.deepEqual(args[0], {})
          return {
            ok: true,
            value: [
              { name: '@miorin/dsh-atlas-atlas', enabled: true, meta: { title: 'Atlas Manager', icon: 'data:image/svg+xml,atlas' }, rows: [] },
              {
                name: '@miorin/dsh-atlas-list',
                enabled: true,
                meta: { title: 'List Atlas' },
                rows: [
                  { rowId: 'watched', entryId: 'watched/entry', moduleName: '@miorin/dsh-watched-sessions/extra', meta: { title: 'Watched Sessions', icon: 'data:image/svg+xml,watched' } },
                  { rowId: 'draft', entryId: 'draft/entry', moduleName: '@miorin/dsh-session-draft', meta: { title: 'Session Draft' } },
                  { rowId: 'draft-2', entryId: 'draft/other', moduleName: '@miorin/dsh-session-draft/other', meta: { title: 'Extra Draft' } },
                ],
              },
              {
                name: '@miorin/dsh-atlas-session',
                enabled: sessionEnabled,
                readOnlyReason: sessionEnabled ? 'management-required' : undefined,
                meta: { title: 'Session Atlas' },
                rows: [
                  { rowId: 'next', entryId: sessionEnabled ? 'next/entry' : undefined, moduleName: '@miorin/dsh-next-actions', meta: { title: 'Next Actions' } },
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
      registerFactory: () => () => {},
      register(options: { name: string }, render: (props: Record<string, unknown>) => unknown) {
        slots.set(options.name, render)
        return () => {}
      },
    },
  })

  const Panel = slots.get('plugins.bundle.config')!
  const Tab = slots.get('plugins.tab')!
  const DetailAction = slots.get('plugins.detail.actions')!
  const DetailSection = slots.get('plugins.detail.section')!
  const DetailBadge = slots.get('plugins.detail.badge')!
  const detailProps = (name: string, useRemoteAccess = (_endpoint: string) => true) => ({
    subject: { kind: 'bundle', pkg: { name, installed: true, availability: 'profile', official: false, enabled: true, rows: [] } },
    t: (key: string) => key,
    useRemoteAccess,
  })
  const memberProps = (name: string, moduleName: string) => {
    const props = detailProps(name)
    return { ...props, subject: { ...props.subject, kind: 'row', row: { rowId: 'member', moduleName, enabled: true } } }
  }
  const detailViews: ReturnType<typeof create>[] = []
  const mount = (slot: typeof DetailAction, props: Record<string, unknown>) => {
    const view = create(createElement(slot as never, props))
    detailViews.push(view)
    return view
  }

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
    assert.equal(pageView!.root.findAllByType('h2').length, 0)

    // Only other packages need a detail shortcut from this tab.
    const fromDev: string[] = []
    let tabView: ReturnType<typeof create>
    await act(async () => {
      tabView = mount(Tab, { useRemoteAccess: () => true, openPackage: (name: string) => fromDev.push(name) })
    })
    const workspaceInput = (root: ReactTestInstance) => root
      .findByProps({ className: 'dsh-atlas-dev-workspace' }).findByType('input')
    assert.equal(workspaceInput(tabView!.root).props.value, '/repos')
    const toolbar = tabView!.root.findByProps({ 'data-atlas-dev-search': '', role: 'search' })
    await act(async () => { toolbar.findByProps({ 'data-search-filter': 'disabled' }).props.onClick() })
    const filtered = tabView!.root.findByProps({ 'data-atlas-dev-bundle': '@miorin/dsh-atlas-list' })
    const other = filtered.findByProps({ 'data-local-dev-member': '@miorin/dsh-session-draft' })
    assert.equal(textContent(other.findByProps({ className: 'dsh-atlas-dev-member-title' })), 'Extra Draft')
    assert.equal(textContent(other.findByProps({ className: 'dsh-search-reason' })), 'draft-2')
    assert.equal(other.findAllByProps({ role: 'switch' }).length, 0, 'a search cannot make a multi-row source unambiguous')
    assert.equal(textContent(filtered.findByProps({ className: 'dsh-atlas-dev-count' })), '1/2')
    assert.equal(filtered.findAllByProps({ 'data-atlas-dev-promote': '@miorin/dsh-atlas-list' }).length, 0)
    await act(async () => { toolbar.findByProps({ 'data-search-filter': 'all' }).props.onClick() })
    await act(async () => { toolbar.findByType('input').props.onChange({ currentTarget: { value: 'List Atlas' } }) })
    assert.ok(filtered.findByProps({ 'data-atlas-dev-promote': '@miorin/dsh-atlas-list' }))
    assert.equal(filtered.findByProps({ 'data-atlas-dev-expand': '@miorin/dsh-atlas-list' }).props['aria-expanded'], false)
    assert.ok(tabView!.root.findByProps({ 'data-atlas-dev-collections': '' }))
    assert.equal(tabView!.root.findAllByType('h2').length, 1)
    assert.ok(tabView!.root.findByProps({ 'data-plugin-toggle-bundle': '@miorin/dsh-atlas-list' }))
    assert.equal(tabView!.root.findAllByProps({ 'data-atlas-dev-open': '@miorin/dsh-atlas-dev' }).length, 0)
    tabView!.root.findByProps({ 'data-atlas-dev-open': '@miorin/dsh-atlas-list' }).props.onClick()
    assert.deepEqual(fromDev, ['@miorin/dsh-atlas-list'])
    assert.deepEqual(openedBundles, [])
    await act(async () => {
      tabView!.update(createElement(Tab as never, { useRemoteAccess: () => false, openPackage: () => {} }))
    })
    assert.equal(tabView!.root.findAllByType('input').length, 0)
    assert.equal(tabView!.root.findAllByProps({ 'data-atlas-dev-collections': '' }).length, 0)

    // Panel renders workspace path editor, @miorin/dsh-atlas-atlas, @miorin/dsh-atlas-list, and @miorin/dsh-atlas-session without raw link paths.
    const pageText = textContent(pageView!.root)
    assert.equal(pageText.includes('link:/repos'), false)

    const input = () => workspaceInput(pageView!.root)
    assert.equal(input().props.value, '/repos')
    await act(async () => {
      input().props.onChange({ currentTarget: { value: 'relative/path' } })
    })
    assert.equal(input().props['aria-invalid'], true)
    assert.ok(pageView!.root.findAll(n => n.type === 'p' && n.children.includes('invalidWorkspaceDir')).length > 0)

    await act(async () => {
      input().props.onChange({ currentTarget: { value: '/next-repos' } })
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
    assert.equal(sessionRow.findByProps({ role: 'switch' }).props['aria-checked'], false)
    assert.equal(textContent(sessionRow.findByProps({ className: 'dsh-plugin-phase' })), 'partOff')
    assert.equal(sessionRow.findAll(n => n.type === 'p' && n.children.includes('disabled')).length, 0)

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
    assert.equal(draftMemberRow.findAllByProps({ role: 'switch' }).length, 0, 'two patch rows share this checkout')
    const watched = () => watchedMemberRow.findByProps({ 'data-plugin-toggle-row': 'watched' })
    const watchedSwitch = () => watched().findByProps({ role: 'switch' })
    assert.equal(textContent(watched()), 'rowPhaseActive')
    assert.equal(watchedSwitch().props['aria-checked'], true)
    assert.equal(watchedSwitch().props['aria-describedby'], watched().findByProps({ className: 'dsh-plugin-phase' }).props.id)
    await act(async () => { watchedSwitch().props.onClick() })
    assert.deepEqual(writes, [['watched/entry', false]])
    assert.equal(atlasRow.findByProps({ 'data-segment-value': 'local' }).props.disabled, true)
    assert.equal(draftMemberRow.findByProps({ 'data-segment-value': 'local' }).props.disabled, true)
    assert.equal(listRow.findByProps({ 'data-atlas-dev-promote': '@miorin/dsh-atlas-list' }).props.disabled, true)
    await act(async () => { releaseEntry() })
    assert.equal(textContent(watched()), 'partOff')
    assert.equal(watchedSwitch().props['aria-checked'], false)
    assert.equal(pageView!.root.findByProps({ 'data-atlas-dev-expand': '@miorin/dsh-atlas-list' }).props['aria-expanded'], true)

    // Master expand-all expands remaining aggregates, then collapses all when pressed again.
    await act(async () => {
      pageView!.root.findByProps({ 'data-atlas-dev-expand-all': '' }).props.onClick()
    })
    const sessionBody = pageView!.root.findByProps({ 'data-atlas-dev-members-body': '@miorin/dsh-atlas-session' })
    assert.equal(sessionBody.findAllByProps({ role: 'tablist' }).length, 0)
    assert.equal(sessionBody.findAllByProps({ role: 'switch' }).length, 0)
    assert.equal(textContent(sessionBody.findByProps({ 'data-plugin-toggle-row': 'next' })), 'partOff')
    assert.ok(sessionBody.findAll(n => n.type === 'p' && n.children.includes('parentNpmHint')).length > 0)
    // A protected npm bundle still permits direct changes to an independently writable plugin.
    const sessionSwitch = () => sessionRow.findByProps({ 'data-plugin-toggle-bundle': '@miorin/dsh-atlas-session' }).findByProps({ role: 'switch' })
    await act(async () => { sessionSwitch().props.onClick() })
    assert.equal(sessionSwitch().props.disabled, true)
    assert.equal(sessionBody.findAllByProps({ role: 'tablist' }).length, 0)
    assert.equal(sessionBody.findByProps({ role: 'switch' }).props.disabled, false)
    await act(async () => { sessionBody.findByProps({ role: 'switch' }).props.onClick() })
    assert.deepEqual(writes.slice(1), [['@miorin/dsh-atlas-session', true], ['next/entry', false]])
    assert.equal(sessionBody.findByProps({ role: 'switch' }).props['aria-checked'], false)
    assert.equal(fetchRequests.some(request => request.action === 'switch-member'), false)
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
    let releaseSource!: () => void
    holdSource = new Promise(resolve => { releaseSource = resolve })
    await act(async () => {
      pageView!.root.findByProps({ 'data-local-dev-member': '@miorin/dsh-session-draft' })
        .findByProps({ 'data-segment-value': 'local' })
        .props.onClick()
    })
    assert.ok(pageView!.root.findAllByProps({ role: 'switch' }).every(control => control.props.disabled))
    await act(async () => { releaseSource() })
    assert.equal(atlasRow.findByProps({ role: 'switch' }).props.disabled, false)
    assert.ok(fetchRequests.some(req =>
      req.action === 'switch-member'
      && req.packageName === '@miorin/dsh-atlas-list'
      && req.memberName === '@miorin/dsh-session-draft'
      && req.mode === 'local',
    ))

    // Head actions use one global slot, including for packages outside the Atlas family.
    let atlasAction: ReturnType<typeof create>
    let rowAction: ReturnType<typeof create>
    let npmRowAction: ReturnType<typeof create>
    let standaloneAction: ReturnType<typeof create>
    let standaloneSection: ReturnType<typeof create>
    let missing: ReturnType<typeof create>
    const hidden: ReturnType<typeof create>[] = []
    fetchRequests.length = 0
    await act(async () => {
      atlasAction = mount(DetailAction, detailProps('@miorin/dsh-atlas-atlas'))
      rowAction = mount(DetailAction, memberProps('@miorin/dsh-atlas-list', '@miorin/dsh-watched-sessions/extra'))
      npmRowAction = mount(DetailAction, memberProps('@miorin/dsh-atlas-session', '@miorin/dsh-next-actions'))
      standaloneAction = mount(DetailAction, detailProps('@example/standalone', endpoint => endpoint !== 'pluginManager/removeBundle'))
      standaloneSection = mount(DetailSection, detailProps('@example/standalone'))
      missing = mount(DetailAction, detailProps('@example/missing-checkout'))
      const official = detailProps('@example/built-in')
      hidden.push(
        mount(DetailAction, detailProps('@miorin/dsh-atlas-dev')),
        mount(DetailAction, detailProps('@example/read-only')),
        mount(DetailAction, { ...official, subject: { ...official.subject, pkg: { ...official.subject.pkg, official: true } } }),
        mount(DetailAction, { ...official, subject: { kind: 'item', id: 'builtin-item' } }),
        mount(DetailAction, memberProps('@miorin/dsh-atlas-list', '@example/unmatched')),
      )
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

    for (const view of hidden) assert.equal(view.toJSON(), null)
    assert.equal(selfDetailView!.toJSON(), null)
    assert.equal(atlasDetailView!.toJSON(), null)
    assert.equal(fetchRequests.filter(req => req.action === 'inspect' && req.packageName === '@miorin/dsh-atlas-list').length, 1)
    assert.equal(missing!.root.findByProps({ 'data-segment-value': 'local' }).props.disabled, true)
    const localSegment = (view: ReturnType<typeof create>) => view.root.findByProps({ 'data-segment-value': 'local' })
    assert.equal(localSegment(standaloneAction!).props.disabled, true)
    localSegment(standaloneAction!).props.onClick()
    assert.equal(fetchRequests.some(req => req.action === 'switch'), false)
    await act(async () => {
      standaloneAction!.update(createElement(DetailAction as never, detailProps('@example/standalone')))
    })
    await act(async () => {
      localSegment(standaloneAction!).props.onClick()
      localSegment(standaloneAction!).props.onClick()
    })
    assert.equal(fetchRequests.filter(req => req.action === 'switch' && req.packageName === '@example/standalone').length, 1)
    assert.equal(localSegment(standaloneAction!).props.disabled, true)
    assert.match(textContent(standaloneSection!.root), /localDevWorking/)
    await act(async () => { finishStandaloneSwitch!() })
    assert.equal(localSegment(standaloneAction!).props.disabled, false)
    assert.match(textContent(standaloneSection!.root.findByProps({ role: 'alert' })), /fixture failure/)
    assert.equal(standaloneAction!.root.findByProps({ role: 'tablist' }).props['data-segmented-value'], 'npm')

    await act(async () => { localSegment(atlasAction!).props.onClick() })
    assert.ok(fetchRequests.some(req => req.action === 'switch' && req.packageName === '@miorin/dsh-atlas-atlas' && req.mode === 'local'))

    const badgeTag = badgeView!.root.findByProps({ 'data-tag-tone': 'info' })
    assert.deepEqual(badgeTag.children, ['localSourceTag (1/2)'])

    // Verify each surface mounts its scoped CSS slice cleanly without dead rules or full-panel bloat.
    const readStyle = (view: ReturnType<typeof create>) => String(view.root.findByType('style').children[0] ?? '')
    const assertSurfaceClassesCovered = (view: ReturnType<typeof create>, cssText: string, label: string) => {
      assert.doesNotMatch(cssText, /\.dsh-atlas-dev-btn:focus-visible/, `${label} must not contain dead btn selector`)
      const classes = new Set<string>()
      for (const node of view.root.findAll(n => typeof n.props?.className === 'string')) {
        for (const token of String(node.props.className).split(/\s+/u)) {
          if (token.startsWith('dsh-atlas-dev-')) classes.add(token)
        }
      }
      assert.ok(classes.size > 0, `${label} should render dsh-atlas-dev-* classes`)
      for (const cls of classes) {
        assert.ok(cssText.includes(`.${cls}`), `${label} style must define .${cls}`)
      }
    }

    const panelCss = readStyle(pageView!)
    const badgeCss = readStyle(badgeView!)
    const actionCss = readStyle(atlasAction!)
    const detailSectionCss = readStyle(listDetailView!)

    assertSurfaceClassesCovered(pageView!, panelCss, 'DevPanel')
    assertSurfaceClassesCovered(tabView!, panelCss, 'DevTab')
    assertSurfaceClassesCovered(badgeView!, badgeCss, 'LocalDevBadge')
    assertSurfaceClassesCovered(atlasAction!, actionCss, 'LocalDevDetailAction')
    assertSurfaceClassesCovered(listDetailView!, detailSectionCss, 'LocalDevDetailSection')

    assert.match(panelCss, /\.dsh-atlas-dev-panel\b/)
    assert.match(panelCss, /\.dsh-plugin-switches\b/)
    assert.match(panelCss, /\.dsh-atlas-dev-sr-only\b/)
    assert.match(panelCss, /\.dsh-atlas-dev-diag\b/)
    assert.match(panelCss, /@media \(prefers-reduced-motion: reduce\)/)
    assert.match(panelCss, /@media \(pointer: coarse\)/)
    assert.doesNotMatch(panelCss, /\.dsh-atlas-dev-detail\b/)
    assert.doesNotMatch(panelCss, /\.dsh-atlas-dev-tags\b/)

    assert.match(badgeCss, /\.dsh-atlas-dev-tags\b/)
    assert.match(badgeCss, /\.dsh-atlas-dev-tag\b/)
    assert.doesNotMatch(badgeCss, /\.dsh-atlas-dev-panel\b/)
    assert.doesNotMatch(badgeCss, /\.dsh-atlas-dev-detail\b/)
    assert.doesNotMatch(badgeCss, /\.dsh-atlas-dev-control\b/)

    assert.match(actionCss, /\.dsh-atlas-dev-control\b/)
    assert.doesNotMatch(actionCss, /\.dsh-atlas-dev-panel\b/)
    assert.doesNotMatch(actionCss, /\.dsh-atlas-dev-detail\b/)
    assert.doesNotMatch(actionCss, /\.dsh-atlas-dev-tags\b/)

    assert.match(detailSectionCss, /\.dsh-atlas-dev-detail\b/)
    assert.match(detailSectionCss, /\.dsh-atlas-dev-diag\b/)
    assert.match(detailSectionCss, /\.dsh-atlas-dev-member-list\b/)
    assert.match(detailSectionCss, /\.dsh-atlas-dev-promote:focus-visible\b/)
    assert.match(detailSectionCss, /@container \(max-width: 520px\)/)
    assert.doesNotMatch(detailSectionCss, /\.dsh-atlas-dev-panel\b/)
    assert.doesNotMatch(detailSectionCss, /\.dsh-atlas-dev-path-input\b/)
    assert.doesNotMatch(detailSectionCss, /\.dsh-atlas-dev-tags\b/)
    assert.doesNotMatch(detailSectionCss, /\.dsh-plugin-switches\b/)
    assert.equal(listDetailView!.root.findAllByProps({ role: 'switch' }).length, 0, 'other bundles have native row switches')
    assert.ok(badgeCss.length + actionCss.length + detailSectionCss.length < panelCss.length)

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
    assert.match(textContent(npmRowDetailView!.root), /parentNpmHint/)
    assert.equal(localSegment(npmRowAction!).props.disabled, true)
    assert.equal(localSegment(npmRowAction!).props.title, 'parentNpmHint')

    assert.ok(rowBadgeView!.root.findByProps({ 'data-atlas-local-badges': '@miorin/dsh-watched-sessions' }))
    assert.equal(rowDetailView!.toJSON(), null)
    await act(async () => { rowAction!.root.findByProps({ 'data-segment-value': 'npm' }).props.onClick() })
    assert.ok(fetchRequests.some(req =>
      req.action === 'switch-member'
      && req.packageName === '@miorin/dsh-atlas-list'
      && req.memberName === '@miorin/dsh-watched-sessions'
      && req.mode === 'npm',
    ))
    assert.equal(rowAction!.root.findByProps({ role: 'tablist' }).props['data-segmented-value'], 'npm')
    assert.match(textContent(rowDetailView!.root), /localDevRestart/)
    assert.equal(rowDetailView!.root.findAllByProps({ role: 'tablist' }).length, 0)
  } finally {
    finishStandaloneSwitch?.()
    globalThis.fetch = originalFetch
    for (const mounted of [summaryView, pageView, atlasDetailView, selfDetailView, listDetailView, badgeView, npmDetailView, rowDetailView, rowBadgeView, npmRowDetailView, ...detailViews]) {
      if (mounted !== undefined) act(() => mounted.unmount())
    }
    for (const dispose of effects.reverse()) dispose()
  }
  assert.equal(form.listeners.size, 0)
})

test('surfaces slot abdications, entry errors, module import errors, and long-animation-frame warnings cleanly', async () => {
  const effects: Array<() => void> = []
  const slots = new Map<string, (props: Record<string, unknown>) => unknown>()
  const eventListeners = new Map<string, Set<() => void>>()
  const entriesStateListeners = new Set<() => void>()
  const openedBundles: string[] = []
  let entryErrorListener: ((key: string, reg: { registrant?: string; locale?: string; options?: Record<string, unknown> }, error: unknown, info: { abdicated: boolean }) => void) | undefined
  let perfCallback: ((list: { getEntries(): unknown[] }) => void) | undefined
  let perfDisconnected = false
  let moduleError: Error | undefined
  let entriesFailures: Array<{ id: string; message: string }> = []

  const snapshotNodes: Array<Record<string, unknown>> = [
    {
      type: 'slot',
      name: 'conversation.hero.workspace',
      kind: 'single',
      scope: 'root',
      occupants: [
        // Healthy override: built-in at priority 0 is legitimately shadowed (must NOT trigger warning)
        { registrant: '@miorin/dsh-workspace-switcher', priority: -1, active: true },
        { registrant: '@deepseek-ai/dsh-client-ui-workspace', priority: 0, active: false },
      ],
      children: [],
    },
    {
      type: 'slot',
      name: 'sidebar.footer.action',
      kind: 'list',
      scope: 'root',
      occupants: [
        // Pre-mount abdication: active: false with no winning occupant ahead in its id cell
        { registrant: '@miorin/dsh-premount-broken', id: 'broken-row', priority: 0, active: false },
      ],
      children: [],
    },
  ]

  const originalPerfObserver = globalThis.PerformanceObserver
  const originalFetch = globalThis.fetch

  class MockPerfObserver {
    static supportedEntryTypes = ['long-animation-frame']
    constructor(cb: (list: { getEntries(): unknown[] }) => void) {
      perfCallback = cb
    }
    observe() {}
    disconnect() { perfDisconnected = true }
  }
  ;(globalThis as unknown as { PerformanceObserver: unknown }).PerformanceObserver = MockPerfObserver
  globalThis.fetch = (async () => ({
    async json() {
      return {
        ok: true,
        value: { workspaceDir: '', workspaceDirValid: false, bundles: [] },
      }
    },
  })) as unknown as typeof fetch

  const form = {
    snapshot: { status: 'ready', writable: true, revision: 1, value: { localWorkspaceDir: '' } },
    getSnapshot() { return this.snapshot },
    subscribe() { return () => {} },
  }

  const locale = {
    bind: () => (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
    subscribe: () => () => {},
    getSnapshot: () => 'en',
    register: () => () => {},
    resolveText: (text: string) => text,
  }

  const views: Array<ReturnType<typeof create>> = []
  try {
    let installedEffects = 0
    plugin.apply({
      effect(install: () => () => void) {
        if (installedEffects === 0) {
          // Verify diagnostics store stays inert before ctx.effect starts it
          assert.equal(entryErrorListener, undefined)
        }
        installedEffects += 1
        effects.push(install())
      },
      on(event: string, listener: () => void) {
        let set = eventListeners.get(event)
        if (!set) {
          set = new Set()
          eventListeners.set(event, set)
        }
        set.add(listener)
        return () => { set!.delete(listener) }
      },
      get(name: string) {
        if (name === 'pluginNavigation') return { openBundle: (pkg: string) => openedBundles.push(pkg) }
        if (name === 'modules') {
          return {
            manifest: {
              plugins: [
                { id: '@miorin/dsh-load-broken' },
                { id: '@miorin/dsh-acp-agents' },
                { id: '@miorin/dsh-watched-sessions' },
                { id: '@miorin/dsh-premount-broken' },
                { id: '@miorin/dsh-crash-demo' },
                { id: '@miorin/dsh-hung' },
              ],
            },
            entries: {
              state: {
                getSnapshot: () => ({ syncing: false, failures: entriesFailures }),
                subscribe: (listener: () => void) => {
                  entriesStateListeners.add(listener)
                  return () => { entriesStateListeners.delete(listener) }
                },
              },
            },
            importError: (id: string) => (id === '@miorin/dsh-load-broken' ? moduleError : undefined),
          }
        }
        return undefined
      },
      remote: {
        pluginManager: {
          listBundles: async () => ({
            ok: true,
            value: [
              { name: '@miorin/dsh-premount-broken', rows: [] },
              { name: '@miorin/dsh-crash-demo', rows: [] },
              { name: '@miorin/dsh-acp-agents', rows: [] },
              { name: '@miorin/dsh-load-broken', rows: [] },
              { name: '@miorin/dsh-hung', rows: [] },
              {
                name: '@miorin/dsh-atlas-list',
                rows: [{ rowId: 'watched', moduleName: '@miorin/dsh-watched-sessions' }],
              },
            ],
          }),
        },
        $on: (event: string, listener: () => void) => {
          let set = eventListeners.get(event)
          if (!set) {
            set = new Set()
            eventListeners.set(event, set)
          }
          set.add(listener)
          return () => { set!.delete(listener) }
        },
      },
      configForms: { get: () => form },
      locale,
      slots: {
        inject: (_slot: string, register: () => () => void) => register(),
        registerFactory: () => () => {},
        register(options: Record<string, unknown>, render: (p: Record<string, unknown>) => unknown) {
          slots.set(`${options.name}:${options.key ?? options.id}`, render)
          return () => slots.delete(`${options.name}:${options.key ?? options.id}`)
        },
        snapshot: () => snapshotNodes,
        onEntryError(fn: typeof entryErrorListener) {
          entryErrorListener = fn
          return () => { entryErrorListener = undefined }
        },
      },
    })

    const t = (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key
    const Overlay = slots.get('shell.overlay:@miorin/dsh-atlas-dev:diagnostics')!
    const DetailBadge = slots.get('plugins.detail.badge:@miorin/dsh-atlas-dev')!
    const DetailSection = slots.get('plugins.detail.section:@miorin/dsh-atlas-dev')!
    const DevPanel = slots.get('plugins.bundle.config:@miorin/dsh-atlas-dev')!

    const overlayView = mountSync(createElement(Overlay as never, { t }))
    const badgeView = mountSync(createElement(DetailBadge as never, {
      subject: { kind: 'bundle', pkg: { name: '@miorin/dsh-premount-broken', installed: true, official: false } },
      t,
    }))
    const shadowedBadgeView = mountSync(createElement(DetailBadge as never, {
      subject: { kind: 'bundle', pkg: { name: '@deepseek-ai/dsh-client-ui-workspace', installed: true, official: true } },
      t,
    }))
    const sectionView = mountSync(createElement(DetailSection as never, {
      subject: { kind: 'bundle', pkg: { name: '@miorin/dsh-crash-demo', installed: true, official: false } },
      t,
      useRemoteAccess: () => true,
    }))
    const aggregateBadgeView = mountSync(createElement(DetailBadge as never, {
      subject: { kind: 'bundle', pkg: { name: '@miorin/dsh-atlas-list', installed: true, official: false } },
      t,
    }))
    let panelView: ReturnType<typeof create>
    await act(async () => {
      panelView = create(createElement(DevPanel as never, { view: 'page', useRemoteAccess: () => true }))
    })
    views.push(overlayView, badgeView, shadowedBadgeView, sectionView, aggregateBadgeView, panelView!)

    // Pre-mount abdication detected; shadowed built-in NOT flagged
    assert.ok(overlayView.root.findByProps({ 'data-atlas-dev-diag-pill': '' }))
    assert.match(textContent(overlayView.root), /diagnosticsOverlayLabel:\{"count":1\}/)
    assert.ok(badgeView.root.findByProps({ 'data-atlas-dev-diag-badge': '' }))
    assert.equal(shadowedBadgeView.toJSON(), null)

    // Clicking overlay pill opens @miorin/dsh-atlas-dev; dismissing hides pill until next fault
    act(() => overlayView.root.findByProps({ 'data-atlas-dev-diag-pill-open': '' }).props.onClick())
    assert.deepEqual(openedBundles, ['@miorin/dsh-atlas-dev'])
    act(() => overlayView.root.findByProps({ 'data-atlas-dev-diag-pill-dismiss': '' }).props.onClick())
    assert.equal(overlayView.toJSON(), null)

    // Live onEntryError with minified registrant ("WC") joins 1-to-1 with snapshot by SlotCore occupant key
    const crashError = new Error('cannot get property "remote.agentPresets" without inject')
    crashError.stack = 'Error: cannot get property "remote.agentPresets" without inject\n    at DemoButton (client.js:42:9)'
    snapshotNodes.push({
      type: 'slot',
      name: 'conversation.hero.options',
      kind: 'list',
      scope: 'session',
      occupants: [{ registrant: 'WC', id: '@miorin/dsh-crash-demo:action', priority: 0, active: false }],
      children: [],
    })
    act(() => {
      entryErrorListener?.(
        'conversation.hero.options',
        { registrant: 'WC', options: { id: '@miorin/dsh-crash-demo:action', priority: 0 } },
        crashError,
        { abdicated: true },
      )
    })
    assert.ok(overlayView.root.findByProps({ 'data-atlas-dev-diag-pill': '' }))
    assert.match(textContent(overlayView.root), /diagnosticsOverlayLabel:\{"count":2\}/)
    const sectionText = textContent(sectionView.root)
    assert.match(sectionText, /conversation\.hero\.options/)
    assert.match(sectionText, /remote\.agentPresets/)
    assert.match(sectionText, /at DemoButton \(client\.js:42:9\)/)

    // Custom options.id ("acp-activity") + locale ("dsh-acp-agents") with minified registrant ("WC")
    // resolves cleanly to @miorin/dsh-acp-agents via PluginCatalog without duplicate snapshot row!
    snapshotNodes.push({
      type: 'slot',
      name: 'sidebar.footer.action',
      kind: 'list',
      scope: 'root',
      occupants: [{ registrant: 'WC', id: 'acp-activity', priority: 0, active: false }],
      children: [],
    })
    act(() => {
      entryErrorListener?.(
        'sidebar.footer.action',
        { registrant: 'WC', locale: 'dsh-acp-agents', options: { id: 'acp-activity', priority: 0 } },
        new Error('acp crash'),
        { abdicated: true },
      )
    })
    const acpRows = panelView!.root.findAllByProps({ 'data-atlas-dev-fault-pkg': '@miorin/dsh-acp-agents' })
    assert.equal(acpRows.length, 1, 'should join snapshot and onEntryError 1-to-1 via occupant key')
    assert.equal(acpRows[0].findAll(n => n.type === 'button' && n.props['data-atlas-dev-fault-open'] === '@miorin/dsh-acp-agents').length, 1)

    // Aggregate member fault (@miorin/dsh-watched-sessions inside @miorin/dsh-atlas-list) lights up
    // the parent aggregate badge AND wires the jump button to the owning aggregate (@miorin/dsh-atlas-list)
    snapshotNodes.push({
      type: 'slot',
      name: 'shell.overlay',
      kind: 'list',
      scope: 'root',
      occupants: [{ registrant: 'WC', id: 'dsh-watched-sessions', priority: 0, active: false }],
      children: [],
    })
    act(() => {
      entryErrorListener?.(
        'shell.overlay',
        { registrant: 'WC', locale: 'dsh-watched-sessions', options: { id: 'dsh-watched-sessions', priority: 0 } },
        new Error('watched crash'),
        { abdicated: true },
      )
    })
    assert.ok(aggregateBadgeView.root.findByProps({ 'data-atlas-dev-diag-badge': '' }))
    const watchedRow = panelView!.root.findByProps({ 'data-atlas-dev-fault-pkg': '@miorin/dsh-watched-sessions' })
    const jumpToAggregate = watchedRow.find(n => n.type === 'button' && n.props['data-atlas-dev-fault-open'] === '@miorin/dsh-atlas-list')
    act(() => jumpToAggregate.props.onClick())
    assert.equal(openedBundles.at(-1), '@miorin/dsh-atlas-list')

    const Tab = slots.get('plugins.tab:dsh-atlas-dev')!
    const diagnosticTargets: string[] = []
    await act(async () => {
      views.push(create(createElement(Tab as never, {
        useRemoteAccess: () => true,
        openPackage: (name: string) => diagnosticTargets.push(name),
      })))
    })
    views.at(-1)!.root.findByProps({ 'data-atlas-dev-fault-open': '@miorin/dsh-atlas-list' }).props.onClick()
    assert.deepEqual(diagnosticTargets, ['@miorin/dsh-atlas-list'])

    // Unmatched clue ("orphan-widget") displays its raw clue WITHOUT rendering a broken Open Details button
    act(() => {
      entryErrorListener?.(
        'factory:custom-card',
        { registrant: 'WC', options: { id: 'orphan-widget' } },
        new Error('orphan factory crash'),
        { abdicated: false },
      )
    })
    const orphanRows = panelView!.root.findAllByProps({ 'data-atlas-dev-fault-slot': 'factory:custom-card' })
    assert.equal(orphanRows.length, 1)
    assert.match(textContent(orphanRows[0]), /orphan-widget/)
    assert.equal(orphanRows[0].findAll(n => n.props['data-atlas-dev-fault-open'] !== undefined).length, 0)

    // Module import error AND ClientEntries activation failure (`waiting for activation`)
    moduleError = new Error('module factory threw')
    entriesFailures = [{ id: '@miorin/dsh-hung', message: 'client-modules: @miorin/dsh-hung is waiting for activation' }]
    act(() => {
      for (const listener of eventListeners.get('plugin-manager/changed') ?? []) listener()
    })
    assert.equal(panelView!.root.findAllByProps({ 'data-atlas-dev-fault-pkg': '@miorin/dsh-load-broken' }).length, 1)
    assert.equal(panelView!.root.findAllByProps({ 'data-atlas-dev-fault-pkg': '@miorin/dsh-hung' }).length, 1)

    // Recovery on HMR (`entries.state` subscriber) clears the recovered module failure automatically
    entriesFailures = []
    await act(async () => {
      for (const listener of entriesStateListeners) listener()
      await Promise.resolve()
    })
    assert.equal(panelView!.root.findAllByProps({ 'data-atlas-dev-fault-pkg': '@miorin/dsh-hung' }).length, 0)

    // Scoped Clear on @miorin/dsh-crash-demo DetailSection hides ONLY @miorin/dsh-crash-demo
    act(() => {
      sectionView.root.findByProps({ 'data-atlas-dev-diagnostics-clear': '' }).props.onClick()
    })
    assert.equal(sectionView.root.findAllByProps({ 'data-atlas-dev-diagnostics': '' }).length, 0)
    assert.equal(panelView!.root.findAllByProps({ 'data-atlas-dev-fault-pkg': '@miorin/dsh-crash-demo' }).length, 0)
    assert.equal(panelView!.root.findAllByProps({ 'data-atlas-dev-fault-pkg': '@miorin/dsh-premount-broken' }).length, 1)

    // Dismiss overlay, then emit <3 long-animation-frame entries (ignored) and 3rd entry (panel warning only, NO pill)
    act(() => overlayView.root.findByProps({ 'data-atlas-dev-diag-pill-dismiss': '' }).props.onClick())
    assert.equal(overlayView.toJSON(), null)
    const loafEntry = {
      duration: 180,
      blockingDuration: 130,
      startTime: 1000,
      scripts: [{ sourceURL: 'http://127.0.0.1:47311/plugins/@miorin/dsh-slow-demo/client.js' }],
    }
    act(() => { perfCallback?.({ getEntries: () => [loafEntry, loafEntry] }) })
    assert.equal(panelView!.root.findAllByProps({ 'data-atlas-dev-fault-kind': 'long-frame' }).length, 0)
    act(() => { perfCallback?.({ getEntries: () => [loafEntry] }) })
    assert.equal(panelView!.root.findAllByProps({ 'data-atlas-dev-fault-kind': 'long-frame' }).length, 1)
    assert.equal(overlayView.toJSON(), null)

    // Global Clear acknowledges all current faults WITHOUT re-popping the dismissed overlay pill
    act(() => {
      panelView!.root.findByProps({ 'data-atlas-dev-diagnostics-clear': '' }).props.onClick()
    })
    assert.equal(panelView!.root.findAllByProps({ 'data-atlas-dev-diagnostics': '' }).length, 0)
    assert.equal(overlayView.toJSON(), null, 'clicking Clear must never re-pop a dismissed overlay pill')

    // A subsequent new crash resurfaces with full stack trace and re-lights the overlay pill
    const secondCrash = new Error('fresh reload crash')
    secondCrash.stack = 'Error: fresh reload crash\n    at ReloadedButton (client.js:99:3)'
    act(() => {
      entryErrorListener?.(
        'conversation.hero.options',
        { registrant: 'WC', options: { id: '@miorin/dsh-crash-demo:action', priority: 0 } },
        secondCrash,
        { abdicated: true },
      )
    })
    assert.ok(overlayView.root.findByProps({ 'data-atlas-dev-diag-pill': '' }))
    assert.match(textContent(sectionView.root), /fresh reload crash/)
    assert.match(textContent(sectionView.root), /at ReloadedButton \(client\.js:99:3\)/)
  } finally {
    globalThis.PerformanceObserver = originalPerfObserver
    globalThis.fetch = originalFetch
    for (const view of views) act(() => view.unmount())
    for (const dispose of effects.reverse()) dispose()
  }
  assert.equal(perfDisconnected, true)
  assert.equal(entryErrorListener, undefined)
  assert.equal(entriesStateListeners.size, 0)
})

test('surfaces stale local overlays with per-row, detail, and batch rebuild actions', async () => {
  const effects: Array<() => void> = []
  const fetchRequests: Array<{ action: string; packageName?: string; mode?: string }> = []
  const originalFetch = globalThis.fetch
  const staleSet = new Set(['@miorin/dsh-atlas-continuity', '@miorin/dsh-atlas-runtime'])

  const statusFor = (pkgName: string) => {
    const stale = staleSet.has(pkgName)
    return {
      packageName: pkgName,
      installed: true,
      enabled: true,
      official: false,
      isAggregate: true,
      manageable: true,
      mode: 'local',
      currentSource: `link:/home/dsh-atlas-local-dev/overlays/desktop/${pkgName}/overlay-1`,
      currentVersion: '0.1.2',
      canSwitchToLocal: stale,
      canSwitchToNpm: true,
      localCheckoutAvailable: true,
      members: [
        {
          name: '@miorin/member-a',
          checkoutDir: '/repos/member-a',
          available: true,
          bundledAvailable: false,
          mode: 'local',
          canSwitchToLocal: false,
          canSwitchToNpm: false,
        },
      ],
      membersReady: true,
      activeOverlayDir: `/home/dsh-atlas-local-dev/overlays/desktop/${pkgName}/overlay-1`,
      ...(stale ? { overlayStale: true } : {}),
    }
  }

  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as { action: string; packageName?: string; mode?: string }
    fetchRequests.push(body)
    if (body.action === 'overview') {
      return {
        async json() {
          return {
            ok: true,
            value: {
              workspaceDir: '/repos',
              workspaceDirValid: true,
              bundles: [
                statusFor('@miorin/dsh-atlas-continuity'),
                statusFor('@miorin/dsh-atlas-runtime'),
              ],
            },
          }
        },
      } as Response
    }
    if (body.action === 'inspect' && body.packageName) {
      return { async json() { return { ok: true, value: statusFor(body.packageName!) } } } as Response
    }
    if (body.action === 'switch' && body.packageName && body.mode === 'local') {
      staleSet.delete(body.packageName)
      return { async json() { return { ok: true, value: statusFor(body.packageName!) } } } as Response
    }
    throw new Error(`Unexpected request: ${JSON.stringify(body)}`)
  }) as typeof fetch

  const slots = new Map<string, (props: Record<string, unknown>) => unknown>()
  const locales = new Map<string, Record<string, Record<string, string>>>()
  const form = {
    snapshot: { status: 'ready', writable: true, revision: 1, value: { localWorkspaceDir: '/repos' } },
    getSnapshot() { return this.snapshot },
    subscribe() { return () => {} },
  }
  const t = (key: string, params?: Record<string, unknown>) => {
    const template = locales.get('dsh-atlas-dev')?.zh[key] ?? key
    return params ? template.replace(/\{(\w+)\}/g, (_, k: string) => String(params[k] ?? '')) : template
  }

  const views: Array<ReturnType<typeof create>> = []
  try {
    plugin.apply({
      effect(install: () => () => void) { effects.push(install()) },
      on: () => () => {},
      get: () => undefined,
      remote: {
        pluginManager: {
          listBundles: async (...args: unknown[]) => {
            if (args.length !== 1) {
              throw new Error(`client api: pluginManager/listBundles expected 1 argument(s), got ${args.length}`)
            }
            assert.deepEqual(args[0], {})
            return {
              ok: true,
              value: [
                { name: '@miorin/dsh-atlas-continuity', installed: true, enabled: true, official: false, rows: [] },
                { name: '@miorin/dsh-atlas-runtime', installed: true, enabled: true, official: false, rows: [] },
              ],
            }
          },
        },
        $on: () => () => {},
      },
      configForms: { get: () => form },
      locale: {
        bind: () => t,
        subscribe: () => () => {},
        getSnapshot: () => 'zh',
        resolveText: (value: unknown) => (typeof value === 'string' ? value : ''),
        register(namespace: string, labels: Record<string, Record<string, string>>) {
          locales.set(namespace, labels)
          return () => locales.delete(namespace)
        },
      },
      slots: {
        inject: (_slot: string, register: () => () => void) => register(),
        registerFactory: () => () => {},
        register(options: Record<string, unknown>, render: (p: Record<string, unknown>) => unknown) {
          slots.set(`${options.name}:${options.key ?? options.id}`, render)
          return () => slots.delete(`${options.name}:${options.key ?? options.id}`)
        },
      },
    })

    const DevPanel = slots.get('plugins.bundle.config:@miorin/dsh-atlas-dev')!
    const DetailAction = slots.get('plugins.detail.actions:@miorin/dsh-atlas-dev')!
    const DetailSection = slots.get('plugins.detail.section:@miorin/dsh-atlas-dev')!

    let panelView!: ReturnType<typeof create>
    let detailActionView!: ReturnType<typeof create>
    let detailSectionView!: ReturnType<typeof create>
    const subject = { kind: 'bundle', pkg: { name: '@miorin/dsh-atlas-continuity', installed: true, official: false } }

    await act(async () => {
      panelView = create(createElement(DevPanel as never, { view: 'page', useRemoteAccess: () => true }))
      detailActionView = create(createElement(DetailAction as never, { subject, t, useRemoteAccess: () => true }))
      detailSectionView = create(createElement(DetailSection as never, { subject, t, useRemoteAccess: () => true }))
      await Promise.resolve()
      await Promise.resolve()
    })
    views.push(panelView, detailActionView, detailSectionView)

    // Rebuilding from a filtered view would change the source of invisible members.
    const search = panelView.root.findByProps({ 'data-atlas-dev-search': '' }).findByType('input')
    await act(async () => { search.props.onChange({ currentTarget: { value: 'continuity' } }) })
    assert.equal(panelView.root.findAllByProps({ 'data-atlas-dev-rebuild-all': '' }).length, 0)
    await act(async () => { search.props.onChange({ currentTarget: { value: '' } }) })
    // Panel shows batch rebuild button ("重建陈旧快照（2）"), stale hint, and per-row rebuild button.
    const rebuildAllBtn = panelView.root.findByProps({ 'data-atlas-dev-rebuild-all': '' })
    assert.equal(textContent(rebuildAllBtn), '重建陈旧快照（2）')
    const rowPromoteBtn = panelView.root.findByProps({ 'data-atlas-dev-promote': '@miorin/dsh-atlas-continuity' })
    assert.equal(textContent(rowPromoteBtn), '重建本地快照')
    assert.equal(panelView.root.findAllByProps({ 'data-stale': '' }).length, 2)

    // Detail action and section show rebuild button and stale hint.
    const detailRebuildBtn = detailActionView.root.findByProps({ 'data-atlas-dev-detail-rebuild': '@miorin/dsh-atlas-continuity' })
    assert.equal(textContent(detailRebuildBtn), '重建本地快照')
    assert.equal(detailSectionView.root.findAllByProps({ 'data-stale': '' }).length, 1)
    assert.equal(textContent(detailSectionView.root.findByProps({ 'data-atlas-dev-promote': '@miorin/dsh-atlas-continuity' })), '重建本地快照')

    // Clicking batch rebuild sequentially switches both stale bundles to local and clears stale controls.
    await act(async () => {
      rebuildAllBtn.props.onClick()
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })

    const switchCalls = fetchRequests.filter(req => req.action === 'switch')
    assert.deepEqual(switchCalls, [
      { action: 'switch', packageName: '@miorin/dsh-atlas-continuity', mode: 'local' },
      { action: 'switch', packageName: '@miorin/dsh-atlas-runtime', mode: 'local' },
    ])
    assert.equal(panelView.root.findAllByProps({ 'data-atlas-dev-rebuild-all': '' }).length, 0)
    assert.equal(panelView.root.findAllByProps({ 'data-stale': '' }).length, 0)
    assert.equal(detailActionView.root.findAllByProps({ 'data-atlas-dev-detail-rebuild': '@miorin/dsh-atlas-continuity' }).length, 0)
  } finally {
    globalThis.fetch = originalFetch
    for (const view of views) act(() => view.unmount())
    for (const dispose of effects.reverse()) dispose()
  }
})

test('client pluginManager.listBundles falls back on legacy 0-arg gateway and tolerates non-arity failure', async () => {
  const originalFetch = globalThis.fetch
  const effects: Array<() => void> = []
  globalThis.fetch = (async () => ({
    ok: true,
    async json() {
      return { ok: true, value: { workspaceDir: '/work', workspaceDirValid: true, bundles: [] } }
    },
  })) as unknown as typeof fetch

  const legacyCalls: unknown[][] = []
  const legacySlots = new Map<string, (props: Record<string, unknown>) => unknown>()
  const formSnap = { status: 'ready', writable: true, value: { localWorkspaceDir: '/work' } }
  const makeForm = () => ({
    getSnapshot: () => formSnap,
    subscribe: () => () => {},
    mutate: async () => true,
  })
  plugin.apply({
    effect(install: () => () => void) { effects.push(install()) },
    on: () => () => {},
    get: () => undefined,
    remote: {
      pluginManager: {
        async listBundles(...args: unknown[]) {
          legacyCalls.push(args)
          if (args.length !== 0) {
            throw new Error(`client api: pluginManager/listBundles expected 0 argument(s), got ${args.length}`)
          }
          return { ok: true, value: [{ name: '@miorin/dsh-atlas-list', meta: { title: 'List Atlas' }, rows: [] }] }
        },
      },
      $on: () => () => {},
    },
    configForms: { get: makeForm },
    locale: {
      bind: () => (key: string) => key,
      subscribe: () => () => {},
      getSnapshot: () => 'en',
      resolveText: (value: unknown) => (typeof value === 'string' ? value : ''),
      register: () => () => {},
    },
    slots: {
      inject: (_: string, register: () => () => void) => register(),
      registerFactory: () => () => {},
      register(options: Record<string, unknown>, render: (p: Record<string, unknown>) => unknown) {
        legacySlots.set(`${options.name}:${options.key ?? options.id}`, render)
        return () => {}
      },
    },
  })

  let failCalls = 0
  const failSlots = new Map<string, (props: Record<string, unknown>) => unknown>()
  plugin.apply({
    effect(install: () => () => void) { effects.push(install()) },
    on: () => () => {},
    get: () => undefined,
    remote: {
      pluginManager: {
        async listBundles() {
          failCalls += 1
          throw new Error('gateway/internal')
        },
      },
      $on: () => () => {},
    },
    configForms: { get: makeForm },
    locale: {
      bind: () => (key: string) => key,
      subscribe: () => () => {},
      getSnapshot: () => 'en',
      resolveText: (value: unknown) => (typeof value === 'string' ? value : ''),
      register: () => () => {},
    },
    slots: {
      inject: (_: string, register: () => () => void) => register(),
      registerFactory: () => () => {},
      register(options: Record<string, unknown>, render: (p: Record<string, unknown>) => unknown) {
        failSlots.set(`${options.name}:${options.key ?? options.id}`, render)
        return () => {}
      },
    },
  })

  let legacyView: ReturnType<typeof create> | undefined
  let failView: ReturnType<typeof create> | undefined
  try {
    const LegacyPanel = legacySlots.get('plugins.bundle.config:@miorin/dsh-atlas-dev')!
    const FailPanel = failSlots.get('plugins.bundle.config:@miorin/dsh-atlas-dev')!
    await act(async () => {
      legacyView = create(createElement(LegacyPanel as never, { view: 'page', useRemoteAccess: () => true }))
      failView = create(createElement(FailPanel as never, { view: 'page', useRemoteAccess: () => true }))
      await Promise.resolve()
      await Promise.resolve()
    })
    assert.equal(legacyCalls.some(args => args.length === 1), true)
    assert.equal(legacyCalls.some(args => args.length === 0), true)
    assert.equal(failCalls >= 1, true)
    assert.ok(failView!.toJSON())
  } finally {
    globalThis.fetch = originalFetch
    if (legacyView !== undefined) act(() => legacyView.unmount())
    if (failView !== undefined) act(() => failView.unmount())
    for (const dispose of effects.reverse()) dispose()
  }
})

interface MountedCollections {
  readonly view: ReturnType<typeof create>
  readonly requests: Array<Record<string, unknown>>
  close(): void
}

/** Mounts the config panel with the collections route answered by `answer`; `undefined` rejects a request. */
async function mountCollectionsPanel(
  bundleMeta: readonly Record<string, unknown>[],
  answer: (body: Record<string, unknown>) => unknown,
  { pluginManager, overviewBundles = [], uninstall, translate = key => key, ...options }: Parameters<typeof create>[1] & {
    pluginManager?: Record<string, unknown>
    overviewBundles?: readonly Record<string, unknown>[]
    /** Answers an uninstall request with the whole response payload, or throws to lose it. */
    uninstall?: (packageName: unknown) => Promise<Record<string, unknown>>
    translate?: (key: string, params?: Record<string, unknown>) => string
  } = {},
): Promise<MountedCollections> {
  const effects: Array<() => void> = []
  const requests: Array<Record<string, unknown>> = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    const path = String(url)
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>
    requests.push({ path, ...body })
    if (path === LOCAL_DEV_ROUTE && body.action === 'uninstall' && uninstall !== undefined) {
      const payload = await uninstall(body.packageName)
      return { status: payload.ok ? 200 : 409, async json() { return payload } } as unknown as Response
    }
    const value = path === LOCAL_DEV_ROUTE
      ? { workspaceDir: '', workspaceDirValid: true, bundles: overviewBundles }
      : path === COLLECTIONS_ROUTE ? await answer(body) : undefined
    if (value === undefined) throw new Error(`Unexpected request ${path} ${JSON.stringify(body)}`)
    return { status: 200, async json() { return { ok: true, value } } } as unknown as Response
  }) as unknown as typeof fetch

  const slots = new Map<string, (props: Record<string, unknown>) => unknown>()
  const formSnapshot = { status: 'ready', writable: true, revision: 1, value: { localWorkspaceDir: '' } }
  let view: ReturnType<typeof create> | undefined
  const close = () => {
    globalThis.fetch = originalFetch
    if (view !== undefined) act(() => view!.unmount())
    for (const dispose of effects.reverse()) dispose()
  }
  try {
    plugin.apply({
      effect(install: () => () => void) { effects.push(install()) },
      on: () => () => {},
      get: () => undefined,
      remote: {
        pluginManager: { listBundles: async () => ({ ok: true, value: bundleMeta }), ...pluginManager },
        $on: () => () => {},
      },
      configForms: { get: () => ({ getSnapshot: () => formSnapshot, subscribe: () => () => {} }) },
      locale: {
        bind: () => translate,
        resolveText: (text: unknown) => (typeof text === 'string' ? text : ''),
        register: () => () => {},
        subscribe: () => () => {},
        getSnapshot: () => 'en',
      },
      slots: {
        inject: (_slot: string, register: () => () => void) => register(),
        registerFactory: () => () => {},
        register(options: { name: string }, render: (props: Record<string, unknown>) => unknown) {
          slots.set(options.name, render)
          return () => {}
        },
      },
    })
    const Panel = slots.get('plugins.bundle.config')!
    await act(async () => {
      view = create(createElement(Panel as never, { view: 'page', useRemoteAccess: () => true }), options)
      await new Promise(resolve => setTimeout(resolve, 10))
    })
  } catch (error) {
    close()
    throw error
  }
  return { view: view!, requests, close }
}

function settle(ms = 20): Promise<void> {
  return act(async () => { await new Promise(resolve => setTimeout(resolve, ms)) })
}

function editorSearch(root: ReactTestInstance) {
  return root.find(node => node.props['data-atlas-dev-collection-editor'] !== undefined)
    .find(node => node.type === 'input' && node.props.type === 'search')
}

test('Dev searches installed bundles and members locally, keeping folds and collection searches independent', async () => {
  const beacon = { rowId: 'signal', entryId: 'entry:1', moduleName: '@scope/alarm', meta: { title: 'Beacon' } }
  const mute = { rowId: 'mute', entryId: 'entry:2', moduleName: '@scope/mute', meta: { title: 'Mute' } }
  const kit = { name: '@scope/tools', installed: true, enabled: true, rows: [beacon, mute] }
  const solo = { name: '@scope/notes', installed: true, enabled: false, rows: [], meta: { title: 'Notebook' } }
  const bundles = [kit, solo]
  const catalog = bundles.map(({ name, enabled, rows }) => ({ packageName: name, enabled, rows }))
  const saved = {
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', name: 'Saved', revision: 1, createdAt: 1,
    state: 'off', onCount: 0, offCount: 1, unavailableCount: 0, blockedCount: 0,
    members: [{ target: { kind: 'bundle', packageName: solo.name }, status: 'off' }],
  }
  let reads = 0
  const snapshot = () => ({ available: true, catalog, collections: [saved] })
  const { view, requests, close } = await mountCollectionsPanel(bundles, snapshot, {
    overviewBundles: catalog.map(({ packageName, enabled, rows }) => ({
      packageName, enabled, installed: true, manageable: true, mode: 'local', isAggregate: rows.length > 0,
      members: rows.map(({ moduleName: name }) => ({ name, available: true, mode: 'npm', canSwitchToLocal: true })),
    })),
    pluginManager: {
      async listBundles() {
        reads++
        return { ok: true, value: bundles }
      },
      async listPlugins() {
        reads++
        return { ok: true, value: [{ entryId: beacon.entryId, enabled: true }, { entryId: mute.entryId, enabled: false }] }
      },
    },
  })
  try {
    const requestCounts = () => ({ inventory: reads, http: requests.length })
    const initial = requestCounts()
    const panel = view.root.findByProps({ 'data-atlas-dev-panel': '' })
    const toolbar = panel.findByProps({ 'data-atlas-dev-search': '', role: 'search' })
    const order = panel.findAll(node => typeof node.type === 'string')
    const list = panel.findByProps({ 'data-atlas-dev-bundles': '' })
    const collections = panel.findByProps({ 'data-atlas-dev-collections': '' })
    assert.ok(order.indexOf(panel.findByProps({ className: 'dsh-atlas-dev-workspace' })) < order.indexOf(toolbar))
    assert.ok(order.indexOf(toolbar) < order.indexOf(list))
    assert.ok(order.indexOf(list) < order.indexOf(collections))

    const input = () => toolbar.findByType('input')
    const search = (value: string) => act(async () => input().props.onChange({ currentTarget: { value } }))
    const status = () => textContent(toolbar.findByProps({ role: 'status' }))
    const click = (button: ReactTestInstance) => act(async () => button.props.onClick())
    const filter = (value: string) => toolbar.find(node => node.type === 'button' && node.props['data-search-filter'] === value)
    const shown = (key: string) => panel.findAll(node => node.type === 'li' && node.props[key] !== undefined)
      .map(node => node.props[key])
    const members = () => shown('data-local-dev-member')
    const expand = () => click(panel.findByProps({ 'data-atlas-dev-expand': kit.name }))
    assert.equal(input().props.type, 'search')
    assert.equal(filter('all').props['aria-pressed'], true)
    assert.deepEqual(members(), [])
    await search('Beacon')
    assert.deepEqual(shown('data-atlas-dev-bundle'), [kit.name])
    assert.deepEqual(members(), [beacon.moduleName])
    const hit = panel.findByProps({ 'data-local-dev-member': beacon.moduleName })
    assert.equal(textContent(hit.findByProps({ className: 'dsh-search-mark' })), 'Beacon')
    const toggle = hit.findByProps({ role: 'switch' })
    assert.equal(toggle.props['aria-checked'], true)
    assert.equal(toggle.props.disabled, false)
    assert.equal(hit.findByProps({ 'data-segment-value': 'local' }).props.disabled, false)
    await expand()
    assert.deepEqual(members(), [])
    await click(panel.findByProps({ 'data-atlas-dev-expand-all': '' }))
    assert.deepEqual(members(), [beacon.moduleName])
    await search('')
    assert.deepEqual(members(), [])

    await expand()
    await search('alarm')
    const reason = panel.findByProps({ className: 'dsh-search-reason' })
    assert.equal(textContent(reason.findByType('mark')), 'alarm')
    await expand()
    await search('')
    assert.deepEqual(members(), [beacon.moduleName, mute.moduleName])
    await search('Notebook')
    assert.deepEqual(shown('data-atlas-dev-bundle'), [solo.name])
    await click(filter('enabled'))
    assert.equal(filter('enabled').props['aria-pressed'], true)
    assert.equal(status(), 'noFilteredResults')
    assert.deepEqual(shown('data-atlas-dev-bundle'), [])
    await click(filter('disabled'))
    assert.deepEqual(shown('data-atlas-dev-bundle'), [solo.name])
    await act(async () => input().props.onKeyDown({ key: 'Escape', nativeEvent: { isComposing: true } }))
    assert.equal(input().props.value, 'Notebook')
    await act(async () => input().props.onKeyDown({ key: 'Escape', nativeEvent: {}, preventDefault() {}, stopPropagation() {} }))
    assert.equal(input().props.value, '')
    assert.equal(filter('disabled').props['aria-pressed'], true)
    assert.deepEqual(members(), [mute.moduleName])

    await search('no-such-plugin')
    await click(filter('all'))
    assert.equal(status(), 'noResults')
    assert.deepEqual(shown('data-atlas-dev-bundle'), [])
    await click(filter('disabled'))
    await click(collections.findByProps({ 'data-atlas-dev-collection-edit': saved.id }))
    assert.equal(editorSearch(panel).props.value, '')
    await act(async () => editorSearch(panel).props.onChange({ currentTarget: { value: 'Beacon' } }))
    assert.ok(collections.findByProps({ 'data-atlas-dev-collection-row': `${kit.name}#${beacon.rowId}` }))
    assert.equal(input().props.value, 'no-such-plugin')
    assert.equal(filter('disabled').props['aria-pressed'], true)
    assert.deepEqual(requestCounts(), initial)
  } finally {
    close()
  }
})

test('collection mosaics keep four cells and use native plugin artwork for empty, missing or failed images', async () => {
  const icons = ['a', 'b', 'c', 'd', 'e', 'a', undefined]
  const bundles = icons.map((icon, i) => ({ name: `plugin-${i}`, meta: { icon }, rows: [] }))
  const groups = [[], [0], [0, 1], [0, 1, 2], [0, 1, 2, 3], [0, 1, 2, 3, 4], [0, 5, 6, 2]]
  const collections = groups.map((group, i) => ({
    id: `group-${i}`, name: `Group ${i}`, revision: 1, createdAt: 1,
    state: group.length ? 'on' : 'empty', onCount: group.length, offCount: 0, unavailableCount: 0, blockedCount: 0,
    members: group.map(index => ({ target: { kind: 'bundle', packageName: bundles[index].name }, status: 'on' })),
  }))
  const { view, close } = await mountCollectionsPanel(bundles, () => ({ available: true, collections, catalog: [] }))
  try {
    const row = (i: number) => view.root.findByProps({ 'data-atlas-dev-collection': `group-${i}` })
    const cells = (i: number) => row(i).findAllByProps({ className: 'dsh-atlas-dev-mosaic-cell' }).map(cell => {
      const image = cell.find(node => node.type === 'img' || node.type === 'svg')
      assert.equal(image.props.width ?? image.props.size, 13)
      return image.props.src ?? image.props['data-artwork']
    })
    for (let count = 0; count <= 5; count++) {
      assert.deepEqual(cells(count), Array.from({ length: 4 }, (_, i) => i < count ? icons[i] : 'default'))
    }
    assert.deepEqual(cells(6), ['a', 'default', 'c', 'default'])
    const single = row(1)
    assert.equal(textContent(single.findByProps({ className: 'dsh-atlas-dev-count' })), '1/1')
    await act(async () => { single.findByType('img').props.onError() })
    assert.deepEqual(cells(1), Array(4).fill('default'))
    await act(async () => { single.findByProps({ className: 'dsh-atlas-dev-icon dsh-atlas-dev-icon-btn' }).props.onClick() })
    assert.equal(single.findAllByProps({ 'data-atlas-dev-collection-member': 'bundle:plugin-0' }).length, 1)
  } finally {
    close()
  }
})

test('three-state collection switch follows clicks, drags and keys, stays focusable while pending, and lists unfinished results', async () => {
  const MIXED = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  const PAIR = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  const LEFT = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
  const OFF = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd'
  const EMPTY = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee'
  const members: Record<string, readonly string[]> = {
    [MIXED]: ['@scope/a', '@scope/b'],
    [PAIR]: ['@scope/e', '@scope/f'],
    [LEFT]: ['@scope/g', '@scope/h'],
    [OFF]: ['@scope/c', '@scope/d'],
    [EMPTY]: [],
  }
  const names: Record<string, string> = { [MIXED]: 'Mixed', [PAIR]: 'Pair', [LEFT]: 'Left', [OFF]: 'Off', [EMPTY]: 'Empty' }
  const packages = Object.values(members).flat()
  const enabled: Record<string, boolean> = Object.fromEntries(packages.map(packageName => [packageName, false]))
  enabled['@scope/a'] = true
  enabled['@scope/e'] = true
  enabled['@scope/g'] = true
  const failing = new Set<string>()
  const collectionView = (id: string) => {
    const statuses = members[id]!.map(packageName => ({
      target: { kind: 'bundle', packageName },
      status: enabled[packageName] ? 'on' : 'off',
    }))
    const onCount = statuses.filter(member => member.status === 'on').length
    const offCount = statuses.length - onCount
    return {
      id,
      name: names[id],
      revision: 1,
      createdAt: 1,
      state: statuses.length === 0 ? 'empty' : offCount === 0 ? 'on' : onCount === 0 ? 'off' : 'mixed',
      onCount,
      offCount,
      unavailableCount: 0,
      blockedCount: 0,
      members: statuses,
    }
  }
  // A problem that finished before this visit is not this panel's to report.
  let hostOperation: Record<string, unknown> | null = {
    id: 'operation-earlier',
    collectionId: OFF,
    collectionName: 'Off',
    command: 'on',
    state: 'done',
    failed: false,
    startedAt: 0,
    finishedAt: 1,
    results: [{ target: { kind: 'bundle', packageName: '@scope/c' }, role: 'member', outcome: 'failed', errorCode: 'earlier' }],
  }
  let tick = 0
  let hold: Promise<void> | undefined
  let runInBackground = false
  let finishRunning: (() => void) | undefined

  const { view, requests, close } = await mountCollectionsPanel(
    packages.map(packageName => ({ name: packageName, meta: { title: packageName.slice('@scope/'.length).toUpperCase() }, rows: [] })),
    async (body) => {
      if (body.action === 'snapshot') {
        return {
          available: true,
          collections: Object.keys(members).map(collectionView),
          catalog: packages.map(packageName => ({ packageName, enabled: enabled[packageName], rows: [] })),
          ...(hostOperation !== null ? { operation: hostOperation } : {}),
        }
      }
      if (body.action === 'operation') {
        finishRunning?.()
        finishRunning = undefined
        return hostOperation
      }
      if (body.action !== 'toggle') return undefined
      await hold
      tick += 1
      const id = String(body.id)
      const command = body.command as 'on' | 'off'
      const results = members[id]!.map(packageName => ({
        target: { kind: 'bundle', packageName },
        role: 'member',
        outcome: failing.has(packageName) ? 'failed' : 'applied',
        ...(failing.has(packageName) ? { errorCode: 'install-failed' } : {}),
      }))
      const base = { id: `operation-${tick}`, collectionId: id, collectionName: names[id], command, failed: false, startedAt: tick }
      const hidden = { target: { kind: 'bundle', packageName: '@deepseek-ai/dsh-base' }, role: 'member', outcome: 'skipped', reason: 'hidden' }
      const done = { ...base, state: 'done', finishedAt: tick, results: [...results, hidden] }
      const apply = () => {
        for (const packageName of members[id]!) {
          if (!failing.has(packageName)) enabled[packageName] = command === 'on'
        }
        hostOperation = done
      }
      if (!runInBackground) {
        apply()
        return done
      }
      finishRunning = apply
      hostOperation = {
        ...base,
        state: 'running',
        results: results.map(result => ({ target: result.target, role: result.role, outcome: 'pending' })),
      }
      return hostOperation
    },
  )

  try {
    const row = (id: string) => view.root.find(node => node.props['data-atlas-dev-collection'] === id)
    const switchFor = (id: string) => row(id).find(node => node.type === 'button' && node.props['data-atlas-dev-collection-switch'] !== undefined)
    const toggles = () => requests.filter(request => request.action === 'toggle').map(request => [request.id, request.command])
    const issueBlocks = () => view.root.findAll(node => node.type === 'div' && node.props['data-atlas-dev-collection-operation'] !== undefined)
    const element = {
      getBoundingClientRect: () => ({ left: 0, width: 52 }),
      setPointerCapture: () => {},
      hasPointerCapture: () => true,
      releasePointerCapture: () => {},
    }
    const drag = async (id: string, deltaX: number, timeStamp: number) => {
      await act(async () => {
        const control = switchFor(id)
        control.props.onPointerDown({ button: 0, pointerId: 1, clientX: 100, currentTarget: element })
        control.props.onPointerMove({ clientX: 100 + deltaX, currentTarget: element })
        control.props.onPointerUp({ clientX: 100 + deltaX, timeStamp, currentTarget: element })
        await new Promise(resolve => setTimeout(resolve, 20))
      })
    }
    const click = async (id: string, clientX: number, timeStamp: number, detail = 1) => {
      await act(async () => {
        switchFor(id).props.onClick({ clientX, detail, timeStamp, currentTarget: element })
        await new Promise(resolve => setTimeout(resolve, 20))
      })
    }
    const key = async (id: string, name: string) => {
      await act(async () => {
        switchFor(id).props.onKeyDown({ key: name, preventDefault: () => {} })
        await new Promise(resolve => setTimeout(resolve, 20))
      })
    }

    // One checkbox-semantics control per collection, with the partial state exposed as `mixed`.
    assert.equal(switchFor(MIXED).props.role, 'checkbox')
    assert.equal(switchFor(MIXED).props['aria-checked'], 'mixed')
    assert.equal(switchFor(MIXED).props['data-state'], 'mixed')
    assert.equal(switchFor(OFF).props['aria-checked'], false)
    assert.equal(switchFor(EMPTY).props.disabled, true)
    assert.match(textContent(row(MIXED)), /1\/2/)
    assert.equal(issueBlocks().length, 0)

    // Gestures that do not reach a new end change nothing.
    await drag(MIXED, 4, 100)
    await drag(OFF, -20, 100)
    await drag(OFF, 7, 100)
    await key(OFF, 'ArrowLeft')
    await click(EMPTY, 40, 100)
    await key(EMPTY, 'ArrowRight')
    assert.deepEqual(toggles(), [])

    // From the middle a deliberate pull and a click both follow their side.
    await drag(MIXED, -10, 500)
    await click(PAIR, 40, 500)
    await click(LEFT, 10, 500)
    assert.deepEqual(toggles(), [[MIXED, 'off'], [PAIR, 'on'], [LEFT, 'off']])
    assert.equal(switchFor(MIXED).props['aria-checked'], false)
    assert.equal(switchFor(PAIR).props['aria-checked'], true)

    // The click that trails a drag belongs to it; once the window passes, the next click counts.
    await drag(MIXED, 20, 1000)
    await click(MIXED, 10, 1100)
    await drag(PAIR, -20, 2000)
    await click(PAIR, 40, 2400)
    assert.deepEqual(toggles().slice(3), [[MIXED, 'on'], [PAIR, 'off'], [PAIR, 'on']])

    // While a request is in flight its switch keeps focus and shows the target; the rest lock.
    await act(async () => { view.root.findByProps({ 'data-atlas-dev-collection-expand': MIXED }).props.onClick() })
    const direct = () => row(MIXED).findByProps({ 'data-plugin-toggle-bundle': '@scope/a' }).findByProps({ role: 'switch' })
    assert.equal(direct().props.disabled, false)
    let release!: () => void
    hold = new Promise(resolve => { release = resolve })
    await key(PAIR, 'ArrowLeft')
    assert.equal(switchFor(PAIR).props.disabled, false)
    assert.equal(switchFor(PAIR).props['aria-disabled'], true)
    assert.equal(switchFor(PAIR).props['aria-busy'], true)
    assert.equal(switchFor(PAIR).props['data-state'], 'off')
    assert.equal(switchFor(PAIR).props['data-pending'], '')
    assert.equal(switchFor(LEFT).props.disabled, true)
    assert.equal(direct().props.disabled, true)
    assert.equal(view.root.findByProps({ 'data-atlas-dev-collection-new': '' }).props.disabled, true)
    await key(PAIR, 'ArrowRight')
    release()
    hold = undefined
    await settle()
    assert.deepEqual(toggles().slice(6), [[PAIR, 'off']])
    assert.equal(direct().props.disabled, false)
    assert.equal(switchFor(PAIR).props['aria-disabled'], undefined)
    assert.equal(switchFor(PAIR).props['data-pending'], undefined)
    assert.equal(switchFor(PAIR).props['data-state'], 'off')

    // Space and Enter arrive as a click with no pointer detail; Home and End pick an end.
    await click(PAIR, 0, 5000, 0)
    await key(LEFT, 'End')
    await key(LEFT, 'Home')
    assert.deepEqual(toggles().slice(7), [[PAIR, 'on'], [LEFT, 'on'], [LEFT, 'off']])
    assert.equal(issueBlocks().length, 0, 'expected hidden skips never trigger an alert')

    // A batch that runs in the background reports progress, then lists only what it left undone.
    failing.add('@scope/d')
    runInBackground = true
    await key(OFF, 'ArrowRight')
    assert.match(textContent(row(OFF)), /collectionRunningOn/)
    assert.ok(row(OFF).findAll(node => node.props['data-state-dot'] === 'ongoing').length > 0)
    await settle(400)
    runInBackground = false
    assert.equal(row(OFF).props['data-atlas-dev-collection-state'], 'mixed')
    const [issues] = issueBlocks()
    assert.equal(issues?.props['data-atlas-dev-collection-operation'], `operation-${tick}`)
    assert.deepEqual(
      issues!.findAll(node => node.type === 'li').map(node => node.props['data-atlas-dev-collection-result']),
      ['failed'],
    )
    assert.match(textContent(issues!), /install-failed/)

    // Retry repeats the same command; dismissing hides the report without touching plugins.
    await act(async () => {
      row(OFF).findByProps({ 'data-atlas-dev-collection-retry': '' }).props.onClick()
      await new Promise(resolve => setTimeout(resolve, 20))
    })
    assert.deepEqual(toggles().at(-1), [OFF, 'on'])
    assert.equal(issueBlocks()[0]?.props['data-atlas-dev-collection-operation'], `operation-${tick}`)
    const before = toggles().length
    await act(async () => {
      row(OFF).findByProps({ 'data-atlas-dev-collection-dismiss': '' }).props.onClick()
    })
    assert.equal(issueBlocks().length, 0)
    assert.equal(toggles().length, before)
  } finally {
    close()
  }
})

test('live switches refresh saved members and keep the editor search, selection, undo and draft independent', async () => {
  const id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  const row = { rowId: 'feature', entryId: 'runtime:31', moduleName: '@scope/widget', meta: { title: 'Widget' } }
  const alpha = { name: 'alpha', enabled: true, rows: [row] }
  const beta = { name: 'beta', enabled: false, rows: [] }
  const targets = [
    { kind: 'row', packageName: alpha.name, rowId: row.rowId },
    { kind: 'bundle', packageName: beta.name },
  ]
  const writes: Array<[string, boolean]> = []
  const enabling = Promise.withResolvers<void>()
  const saving = Promise.withResolvers<void>()
  let running = true
  const { view, requests, close } = await mountCollectionsPanel([alpha, beta], async body => {
    if (body.action === 'save') await saving.promise
    else if (body.action !== 'snapshot') return undefined
    const states = [alpha.enabled && running, beta.enabled]
    const onCount = states.filter(Boolean).length
    return {
      available: true,
      catalog: [alpha, beta].map(({ name, enabled, rows }) => ({ packageName: name, enabled, rows })),
      collections: [{
        id, name: 'Saved', revision: 1, createdAt: 1, onCount, offCount: 2 - onCount, unavailableCount: 0, blockedCount: 0,
        state: onCount === 0 ? 'off' : onCount === 2 ? 'on' : 'mixed',
        members: targets.map((target, index) => ({ target, status: states[index] ? 'on' : 'off' })),
      }],
    }
  }, {
    pluginManager: {
      listPlugins: async () => ({ ok: true, value: [{ entryId: row.entryId, enabled: running, fiberPhase: 'active' }] }),
      async setPluginEnabled(entry: string, enabled: boolean) {
        writes.push([entry, enabled])
        running = enabled
        return { ok: true, value: { application: 'applied' } }
      },
      async setBundleEnabled(name: string, enabled: boolean) {
        writes.push([name, enabled])
        await enabling.promise
        if (name === beta.name) beta.enabled = enabled
        else alpha.enabled = enabled
        return { ok: true, value: { application: 'restart-required', restartReason: 'no-hmr' } }
      },
    },
  })
  try {
    const get = (key: string, value: string | number = '') => view.root.findByProps({ [`data-atlas-dev-collection-${key}`]: value })
    const toggle = (item: ReactTestInstance) => item.findByProps({ role: 'switch' })
    const click = async (button: ReactTestInstance) => {
      assert.ok(!button.props.disabled)
      await act(async () => { button.props.onClick() })
    }
    const input = (type: string) => get('editor', 'edit').find(node => node.type === 'input' && node.props.type === type)
    const type = async (type: string, value: string) => {
      await act(async () => { input(type).props.onChange({ currentTarget: { value } }) })
    }
    const savedRow = () => get('member', 'row:alpha#feature')
    const savedBundle = () => get('member', 'bundle:beta')
    await click(get('expand', id))
    assert.match(textContent(savedRow()), /rowPhaseActive/)
    await click(toggle(savedRow()))
    assert.equal(get('switch', 'off').props['aria-checked'], false)
    assert.match(textContent(savedRow()), /partOff/)
    await click(toggle(savedBundle()))
    assert.equal(get('switch', 'off').props.disabled, true)
    assert.equal(get('edit', id).props.disabled, true)
    assert.equal(toggle(savedRow()).props.disabled, true)
    await act(async () => { enabling.resolve() })
    assert.equal(get('switch', 'mixed').props['aria-checked'], 'mixed')
    assert.match(textContent(savedBundle()), /collectionMemberOn/)
    assert.equal(textContent(view.root.findByProps({ 'data-test-toast': '' })), 'restartNotice')

    await click(get('edit', id))
    await type('text', 'New name')
    await type('search', 'widget')
    const child = () => get('row', 'alpha#feature')
    const parent = () => get('package', 'alpha').findByProps({ 'data-plugin-toggle-bundle': 'alpha' })
    const choice = (scope: ReactTestInstance) => scope.findByProps({ className: 'dsh-atlas-dev-picker-choice' })
    assert.equal(get('rows', 'alpha').props['aria-expanded'], true)
    for (const button of get('editor', 'edit').findAllByType('button')) {
      assert.equal(button.findAll(node => node !== button && node.type === 'button').length, 0)
    }
    assert.equal(choice(child()).props['aria-pressed'], true)
    await click(toggle(child()))
    assert.equal(choice(child()).props['aria-pressed'], true)
    assert.equal(toggle(savedRow()).props['aria-checked'], true)
    assert.equal(input('search').props.value, 'widget')
    await click(get('filter'))
    await click(choice(get('package', 'beta')))
    await type('search', 'feature')
    await click(toggle(parent()))
    assert.equal(input('search').props.value, 'feature')
    assert.ok(get('selected', 1))
    assert.ok(get('prerequisites'))
    assert.equal(child().findAllByProps({ role: 'switch' }).length, 0)
    assert.equal(choice(child()).props['aria-pressed'], true)
    assert.equal(textContent(view.root.findByProps({ 'data-test-toast': '' })), 'restartNotice')
    await click(toggle(parent()))
    assert.equal(toggle(child()).props['aria-checked'], true)
    await click(get('undo', 'bundle:beta'))
    assert.ok(get('selected', 2))
    await click(get('filter'))
    assert.equal(input('text').props.value, 'New name')
    assert.equal(input('search').props.value, 'widget')
    assert.equal(get('rows', 'alpha').props['aria-expanded'], true)
    assert.deepEqual(writes, [['runtime:31', false], ['beta', true], ['runtime:31', true], ['alpha', false], ['alpha', true]])
    assert.equal(requests.some(request => ['save', 'toggle', 'delete'].includes(String(request.action))), false)

    await click(get('save'))
    assert.equal(toggle(child()).props.disabled, true)
    assert.equal(toggle(savedBundle()).props.disabled, true)
    await act(async () => { saving.resolve() })
    const payload = requests.find(request => request.action === 'save')!
    assert.equal(payload.name, 'New name')
    assert.deepEqual(payload.members, targets)
    assert.equal(payload.expectedRevision, 1)
    assert.equal(toggle(savedBundle()).props.disabled, false)
  } finally {
    close()
  }
})

test('only disabled removable bundles offer uninstall, and removal waits for the dialog to be confirmed', async () => {
  const bundle = (name: string, extra: Record<string, unknown> = {}) => ({
    name, installed: true, enabled: false, official: false, removable: true, rows: [], meta: { title: `Title ${name}` }, ...extra,
  })
  const row = { rowId: 'one', entryId: 'live', moduleName: '@scope/one' }
  const bundles = [
    bundle('off'), bundle('git', { update: 'git' }), bundle('missing', { availability: 'missing' }), bundle('kit', { rows: [row] }),
    bundle('on', { enabled: true }), bundle('fixed', { removable: false }), bundle('managed', { readOnlyReason: 'management-required' }),
  ]
  const overviewBundles = bundles.map(({ name, enabled, rows }) => ({
    packageName: name, enabled, installed: true, manageable: name !== 'git', mode: 'npm', isAggregate: rows.length > 0,
    members: rows.map(({ moduleName }) => ({ name: moduleName, available: true, mode: 'npm' })),
  }))
  const drop = (name: unknown) => {
    for (const list of [bundles, overviewBundles] as Array<Array<Record<string, unknown>>>) {
      list.splice(list.findIndex(item => (item.name ?? item.packageName) === name), 1)
    }
  }
  let answer: (name: unknown) => Promise<Record<string, unknown>> = async () => { throw new Error('unexpected uninstall') }
  const { view, requests, close } = await mountCollectionsPanel(bundles, () => ({ available: true, collections: [], catalog: [] }), {
    overviewBundles, uninstall: name => answer(name),
    translate: (key, params) => key === 'failedUninstall' ? `${key}(${params!.reason})` : key,
  })
  try {
    const trash = () => view.root.findAll(node => node.type === 'button' && node.props['data-atlas-dev-uninstall'] !== undefined)
    const names = () => trash().map(node => node.props['data-atlas-dev-uninstall'])
    const button = (name: string) => trash().find(node => node.props['data-atlas-dev-uninstall'] === name)!
    const item = (name: string) => view.root.findByProps({ 'data-atlas-dev-bundle': name })
    const dialogs = () => view.root.findAll(node => node.type === 'div' && node.props.role === 'dialog')
    const confirm = () => view.root.find(node => node.type === 'button' && node.props['data-atlas-dev-uninstall-confirm'] !== undefined)
    const click = (node: ReactTestInstance) => act(async () => {
      assert.ok(!node.props.disabled)
      node.props.onClick()
      await new Promise(resolve => setTimeout(resolve, 10))
    })
    const toast = () => view.root.findAllByProps({ 'data-test-toast': '' }).map(textContent)
    const removals = () => requests.filter(request => request.action === 'uninstall').map(request => request.packageName)

    // Sources that cannot switch, missing files and whole aggregates qualify. Enabled, fixed and DSH-managed bundles do not.
    assert.deepEqual(names(), ['off', 'git', 'missing', 'kit'])
    assert.equal(button('off').props['aria-label'], 'uninstallLabel')
    // It sits before the source control, so that control stays aligned with rows that have no trash button.
    const order = item('off').findAll(node => typeof node.type === 'string')
    const sourceIndex = order.findIndex(node => node.props['data-segment-value'] === 'npm')
    assert.ok(sourceIndex > 0 && order.indexOf(button('off')) < sourceIndex)
    await click(view.root.findByProps({ 'data-atlas-dev-expand': 'kit' }))
    assert.equal(trash().length, 4)

    // Without DSH's removal permission the button is gone.
    const Panel = view.root.type as never
    await act(async () => {
      view.update(createElement(Panel, { view: 'page', useRemoteAccess: (endpoint: string) => endpoint !== 'pluginManager/removeBundle' }))
    })
    assert.deepEqual(names(), [])
    await act(async () => { view.update(createElement(Panel, { view: 'page', useRemoteAccess: () => true })) })

    // Canceling sends nothing.
    await click(button('off'))
    assert.equal(dialogs().length, 1)
    assert.equal(dialogs()[0]!.props['data-modal-title'], 'confirmUninstallTitle')
    assert.match(textContent(dialogs()[0]!), /uninstallDescription/)
    await click(dialogs()[0]!.findAllByType('button')[0]!)
    assert.equal(dialogs().length, 0)
    assert.deepEqual(removals(), [])

    // While removal runs, the row says so and every other write waits.
    const running = Promise.withResolvers<void>()
    answer = async name => {
      await running.promise
      drop(name)
      return { ok: true, value: { application: 'applied', changed: true } }
    }
    await click(button('off'))
    await click(confirm())
    assert.equal(dialogs().length, 0)
    assert.deepEqual(removals(), ['off'])
    assert.match(textContent(item('off')), /uninstalling/)
    assert.doesNotMatch(textContent(item('git')), /uninstalling/)
    assert.ok(trash().every(node => node.props.disabled))
    assert.ok(view.root.findAllByProps({ role: 'switch' }).filter(node => node.type === 'button').every(node => node.props.disabled))
    assert.equal(view.root.findByProps({ 'data-atlas-dev-collection-new': '' }).props.disabled, true)
    await act(async () => {
      running.resolve()
      await new Promise(resolve => setTimeout(resolve, 20))
    })
    assert.deepEqual(names(), ['git', 'missing', 'kit'])
    assert.equal(view.root.findAllByProps({ 'data-atlas-dev-bundle': 'off' }).length, 0)
    assert.deepEqual(toast(), [])
    assert.equal(button('git').props.disabled, false)

    // DSH's own failure keeps the row; refused and lost requests name their reason too. All of them reread the list.
    const attempt = async (reply: () => Promise<Record<string, unknown>>) => {
      const reads = requests.filter(request => request.action === 'overview').length
      answer = reply
      await click(button('git'))
      await click(confirm())
      await settle()
      assert.ok(requests.filter(request => request.action === 'overview').length > reads)
      assert.equal(button('git').props.disabled, false)
      return toast()
    }
    const labels: string[] = []
    for (const reply of [
      async () => ({ ok: true, value: { application: 'failed', error: { code: 'stop-profile' } } }),
      async () => ({ ok: false, error: 'uninstall-unavailable', detail: 'git is enabled' }),
      async () => ({ ok: false, error: 'busy' }),
      async () => { throw new Error('connection lost') },
    ]) labels.push(...await attempt(reply))
    assert.deepEqual(labels, [
      'reasonStopProfile', 'localDevError_uninstall-unavailable', 'localDevError_busy', 'connection lost',
    ].map(reason => `Title git · failedUninstall(${reason})`))

    // A removal that needs a restart still says so after its row is gone.
    answer = async name => {
      drop(name)
      return { ok: true, value: { application: 'restart-required', changed: true, restartReason: 'no-hmr' } }
    }
    await click(button('git'))
    await click(confirm())
    await settle()
    assert.deepEqual(names(), ['missing', 'kit'])
    assert.deepEqual(toast(), ['Title git · restartNotice'])
  } finally {
    close()
  }
})

test('per-target access, missing entries and failed plugin reads never expose stale switches or bypass collection protections', async () => {
  const id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'
  const self = '@miorin/dsh-atlas-dev'
  const row = { rowId: 'one', entryId: 'live', moduleName: '@scope/one' }
  const members = [
    { target: { kind: 'row', packageName: 'parent', rowId: 'one' }, status: 'on' },
    { target: { kind: 'bundle', packageName: 'standalone' }, status: 'on' },
    { target: { kind: 'bundle', packageName: self }, status: 'blocked', reason: 'self' },
    { target: { kind: 'bundle', packageName: 'protected' }, status: 'blocked', reason: 'management-required' },
    { target: { kind: 'bundle', packageName: 'removed' }, status: 'unavailable' },
  ]
  const meta = ['parent', 'standalone', self, 'protected', 'removed'].map(name => ({ name, enabled: true, rows: name === 'parent' ? [row] : [] }))
  let reads = 0
  let rejectRead = false
  let rejectBundles = false
  let missingEntry = false
  const { view, close } = await mountCollectionsPanel(meta, () => ({
    available: true, catalog: [], collections: [{
      id, name: 'Saved', revision: 1, createdAt: 1, onCount: 2, offCount: 0, blockedCount: 2, unavailableCount: 1, state: 'on', members,
    }],
  }), { pluginManager: {
    async listBundles() {
      if (rejectBundles) return { ok: false, error: { message: 'gateway/internal' } }
      return { ok: true, value: meta }
    },
    async listPlugins() {
      reads++
      if (rejectRead) throw new Error('gateway/internal')
      return { ok: true, value: missingEntry ? [] : [{ entryId: 'live', enabled: true, fiberPhase: 'active' }] }
    },
    async setPluginEnabled() { return { ok: true, value: { application: 'failed', error: { code: 'unaddressable' } } } },
  } })
  try {
    const deny = async (action?: string) => {
      const useRemoteAccess = (endpoint: string) => endpoint !== `pluginManager/${action}`
      await act(async () => { view.update(createElement(view.root.type as never, { view: 'page', useRemoteAccess })) })
    }
    await act(async () => { view.root.findByProps({ 'data-atlas-dev-collection-expand': id }).props.onClick() })
    const member = (key: string) => view.root.findByProps({ 'data-atlas-dev-collection-member': key })
    const entry = () => member('row:parent#one')
    const bundle = () => member('bundle:standalone').findByProps({ role: 'switch' })
    assert.equal(view.root.findAllByProps({ role: 'switch' }).length, 2)
    assert.match(textContent(member(`bundle:${self}`)), /collectionMemberSelf/)
    assert.match(textContent(member('bundle:protected')), /collectionMemberReadOnly/)
    assert.match(textContent(member('bundle:removed')), /collectionMemberUnavailable/)
    await deny('setPluginEnabled')
    assert.equal(entry().findByProps({ role: 'switch' }).props.disabled, true)
    assert.equal(bundle().props.disabled, false)
    await deny('setBundleEnabled')
    assert.equal(bundle().props.disabled, true)
    assert.equal(entry().findByProps({ role: 'switch' }).props.disabled, false)
    await act(async () => { entry().findByProps({ role: 'switch' }).props.onClick() })
    assert.match(textContent(view.root.findByProps({ 'data-test-toast': '' })), /failedRowDisable/)
    assert.equal(entry().findByProps({ role: 'switch' }).props['aria-checked'], true)

    const beforeRevoke = reads
    await deny('listPlugins')
    assert.equal(reads, beforeRevoke)
    const retries = () => view.root.findAllByProps({ 'data-atlas-dev-inventory-retry': '' })
    assert.equal(retries().length, 0)
    assert.equal(entry().findAllByProps({ role: 'switch' }).length, 0)
    assert.match(textContent(entry()), /collectionMemberOn/)
    await deny()
    assert.ok(entry().findByProps({ role: 'switch' }))
    rejectRead = true
    await act(async () => { entry().findByProps({ role: 'switch' }).props.onClick() })
    assert.equal(entry().findAllByProps({ role: 'switch' }).length, 0)
    assert.equal(bundle().props.disabled, false)
    rejectRead = false
    await act(async () => { retries()[0].props.onClick() })
    assert.equal(retries().length, 0)
    assert.ok(entry().findByProps({ role: 'switch' }))
    missingEntry = true
    await deny('listPlugins')
    await deny()
    assert.equal(entry().findAllByProps({ role: 'switch' }).length, 0)
    assert.equal(bundle().props.disabled, false)
    missingEntry = false
    rejectBundles = true
    await deny('listPlugins')
    await deny()
    assert.equal(view.root.findAllByProps({ role: 'switch' }).length, 0)
    assert.match(textContent(member('bundle:standalone')), /collectionMemberOn/)
    assert.match(textContent(entry()), /collectionMemberOn/)
    rejectBundles = false
    await act(async () => { retries()[0].props.onClick() })
    assert.equal(retries().length, 0)
    assert.equal(bundle().props.disabled, false)
  } finally {
    close()
  }
})

test('new and edit pickers keep DSH internals out of results, selected and stale lists while preserving saved targets', async () => {
  const id = '11111111-1111-4111-8111-111111111111'
  const desktop = '@deepseek-ai/dsh-desktop-host'
  const row = { rowId: 'remote-config', entryId: 'include:remote-config', moduleName: '@deepseek-ai/dsh-remote-config', meta: { title: '远程配置' } }
  const hiddenRow = { kind: 'row', packageName: desktop, rowId: row.rowId }
  const hiddenBundle = { kind: 'bundle', packageName: '@deepseek-ai/dsh-base' }
  const visible = { kind: 'bundle', packageName: '@scope/visible' }
  const inventory = [
    { name: desktop, enabled: true, installed: false, availability: 'installation', rows: [row] },
    { name: hiddenBundle.packageName, enabled: false, rows: [] },
    { name: visible.packageName, enabled: true, rows: [] },
  ]
  const { view, requests, close } = await mountCollectionsPanel(inventory, () => ({
    available: true,
    // Even a catalog that still includes internal bundles must not offer them as choices or switches.
    catalog: inventory.map(({ name, enabled, rows }) => ({ packageName: name, enabled, rows })),
    collections: [{
      id, name: 'Legacy', revision: 4, createdAt: 1, onCount: 1, offCount: 0, unavailableCount: 0, blockedCount: 2, state: 'on',
      members: [
        { target: hiddenBundle, status: 'blocked', reason: 'hidden' },
        { target: visible, status: 'on' },
        { target: hiddenRow, status: 'blocked', reason: 'hidden' },
      ],
    }],
  }), { pluginManager: { listPlugins: async () => ({ ok: true, value: [{ entryId: row.entryId, enabled: true, fiberPhase: 'active' }] }) } })
  try {
    const get = (key: string, value: string | number = '') => view.root.findByProps({ [`data-atlas-dev-collection-${key}`]: value })
    const click = async (button: ReactTestInstance) => { await act(async () => { button.props.onClick() }) }
    const dialog = () => view.root.findByProps({ role: 'dialog' })
    const type = async (type: string, value: string) => {
      await act(async () => { dialog().find(node => node.type === 'input' && node.props.type === type).props.onChange({ currentTarget: { value } }) })
    }
    const checkHidden = () => {
      assert.doesNotMatch(textContent(dialog()), /dsh-desktop-host|dsh-base|远程配置|remote-config|collectionUnavailableMembers|collectionPrerequisiteNote/)
      assert.equal(dialog().findAllByProps({ 'data-atlas-dev-collection-package': desktop }).length, 0)
    }
    await click(get('new'))
    checkHidden()
    assert.ok(get('package', visible.packageName))
    assert.doesNotMatch(textContent(dialog()), /collectionHiddenNote/)
    await type('search', '远程配置')
    assert.match(textContent(dialog()), /collectionNoMatches/)
    assert.equal(dialog().findAllByProps({ role: 'switch' }).length, 0)
    await click(get('cancel'))

    await click(get('expand', id))
    for (const key of [`bundle:${hiddenBundle.packageName}`, `row:${desktop}#${row.rowId}`]) {
      const member = get('member', key)
      assert.match(textContent(member), /collectionMemberReadOnly/)
      assert.equal(member.findAllByProps({ role: 'switch' }).length, 0)
    }
    await click(get('edit', id))
    assert.match(textContent(dialog()), /collectionHiddenNote/)
    assert.equal(textContent(dialog().findByProps({ id: get('filter').props['aria-describedby'] })), 'collectionHiddenNote')
    assert.ok(get('selected', 1))
    checkHidden()
    await click(get('filter'))
    checkHidden()
    await type('search', 'remote-config')
    assert.match(textContent(dialog()), /collectionNoMatches/)
    await type('search', '')
    await click(get('package', visible.packageName).findByProps({ className: 'dsh-atlas-dev-picker-choice' }))
    assert.ok(get('selected', 0))
    assert.match(textContent(dialog()), /collectionNoEditableSelection/)
    await type('text', 'Only internal members')
    await click(get('save'))
    assert.deepEqual(requests.filter(request => request.action === 'save'), [{
      path: COLLECTIONS_ROUTE, action: 'save', id, expectedRevision: 4, name: 'Only internal members', members: [hiddenBundle, hiddenRow],
    }])
    assert.equal(requests.some(request => request.action === 'toggle'), false)
  } finally {
    close()
  }
})

test('retained hidden members count toward the limit and the editor explains how to recover', async () => {
  const id = '22222222-2222-4222-8222-222222222222'
  const hidden = Array.from({ length: COLLECTION_MEMBER_LIMIT - 1 }, (_, i) => ({
    target: { kind: 'row', packageName: '@deepseek-ai/dsh-base', rowId: `row-${i}` }, status: 'blocked', reason: 'hidden',
  }))
  const { view, requests, close } = await mountCollectionsPanel([], () => ({
    available: true,
    catalog: ['one', 'two'].map(packageName => ({ packageName, enabled: true, rows: [] })),
    collections: [{
      id, name: 'Full', revision: 1, createdAt: 1, onCount: 1, offCount: 0, unavailableCount: 0, blockedCount: hidden.length, state: 'on',
      members: [...hidden, { target: { kind: 'bundle', packageName: 'one' }, status: 'on' }],
    }],
  }))
  try {
    await act(async () => { view.root.findByProps({ 'data-atlas-dev-collection-edit': id }).props.onClick() })
    const save = () => view.root.findByProps({ 'data-atlas-dev-collection-save': '' })
    const pick = async () => {
      await act(async () => {
        view.root.findByProps({ 'data-atlas-dev-collection-package': 'two' }).findByProps({ className: 'dsh-atlas-dev-picker-choice' }).props.onClick()
      })
    }
    assert.equal(save().props.disabled, false)
    await pick()
    assert.equal(save().props.disabled, true)
    assert.equal(textContent(view.root.findByProps({ role: 'alert' })), 'collectionOverLimit')
    await act(async () => { save().props.onClick() })
    assert.equal(requests.some(request => request.action === 'save'), false)
    await pick()
    assert.equal(view.root.findAllByProps({ role: 'alert' }).length, 0)
    assert.equal(save().props.disabled, false)
  } finally {
    close()
  }
})

test('edits a collection with whole-row choices, search, prerequisites and a confirmed delete', async () => {
  const savedId = 'ffffffff-ffff-4fff-8fff-ffffffffffff'
  let collections: Array<Record<string, unknown>> = []
  const bundleMeta = [
    {
      name: '@scope/alpha',
      meta: { title: 'Alpha', icon: 'alpha.svg' },
      rows: [
        { rowId: 'a', moduleName: '@scope/a', meta: { title: 'Row A', icon: 'member-a.svg' } },
        { rowId: 'b', moduleName: '@scope/b', meta: { title: 'Row B' } },
      ],
    },
    { name: '@scope/beta', meta: { title: 'Beta' }, rows: [] },
    { name: '@scope/self', meta: { title: 'Self' }, rows: [] },
  ]
  const catalog = [
    {
      packageName: '@scope/alpha',
      enabled: false,
      rows: [
        { rowId: 'a', moduleName: '@scope/a' },
        { rowId: 'b', moduleName: '@scope/b' },
      ],
    },
    { packageName: '@scope/beta', enabled: true, rows: [] },
    { packageName: '@scope/self', enabled: true, blocked: 'self', rows: [] },
  ]
  const snapshot = () => ({ available: true, collections, catalog })
  const { view, requests, close } = await mountCollectionsPanel(bundleMeta, (body) => {
    if (body.action === 'snapshot') return snapshot()
    if (body.action === 'save') {
      const members = body.members as Array<{ kind: string; packageName: string; rowId?: string }>
      collections = [{
        id: savedId,
        name: String(body.name),
        revision: 1,
        createdAt: 2,
        state: 'mixed',
        onCount: 1,
        offCount: 1,
        unavailableCount: 0,
        blockedCount: 0,
        members: members.map(member => ({ target: member, status: member.kind === 'bundle' ? 'on' : 'off' })),
      }]
      return snapshot()
    }
    if (body.action === 'delete') {
      collections = []
      return snapshot()
    }
    return undefined
  })

  try {
    const dialog = (title: string) => view.root.findAll(node => node.props.role === 'dialog' && node.props['data-modal-title'] === title)
    const choice = (id: string) => view.root.find(node => node.type === 'button' && node.props['aria-pressed'] !== undefined
      && node.findAllByType('bdi').some(identifier => textContent(identifier) === id))
    const pick = async (id: string) => {
      assert.equal(choice(id).props.disabled, false)
      await act(async () => { choice(id).props.onClick() })
    }
    const marks = (id: string) => choice(id).findAllByProps({ 'data-icon': 'check' }).length
    const pressed = async (props: Record<string, string>) => {
      await act(async () => {
        view.root.findByProps(props).props.onClick()
        await new Promise(resolve => setTimeout(resolve, 20))
      })
    }
    const input = (placeholder: string) => view.root.find(node => node.type === 'input' && node.props.placeholder === placeholder)
    const type = async (placeholder: string, value: string) => {
      await act(async () => { input(placeholder).props.onChange({ currentTarget: { value } }) })
    }
    const listed = () => view.root.findAll(node => node.type === 'li' && node.props['data-atlas-dev-collection-package'] !== undefined)
      .map(node => node.props['data-atlas-dev-collection-package'])
    const rowItems = () => view.root.findAll(node => node.type === 'li' && node.props['data-atlas-dev-collection-row'] !== undefined)
    const prerequisites = () => view.root.findAll(node => node.props['data-atlas-dev-collection-prerequisites'] !== undefined)
    const selectedCount = () => view.root.findAll(node => node.props['data-atlas-dev-collection-selected'] !== undefined)
      .map(node => node.props['data-atlas-dev-collection-selected'])

    await pressed({ 'data-atlas-dev-collection-new': '' })
    assert.equal(dialog('collectionNew').length, 1)
    assert.deepEqual(selectedCount(), [0])
    assert.equal(dialog('collectionNew')[0]!.findAllByProps({ type: 'checkbox' }).length, 0)
    assert.equal(view.root.findByProps({ 'data-atlas-dev-collection-selected': 0 }).props.role, 'status')
    assert.equal(view.root.findAll(node => node.props['data-atlas-dev-collection-delete'] !== undefined).length, 0)

    // Blocked bundles are not offered. A bundle without children has no disclosure button.
    assert.deepEqual(listed(), ['@scope/alpha', '@scope/beta'])
    assert.equal(view.root.findAll(node => node.props['data-atlas-dev-collection-rows'] === '@scope/beta').length, 0)
    assert.equal(rowItems().length, 0)
    await pressed({ 'data-atlas-dev-collection-rows': '@scope/alpha' })
    assert.equal(rowItems().length, 2)
    assert.match(textContent(choice('@scope/alpha')), /Alpha.*@scope\/alpha/)
    assert.match(textContent(choice('a')), /Row A/)
    assert.equal(choice('@scope/alpha').findByType('img').props.src, 'alpha.svg')
    assert.equal(choice('a').findByType('img').props.src, 'member-a.svg')
    assert.equal(choice('b').findByType('img').props.src, 'alpha.svg')
    assert.equal(marks('a'), 0)
    assert.deepEqual(selectedCount(), [0])

    // The whole bundle covers its rows, which show as chosen and cannot be picked on their own.
    await pick('@scope/alpha')
    assert.equal(choice('@scope/alpha').props['aria-pressed'], true)
    assert.equal(choice('a').props['aria-pressed'], true)
    assert.equal(marks('@scope/alpha'), 1)
    assert.match(textContent(choice('@scope/alpha')), /collectionWholeBundle/)
    assert.match(textContent(dialog('collectionNew')[0]!), /collectionWholeHint/)
    assert.equal(choice('a').props.disabled, true)
    assert.equal(choice('a').props.title, 'collectionRowInBundle')
    assert.deepEqual(selectedCount(), [1])
    assert.equal(prerequisites().length, 0)
    await pick('@scope/alpha')
    assert.equal(choice('a').props.disabled, false)
    assert.doesNotMatch(textContent(dialog('collectionNew')[0]!), /collectionWholeHint/)
    assert.deepEqual(selectedCount(), [0])

    // A single row of a disabled bundle marks the bundle partial and names it as a prerequisite.
    await pick('a')
    assert.equal(choice('@scope/alpha').props['aria-pressed'], 'mixed')
    assert.equal(marks('@scope/alpha'), 0)
    assert.equal(marks('a'), 1)
    assert.equal(marks('b'), 0)
    assert.match(textContent(choice('@scope/alpha')), /1\/2/)
    assert.equal(prerequisites().length, 1)
    await pick('a')
    assert.equal(choice('a').props['aria-pressed'], false)
    assert.deepEqual(selectedCount(), [0])
    await pick('a')
    await pick('@scope/beta')
    assert.deepEqual(selectedCount(), [2])

    // Choosing the whole bundle afterwards replaces its rows; a row chosen again stands alone.
    await pick('@scope/alpha')
    assert.deepEqual(selectedCount(), [2])
    assert.equal(prerequisites().length, 0)
    await pick('@scope/alpha')
    await pick('a')
    assert.deepEqual(selectedCount(), [2])

    // Search narrows to matching packages or rows and opens a package whose rows matched.
    await act(async () => { view.root.findByProps({ 'data-atlas-dev-collection-rows': '@scope/alpha' }).props.onClick() })
    assert.equal(rowItems().length, 0)
    await type('collectionSearch', 'row b')
    assert.deepEqual(listed(), ['@scope/alpha'])
    assert.deepEqual(rowItems().map(node => node.props['data-atlas-dev-collection-row']), ['@scope/alpha#b'])
    assert.deepEqual(selectedCount(), [2])
    assert.match(textContent(choice('@scope/alpha')), /1\/2/)
    await pressed({ 'data-atlas-dev-collection-rows': '@scope/alpha' })
    assert.equal(rowItems().length, 0)
    await type('collectionSearch', '@scope/b')
    assert.equal(rowItems().length, 1)
    assert.equal(marks('b'), 0)
    await type('collectionSearch', 'zzz')
    assert.deepEqual(listed(), [])
    assert.deepEqual(selectedCount(), [2])
    assert.match(textContent(dialog('collectionNew')[0]!), /collectionNoMatches/)
    await type('collectionSearch', '')

    // A blank name is refused before any request.
    await type('collectionNamePlaceholder', '   ')
    await pressed({ 'data-atlas-dev-collection-save': '' })
    assert.equal(requests.filter(request => request.action === 'save').length, 0)
    assert.match(textContent(dialog('collectionNew')[0]!), /collectionNameRequired/)

    await type('collectionNamePlaceholder', '  Dev set  ')
    await pressed({ 'data-atlas-dev-collection-save': '' })
    const saveRequest = requests.find(request => request.action === 'save')!
    assert.equal(saveRequest.name, 'Dev set')
    assert.deepEqual(saveRequest.members, [
      { kind: 'bundle', packageName: '@scope/beta' },
      { kind: 'row', packageName: '@scope/alpha', rowId: 'a' },
    ])
    assert.equal(dialog('collectionNew').length, 0)
    assert.equal(view.root.findAll(node => node.props['data-atlas-dev-collection'] === savedId).length, 1)

    // Editing reopens the saved choice; a row member opens its package.
    await pressed({ 'data-atlas-dev-collection-edit': savedId })
    assert.equal(dialog('collectionEditTitle').length, 1)
    assert.equal(input('collectionNamePlaceholder').props.value, 'Dev set')
    assert.deepEqual(selectedCount(), [2])
    assert.equal(choice('a').props['aria-pressed'], true)

    // Deleting asks first; cancelling the confirmation keeps the collection.
    await pressed({ 'data-atlas-dev-collection-delete': '' })
    const confirm = dialog('collectionDeleteTitle')
    assert.equal(confirm.length, 1)
    await act(async () => {
      confirm[0]!.find(node => node.type === 'button' && textContent(node) === 'collectionCancel').props.onClick()
    })
    assert.equal(dialog('collectionDeleteTitle').length, 0)
    assert.equal(requests.filter(request => request.action === 'delete').length, 0)

    await pressed({ 'data-atlas-dev-collection-delete': '' })
    await pressed({ 'data-atlas-dev-collection-delete-confirm': '' })
    const deleteRequest = requests.find(request => request.action === 'delete')!
    assert.equal(deleteRequest.id, savedId)
    assert.equal(deleteRequest.expectedRevision, 1)
    assert.equal(dialog('collectionEditTitle').length, 0)
    assert.equal(view.root.findAll(node => node.props['data-atlas-dev-collection'] === savedId).length, 0)
    assert.equal(requests.filter(request => request.action === 'toggle').length, 0)
  } finally {
    close()
  }
})

test('reviewing selected members keeps their hierarchy and restores the catalog search, folds and scroll', async () => {
  const focusEvents: string[] = []
  const currentRow = {}
  const nextRow = {
    focus() { focusEvents.push('focus') },
    matches(selector: string) { return selector === ':focus-visible' },
    scrollIntoView({ block }: { block: string }) { focusEvents.push(block) },
  }
  const list = {
    scrollTop: 0,
    scrollTo({ top }: { top: number }) { this.scrollTop = top },
    ownerDocument: { activeElement: null as object | null },
    contains: (element: unknown) => element === currentRow,
    querySelectorAll: () => [currentRow, nextRow],
  }
  const catalog = ['alpha', 'beta', 'unused'].map(packageName => ({
    packageName, enabled: true,
    rows: ['first', 'other'].map(rowId => ({ rowId, moduleName: `@${packageName}/${rowId}` })),
  }))
  const { view, requests, close } = await mountCollectionsPanel([], () => ({ available: true, collections: [], catalog }), {
    createNodeMock: node => node.props.className === 'dsh-atlas-dev-editor-list' ? list : null,
  })
  try {
    const click = async (button: ReactTestInstance) => {
      assert.ok(!button.props.disabled)
      await act(async () => { button.props.onClick() })
    }
    const filter = () => view.root.find(node => node.type === 'button' && node.props['data-atlas-dev-collection-filter'] === '')
    const input = () => editorSearch(view.root)
    const search = async (value: string) => {
      await act(async () => { input().props.onChange({ currentTarget: { value } }) })
    }
    const arrow = (pkg: string) => view.root.findByProps({ 'data-atlas-dev-collection-rows': pkg })
    const bundle = (pkg: string) => view.root.findByProps({ 'data-atlas-dev-collection-package': pkg }).findAllByType('button')[0]!
    const child = (id: string) => view.root.findByProps({ 'data-atlas-dev-collection-row': id }).findByType('button')
    const listed = (kind: 'package' | 'row') => {
      const key = `data-atlas-dev-collection-${kind}`
      return view.root.findAll(node => node.type === 'li' && node.props[key] !== undefined).map(node => node.props[key])
    }
    await click(view.root.findByProps({ 'data-atlas-dev-collection-new': '' }))
    assert.equal(filter().props['aria-pressed'], false)
    assert.equal(filter().props['aria-controls'], view.root.findByProps({ className: 'dsh-atlas-dev-editor-list' }).props.id)
    await click(arrow('alpha'))
    await click(child('alpha#first'))
    await click(bundle('beta'))
    await search('Other')
    await click(arrow('alpha'))
    list.scrollTop = 281
    await click(filter())
    assert.equal(filter().props['aria-pressed'], true)
    assert.equal(input().props.value, '')
    assert.equal(list.scrollTop, 0)
    assert.deepEqual(listed('package'), ['alpha', 'beta'])
    assert.deepEqual(listed('row'), ['alpha#first'])
    assert.equal(bundle('alpha').props.disabled, true, 'grouping header cannot replace chosen rows with a bundle')
    assert.match(textContent(bundle('alpha')), /1\/2/)
    assert.equal(view.root.findAllByProps({ 'data-atlas-dev-collection-rows': 'beta' }).length, 0)
    assert.match(textContent(bundle('beta')), /collectionWholeBundle/)
    await click(arrow('alpha'))
    assert.deepEqual(listed('row'), [])
    await search('other')
    assert.deepEqual(listed('package'), [])
    assert.match(textContent(view.root), /collectionNoMatches/)
    await search('FIRST')
    assert.deepEqual(listed('row'), ['alpha#first'])
    await search('')
    list.ownerDocument.activeElement = currentRow
    await click(child('alpha#first'))
    assert.deepEqual(focusEvents, ['focus', 'nearest'], 'reveal the next keyboard target even across collapsed groups')
    list.ownerDocument.activeElement = null
    assert.deepEqual(listed('package'), ['beta'])
    assert.ok(view.root.findByProps({ 'data-atlas-dev-collection-selected': 1 }))
    await click(filter())
    assert.equal(list.scrollTop, 281)
    assert.equal(input().props.value, 'Other')
    assert.equal(arrow('alpha').props['aria-expanded'], false)
    assert.deepEqual(listed('row'), ['beta#other', 'unused#other'])
    await search('')
    assert.equal(child('alpha#first').props['aria-pressed'], false)
    list.scrollTop = 84
    await click(filter())
    assert.equal(input().props.value, '')
    assert.deepEqual(listed('package'), ['beta'])
    await click(bundle('beta'))
    assert.match(textContent(view.root), /collectionNoSelection/)
    assert.equal(filter().props['aria-pressed'], true)
    assert.ok(view.root.findByProps({ 'data-atlas-dev-collection-undo': 'bundle:beta' }))
    await click(filter())
    assert.equal(list.scrollTop, 84)
    assert.deepEqual(listed('row'), ['alpha#first', 'alpha#other'])
    await click(filter())
    assert.equal(view.root.findAllByProps({ 'data-atlas-dev-collection-undo': 'bundle:beta' }).length, 0)
    assert.match(textContent(view.root), /collectionNoSelection/)
    assert.equal(requests.some(request => ['save', 'toggle', 'delete'].includes(String(request.action))), false)
  } finally {
    close()
  }
})

test('undo restores a selected row or whole bundle in order without reverting later searches, folds or scrolling', async () => {
  let maxScroll = 340
  let offset = 0
  const list = {
    get scrollTop() { return Math.min(offset, maxScroll) },
    set scrollTop(value: number) { offset = Math.min(value, maxScroll) },
    scrollTo({ top }: { top: number }) { this.scrollTop = top },
    ownerDocument: { activeElement: null },
    contains: () => false,
  }
  const catalog = ['alpha', 'beta'].map(packageName => ({
    packageName, enabled: true,
    rows: ['one', 'two'].map(rowId => ({ rowId, moduleName: `@${packageName}/${rowId}` })),
  }))
  const { view, requests, close } = await mountCollectionsPanel([], () => ({ available: true, collections: [], catalog }), {
    createNodeMock: node => node.props.className === 'dsh-atlas-dev-editor-list' ? list : null,
  })
  try {
    const click = async (button: ReactTestInstance) => {
      assert.ok(!button.props.disabled)
      await act(async () => { button.props.onClick() })
    }
    const field = (type: string) => view.root.findByProps({ 'data-atlas-dev-collection-editor': 'new' })
      .find(node => node.type === 'input' && node.props.type === type)
    const type = async (kind: string, value: string) => {
      await act(async () => { field(kind).props.onChange({ currentTarget: { value } }) })
    }
    const undo = () => view.root.findAll(node => node.type === 'button' && node.props['data-atlas-dev-collection-undo'] !== undefined)
    const filter = () => click(view.root.findByProps({ 'data-atlas-dev-collection-filter': '' }))
    const arrow = () => view.root.findByProps({ 'data-atlas-dev-collection-rows': 'alpha' })
    const row = (id: string) => view.root.findByProps({ 'data-atlas-dev-collection-row': `alpha#${id}` }).findByType('button')
    const whole = () => view.root.findByProps({ 'data-atlas-dev-collection-package': 'beta' }).findAllByType('button')[0]!
    await click(view.root.findByProps({ 'data-atlas-dev-collection-new': '' }))
    await type('text', 'Review')
    await click(arrow())
    await click(row('one'))
    await click(whole())
    await click(row('two'))
    await click(row('two'))
    assert.equal(undo().length, 0, 'unfiltered edits do not create an undo prompt')
    await click(row('two'))
    list.scrollTop = 115
    await filter()
    await type('search', 'ALPHA')
    list.scrollTop = maxScroll
    await act(async () => {
      row('one').props.onClick()
      maxScroll = 260 // The browser clamps the offset when the selected list shrinks.
    })
    assert.equal(list.scrollTop, 260)
    assert.equal(undo()[0]!.props['data-atlas-dev-collection-undo'], 'row:alpha#one')
    assert.equal(view.root.findByProps({ id: undo()[0]!.props['aria-describedby'] }).props.title, 'one')
    await act(async () => {
      undo()[0]!.props.onClick()
      maxScroll = 340
    })
    assert.equal(list.scrollTop, 340)
    assert.equal(field('search').props.value, 'ALPHA')
    assert.equal(row('one').props['aria-pressed'], true)
    assert.equal(undo().length, 0)
    await type('search', '')
    list.scrollTop = 140
    await click(whole())
    assert.equal(undo()[0]!.props['data-atlas-dev-collection-undo'], 'bundle:beta')
    list.scrollTop = 87
    await click(undo()[0]!)
    assert.equal(list.scrollTop, 87)
    assert.equal(whole().props['aria-pressed'], true)
    await click(row('two'))
    await type('search', 'alpha')
    await click(arrow())
    await click(undo()[0]!)
    assert.equal(field('search').props.value, 'alpha')
    assert.equal(arrow().props['aria-expanded'], false)
    assert.equal(list.scrollTop, 0)
    await filter()
    assert.equal(list.scrollTop, 115)
    assert.equal(requests.some(request => request.action === 'save'), false)
    await click(view.root.findByProps({ 'data-atlas-dev-collection-save': '' }))
    assert.deepEqual(requests.find(request => request.action === 'save')?.members, [
      { kind: 'row', packageName: 'alpha', rowId: 'one' },
      { kind: 'bundle', packageName: 'beta' },
      { kind: 'row', packageName: 'alpha', rowId: 'two' },
    ])
  } finally {
    close()
  }
})

test('undo covers only the most recent removal, even when the selection became empty', async () => {
  const catalog = ['first', 'last'].map(packageName => ({ packageName, enabled: true, rows: [] }))
  const { view, requests, close } = await mountCollectionsPanel([], () => ({ available: true, collections: [], catalog }))
  try {
    const click = async (attribute: string, value = '') => {
      const node = view.root.findByProps({ [`data-atlas-dev-collection-${attribute}`]: value })
      const button = attribute === 'package' ? node.findByType('button') : node
      await act(async () => { button.props.onClick() })
    }
    await click('new')
    await click('package', 'first')
    await click('package', 'last')
    await click('filter')
    await click('package', 'first')
    await click('package', 'last')
    assert.match(textContent(view.root), /collectionNoSelection/)
    assert.equal(view.root.findAllByProps({ 'data-atlas-dev-collection-undo': 'bundle:first' }).length, 0)
    await click('undo', 'bundle:last')
    assert.ok(view.root.findByProps({ 'data-atlas-dev-collection-selected': 1 }))
    assert.ok(view.root.findByProps({ 'data-atlas-dev-collection-package': 'last' }))
    assert.equal(view.root.findAllByProps({ 'data-atlas-dev-collection-package': 'first' }).length, 0)
    assert.equal(view.root.findAll(node => node.props['data-atlas-dev-collection-undo'] !== undefined).length, 0)
    assert.equal(requests.some(request => ['save', 'toggle', 'delete'].includes(String(request.action))), false)
  } finally {
    close()
  }
})

test('one child with the same title as its bundle remains identifiable and selectable by ID', async () => {
  const pkg = '@scope/project'
  const root = '@scope/standalone'
  const child = { rowId: 'feature-17', moduleName: '@scope/child', meta: { title: 'Project' } }
  const single = { rowId: 'unique-root', moduleName: root }
  const { view, requests, close } = await mountCollectionsPanel([
    { name: pkg, meta: { title: 'Project' }, rows: [child] },
    { name: root, rows: [single] },
  ], () => ({
    available: true,
    collections: [],
    catalog: [
      { packageName: pkg, enabled: true, rows: [child] },
      { packageName: root, enabled: true, rows: [single] },
    ],
  }))
  try {
    await act(async () => { view.root.findByProps({ 'data-atlas-dev-collection-new': '' }).props.onClick() })
    const byId = (id: string) => view.root.findByProps({ 'data-atlas-dev-collection-row': id }).findByType('button')
    const search = async (value: string) => {
      await act(async () => { editorSearch(view.root).props.onChange({ currentTarget: { value } }) })
    }
    assert.equal(view.root.findAllByProps({ 'data-atlas-dev-collection-rows': root }).length, 0)
    const arrow = () => view.root.findByProps({ 'data-atlas-dev-collection-rows': pkg })
    assert.equal(arrow().props['aria-expanded'], false)
    await search('FEATURE-17')
    const button = byId(`${pkg}#feature-17`)
    assert.equal(arrow().props['aria-expanded'], true)
    assert.equal(textContent(button), 'Projectfeature-17')
    assert.equal(button.findByType('svg').props['data-artwork'], 'subagent')
    await act(async () => { button.props.onClick() })
    assert.equal(button.props['aria-pressed'], true)
    await search('unique-root')
    assert.match(textContent(byId(`${root}#unique-root`)), /unique-root/)
    await search('')
    assert.equal(arrow().props['aria-expanded'], false)
    await act(async () => { arrow().props.onClick() })
    assert.equal(byId(`${pkg}#feature-17`).props['aria-pressed'], true)
    assert.equal(requests.some(request => ['save', 'toggle'].includes(String(request.action))), false)
  } finally {
    close()
  }
})

test('editing a saved collection uses the same IDs and allows removing an unavailable row from the draft', async () => {
  const id = 'ed1aee91-c86b-403a-8089-00000000001a'
  const target = { kind: 'row', packageName: '@scope/old', rowId: 'gone' }
  const { view, requests, close } = await mountCollectionsPanel([], () => ({
    available: true,
    catalog: [],
    collections: [{
      id, revision: 1, createdAt: 2, name: 'Offline', state: 'empty', onCount: 0, offCount: 0,
      unavailableCount: 1, blockedCount: 0, members: [{ target, status: 'unavailable' }],
    }],
  }))
  try {
    await act(async () => { view.root.findByProps({ 'data-atlas-dev-collection-expand': id }).props.onClick() })
    const outline = view.root.findByProps({ 'data-atlas-dev-collection-members': id })
    assert.match(textContent(outline), /gone@scope\/old/)
    await act(async () => { view.root.findByProps({ 'data-atlas-dev-collection-edit': id }).props.onClick() })
    await act(async () => { view.root.findByProps({ 'data-atlas-dev-collection-filter': '' }).props.onClick() })
    assert.doesNotMatch(textContent(view.root), /collectionNoMatches/)
    const search = async (value: string) => {
      await act(async () => { editorSearch(view.root).props.onChange({ currentTarget: { value } }) })
    }
    await search('unknown')
    assert.match(textContent(view.root), /collectionNoMatches/)
    await search('GONE')
    const stale = view.root.findByProps({ 'data-atlas-dev-collection-stale': 'row:@scope/old#gone' }).findByType('button')
    assert.equal(stale.props['aria-pressed'], true)
    assert.equal(textContent(stale), 'gone@scope/old')
    assert.equal(stale.findAllByType('bdi').length, 0, 'fallback ID should not be repeated')
    await act(async () => { stale.props.onClick() })
    assert.equal(view.root.findAllByProps({ 'data-atlas-dev-collection-stale-list': '' }).length, 0)
    assert.equal(view.root.findAllByProps({ 'data-atlas-dev-collection-selected': 0 }).length, 1)
    assert.match(textContent(view.root), /collectionNoSelection/)
    await act(async () => { view.root.findByProps({ 'data-atlas-dev-collection-undo': 'row:@scope/old#gone' }).props.onClick() })
    assert.equal(editorSearch(view.root).props.value, 'GONE')
    assert.ok(view.root.findByProps({ 'data-atlas-dev-collection-stale': 'row:@scope/old#gone' }))
    await act(async () => {
      view.root.findByProps({ 'data-atlas-dev-collection-stale': 'row:@scope/old#gone' }).findByType('button').props.onClick()
    })
    await act(async () => { view.root.findByProps({ 'data-atlas-dev-collection-cancel': '' }).props.onClick() })
    assert.match(textContent(outline), /gone/)
    assert.equal(requests.some(request => ['save', 'delete', 'toggle'].includes(String(request.action))), false)
  } finally {
    close()
  }
})
