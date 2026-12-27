import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remote-access/client'
import type { BundleInfo, ClientRemote, PluginInfo } from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-connection/client'
import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type { PluginDetailProps, PluginTabProps } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import {
  Button,
  Input,
  StateDot,
  Tag,
  Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-plugin-manager/remote'
import type {} from '@deepseek-ai/dsh-plugin-manager/types'
import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { BUNDLE_FILTERS, type BundleFilter } from './bundle-search.js'
import {
  canUninstall,
  ENTRY_ID,
  normalizeWorkspaceDir,
  PACKAGE,
  type BundleLocalDevStatus,
  type LocalDevConfig,
  type LocalDevErrorCode,
  type LocalDevOverview,
  type LocalDevRequest,
  type UninstalledWorkspaceBundle,
} from '../lib/local-dev-types.js'
import { describeMatch, type Match } from '@miorin/dsh-plugin-manager-ui/search-match'
import { BundleSearchField, useBundleSearch } from './bundle-search-field.js'
import { UninstallButton, useBundleUninstall } from './bundle-uninstall.js'
import { CollectionPage, CollectionsNav, useCollections } from './collections.js'
import { createDetailStore } from './detail-store.js'
import { LABELS, localDevErrorKey, type DevLabelKey } from './labels.js'
import { fetchLocalDevOverview, requestLocalDev } from './local-dev-api.js'
import {
  BundleRowIcon,
  listAllBundles,
  LocalDevBadge,
  LocalDevDetailAction,
  LocalDevDetailSection,
  OpenDetailsIcon,
  RuntimeDiagnosticsList,
  RuntimeDiagnosticsPill,
  SourceSegmentedControl,
} from './local-dev-detail.js'
import { heldFocusCss, PLUGIN_SWITCH_CSS, usePluginSwitches, type PluginSwitches } from '@miorin/dsh-plugin-manager-ui/plugin-switches'
import { registerPluginTab } from '@miorin/dsh-plugin-manager-ui/plugin-tab'
import { createRuntimeDiagnosticsStore } from './runtime-diagnostics.js'
import { marked, MatchReasons, useReasonLabel, type ReasonLabel } from '@miorin/dsh-plugin-manager-ui/search-evidence'
import { PANEL_CSS } from './styles.js'

const NS = 'dsh-atlas-dev'
const CONFIG_SLOT = 'plugins.bundle.config'
const DETAIL_ACTION_SLOT = 'plugins.detail.actions'
const DETAIL_BADGE_SLOT = 'plugins.detail.badge'
const DETAIL_SECTION_SLOT = 'plugins.detail.section'
const OVERLAY_SLOT = 'shell.overlay'
const OVERLAY_ID = `${PACKAGE}:diagnostics`
export const name = PACKAGE
export const inject = ['locale', 'slots', 'remote', 'remote.pluginManager', 'configForms']

type ClientContext = Pick<Context, 'effect' | 'on'> & Partial<Pick<Context, 'get'>> & {
  locale: LocaleRuntime
  slots: SlotRegistry
  remote: ClientRemote
  configForms: Context['configForms']
}
type ConfigProps = Pick<PropsRuntime<typeof CONFIG_SLOT>, 'useRemoteAccess' | 'view'>
type NavigationProps = Partial<Pick<PluginTabProps, 'openPackage' | 'install'>>
type PanelProps = Pick<ConfigProps, 'useRemoteAccess'> & NavigationProps & {
  /** Present on the tab, which owns the whole page. The package details bring a heading of their own. */
  readonly visit?: Visit
}
/** What the pane beside the rail shows. */
type Place =
  | { readonly kind: 'bundles'; readonly filter: BundleFilter }
  | { readonly kind: 'collection'; readonly id: string }
  | { readonly kind: 'workspace' }
/** Opening native details unmounts the tab. Keep its place for the way back. */
interface Visit { place: Place; query: string }
const FILTER_LABELS = {
  all: 'all',
  enabled: 'enabled',
  disabled: 'disabled',
  notInstalled: 'notInstalled',
  local: 'localSourceTag',
  npm: 'sourceNpm',
} as const satisfies Record<BundleFilter, DevLabelKey>
const HOME: Place = { kind: 'bundles', filter: 'all' }
type DetailSwitchSlotProps = PluginDetailProps & Pick<PropsRuntime<typeof DETAIL_ACTION_SLOT>, 'useRemoteAccess'>
type DevPanelLocale = PropsLocale<typeof NS>['t']

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    'dsh-atlas-dev': DevLabelKey
  }
  interface SlotMap {
    'shell.overlay': { kind: 'list'; scope: 'root' }
  }
}

function useCanSwitch(useRemoteAccess: DetailSwitchSlotProps['useRemoteAccess']): boolean {
  const canInstall = useRemoteAccess('pluginManager/installBundle')
  const canRemove = useRemoteAccess('pluginManager/removeBundle')
  return canInstall && canRemove
}

export function apply(ctx: ClientContext): void {
  const manager = ctx.remote.pluginManager
  const form = ctx.configForms.get<LocalDevConfig>(ENTRY_ID)
  const subscribeForm = (listener: () => void) => form.subscribe(listener)
  const formSnapshot = () => form.getSnapshot()
  const updateListeners = new Set<() => void>()
  let disposed = false
  const detailStore = createDetailStore(emitUpdate)
  const diagnostics = createRuntimeDiagnosticsStore({
    on: ctx.on,
    ...(typeof ctx.get === 'function' ? { get: ctx.get } : {}),
    slots: ctx.slots,
  })
  const subscribeDiagnostics = (listener: () => void) => diagnostics.subscribe(listener)
  const diagnosticsSnapshot = () => diagnostics.getSnapshot()

  function emitUpdate(except?: string): void {
    if (disposed) return
    detailStore.refresh(except)
    for (const listener of updateListeners) listener()
  }

  function subscribeUpdates(listener: () => void): () => void {
    updateListeners.add(listener)
    return () => { updateListeners.delete(listener) }
  }

  const t = ctx.locale.bind(NS)
  const managerText = ctx.locale.bind('pluginManager')
  const subscribeLocale = (listener: () => void) => ctx.locale.subscribe(listener)
  const localeSnapshot = () => ctx.locale.getSnapshot()
  const resolveText = (text: Parameters<LocaleRuntime['resolveText']>[0]) => ctx.locale.resolveText(text)
  const getPluginNavigation = () => (typeof ctx.get === 'function' ? ctx.get('pluginNavigation') : undefined)

  function getBundleOpener(): PluginTabProps['openPackage'] | undefined {
    const navigation = getPluginNavigation()
    return navigation?.openBundle?.bind(navigation)
  }

  function OpenBundleButton({ packageName, title, openPackage }: {
    readonly packageName: string
    readonly title: string
    readonly openPackage: PluginTabProps['openPackage']
  }) {
    const label = t('openBundleDetails', { name: title })
    return (
      <Tooltip label={label} side="top" portal delayMs={200}>
        <Button
          variant="ghost"
          size="sm"
          className="dsh-atlas-dev-open"
          data-atlas-dev-open={packageName}
          aria-label={label}
          icon={<OpenDetailsIcon />}
          onClick={() => openPackage(packageName)}
        />
      </Tooltip>
    )
  }

  function BundleDevRow({
    status,
    bundleInfo,
    hit,
    reasonLabel,
    switches,
    title,
    idPrefix,
    workspaceDirValid,
    busy,
    switching,
    canSwitch,
    canRemove,
    uninstalling,
    openPackage,
    faultCount,
    error,
    onAction,
    onUninstall,
  }: {
    readonly status: BundleLocalDevStatus
    readonly bundleInfo?: BundleInfo
    readonly hit?: Match
    readonly reasonLabel: ReasonLabel
    readonly switches: PluginSwitches
    readonly title: string
    readonly idPrefix: string
    readonly workspaceDirValid: boolean
    readonly busy: boolean
    readonly switching: boolean
    readonly canSwitch: boolean
    readonly canRemove: boolean
    readonly uninstalling: boolean
    readonly openPackage?: PluginTabProps['openPackage']
    readonly faultCount: number
    readonly error?: { readonly code: LocalDevErrorCode; readonly detail?: string }
    readonly onAction: (request: LocalDevRequest) => void
    readonly onUninstall: () => void
  }) {
    const row = useRef<HTMLLIElement>(null)
    const toggle = switches.bundle(bundleInfo, title)
    const match = hit && describeMatch(hit, title)

    return (
      <li
        ref={row}
        tabIndex={-1}
        className="dsh-atlas-dev-row"
        data-atlas-dev-bundle={status.packageName}
        data-search-hit={hit ? '' : undefined}
        data-local-dev-mode={status.mode}
        data-bundle-state={status.enabled ? 'on' : 'off'}
      >
        <div className="dsh-atlas-dev-row-main">
          <BundleRowIcon
            src={bundleInfo?.meta?.icon || undefined}
            size={24}
          />
          <div className="dsh-atlas-dev-copy">
            <div className="dsh-atlas-dev-label">
              <span>{marked(title, match?.title)}</span>
              {status.installed && openPackage && (
                <OpenBundleButton packageName={status.packageName} title={title} openPackage={openPackage} />
              )}
              {faultCount > 0 && (
                <Tag tone="warning" className="dsh-atlas-dev-tag" data-atlas-dev-row-faults={status.packageName}>
                  {t('diagnosticsBadgeCount', { count: faultCount })}
                </Tag>
              )}
            </div>
            {match && <MatchReasons reasons={match.reasons} label={reasonLabel} />}
            {!status.enabled && toggle == null && (
              <p className="dsh-atlas-dev-status">{t('disabled')}</p>
            )}
            {status.mode === 'npm' && workspaceDirValid && !status.localCheckoutAvailable && (
              <p className="dsh-atlas-dev-status" title={status.localCheckoutIssue}>
                {t('localCheckoutUnavailable')}
              </p>
            )}
            {switching && (
              <p className="dsh-atlas-dev-status" role="status">{t('localDevWorking')}</p>
            )}
            {uninstalling && (
              <p className="dsh-atlas-dev-status" role="status">{t('uninstalling')}</p>
            )}
            {status.restartRequired && (
              <p className="dsh-atlas-dev-status" role="status">{t('localDevRestart')}</p>
            )}
            {error && (
              <div role="alert">
                <p className="dsh-atlas-dev-status" data-error="">
                  {t(localDevErrorKey(error.code))}
                  {error.detail ? ` (${error.detail})` : ''}
                </p>
              </div>
            )}
          </div>

          <div className="dsh-atlas-dev-control">
            {(switching || uninstalling) && <StateDot state="ongoing" size={14} />}
            {canRemove && bundleInfo && canUninstall(bundleInfo) && (
              <UninstallButton
                packageName={status.packageName}
                title={title}
                disabled={busy}
                t={t}
                managerText={managerText}
                onConfirm={() => {
                  // The dialog returns focus to a button that is now disabled. Hold the user's place in the list instead.
                  row.current?.focus({ preventScroll: true })
                  onUninstall()
                }}
              />
            )}
            <SourceSegmentedControl
              id={`${idPrefix}-source`}
              value={status.mode}
              label={t('sourceControlLabel', { name: title })}
              disabled={busy || !canSwitch}
              npmDisabled={status.mode === 'local' && !status.canSwitchToNpm}
              localDisabled={status.mode === 'npm' && !status.canSwitchToLocal}
              localTitle={status.mode === 'npm' ? status.localCheckoutIssue : undefined}
              t={t}
              onChange={next => onAction({ action: 'switch', packageName: status.packageName, mode: next })}
            />
            {toggle}
          </div>
        </div>
      </li>
    )
  }

  function UninstalledBundleRow({
    item,
    hit,
    reasonLabel,
    busy,
    canInstall,
    install,
  }: {
    readonly item: UninstalledWorkspaceBundle
    readonly hit?: Match
    readonly reasonLabel: ReasonLabel
    readonly busy: boolean
    readonly canInstall: boolean
    readonly install?: PluginTabProps['install']
  }) {
    const title = (item.meta?.title ? resolveText(item.meta.title) : '') || item.packageName
    const match = hit && describeMatch(hit, title)
    const disabledReason = !canInstall
      ? t('writeDenied')
      : item.checkout.status === 'invalid'
        ? item.checkout.issue
        : !install
          ? t('installInDevTab')
          : undefined
    const subtitle = [title !== item.packageName && item.packageName, item.checkout.version].filter(Boolean).join(' · ')

    return (
      <li
        className="dsh-atlas-dev-row"
        data-atlas-dev-uninstalled={item.packageName}
        data-search-hit={hit ? '' : undefined}
      >
        <div className="dsh-atlas-dev-row-main">
          <BundleRowIcon
            src={item.meta?.icon || undefined}
            size={24}
          />
          <div className="dsh-atlas-dev-copy">
            <div className="dsh-atlas-dev-label">
              <span>{marked(title, match?.title)}</span>
            </div>
            {match && <MatchReasons reasons={match.reasons} label={reasonLabel} />}
            {subtitle && (
              <p className="dsh-atlas-dev-status"><bdi dir="ltr">{subtitle}</bdi></p>
            )}
            {item.checkout.status === 'invalid' && (
              <p className="dsh-atlas-dev-status" data-error="" title={item.checkout.issue}>
                {t('localDevError_invalid-checkout')}
              </p>
            )}
          </div>
          <div className="dsh-atlas-dev-control">
            <Button
              variant="outline"
              size="sm"
              data-atlas-dev-install={item.packageName}
              aria-label={managerText('installActionLabel', { name: title })}
              disabled={busy || disabledReason !== undefined}
              title={disabledReason}
              onClick={() => {
                if (install && item.checkout.status === 'ready') {
                  install({
                    spec: `link:${item.checkout.dir}`,
                    title,
                    version: item.checkout.version,
                  })
                }
              }}
            >
              {managerText('installRun')}
            </Button>
          </div>
        </div>
      </li>
    )
  }

  function DevPanelContent({ useRemoteAccess, openPackage, install, visit }: PanelProps) {
    const canInstall = useRemoteAccess('pluginManager/installBundle')
    const canRemove = useRemoteAccess('pluginManager/removeBundle')
    const canSwitch = canInstall && canRemove
    const canListPlugins = useRemoteAccess('pluginManager/listPlugins')
    const canSetBundles = useRemoteAccess('pluginManager/setBundleEnabled')
    const canSetPlugins = useRemoteAccess('pluginManager/setPluginEnabled')
    const settings = useSyncExternalStore(subscribeForm, formSnapshot, formSnapshot)
    const diagSnap = useSyncExternalStore(subscribeDiagnostics, diagnosticsSnapshot, diagnosticsSnapshot)

    const [draft, setDraft] = useState<string>()
    const [saving, setSaving] = useState(false)
    const [saveFailed, setSaveFailed] = useState(false)
    const [justSaved, setJustSaved] = useState(false)
    const [overview, setOverview] = useState<LocalDevOverview>()
    const [bundleMeta, setBundleMeta] = useState<ReadonlyMap<string, BundleInfo>>(() => new Map())
    const [plugins, setPlugins] = useState<readonly PluginInfo[]>([])
    const [inventoryFailed, setInventoryFailed] = useState(false)
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState<{ readonly code: LocalDevErrorCode; readonly detail?: string }>()
    const [busyTarget, setBusyTarget] = useState<string>()
    const [switchError, setSwitchError] = useState<{ readonly packageName: string; readonly code: LocalDevErrorCode; readonly detail?: string }>()
    const [tick, setTick] = useState(0)
    const [chosen, setPlace] = useState<Place>(visit?.place ?? HOME)
    const [query, setQuery] = useState(visit?.query ?? '')
    const pane = useRef<HTMLDivElement>(null)
    const pathId = useId()
    const listId = useId()

    useEffect(() => subscribeUpdates(() => setTick(n => n + 1)), [])

    useEffect(() => {
      const controller = new AbortController()
      setLoading(true)
      void Promise.all([
        fetchLocalDevOverview(controller.signal),
        listAllBundles(manager).catch(() => ({ ok: false as const })),
        canListPlugins && typeof manager.listPlugins === 'function'
          ? manager.listPlugins().catch(() => undefined)
          : undefined,
      ]).then(([overviewRes, listRes, pluginRes]) => {
        if (controller.signal.aborted) return
        if (overviewRes.ok) {
          setOverview(overviewRes.value)
          setLoadError(undefined)
          diagnostics.updateCatalog({ overviewBundles: overviewRes.value.bundles })
        } else {
          setLoadError({ code: overviewRes.error, detail: overviewRes.detail })
        }
        const bundles = listRes.ok ? listRes.value : []
        setBundleMeta(new Map(bundles.filter(item => item.name !== PACKAGE).map(item => [item.name, item])))
        setPlugins(pluginRes?.ok ? pluginRes.value : [])
        setInventoryFailed(!listRes.ok || (canListPlugins && typeof manager.listPlugins === 'function' && !pluginRes?.ok))
        if (listRes.ok) diagnostics.updateCatalog({ bundles })
        setLoading(false)
      })
      return () => controller.abort()
    }, [settings.value?.localWorkspaceDir, tick, canListPlugins])

    const workspaceDir = draft ?? settings.value?.localWorkspaceDir ?? ''
    const pathValid = workspaceDir.trim() === '' || normalizeWorkspaceDir(workspaceDir) !== undefined
    const pathDirty = settings.status === 'ready' && workspaceDir.trim() !== (settings.value?.localWorkspaceDir ?? '')
    const canEdit = settings.status === 'ready' && settings.writable
    const collections = useCollections({
      t,
      resolveText,
      bundleMeta,
      refreshToken: tick,
      onChanged: emitUpdate,
      onCreated: id => go({ kind: 'collection', id }),
    })
    const collection = chosen.kind === 'collection' ? collections.collections.find(({ id }) => id === chosen.id) : undefined
    // A deleted collection leaves its page. Before the first answer it may still exist.
    const place = chosen.kind === 'collection' && !collection && !collections.loading ? HOME : chosen
    const removal = useBundleUninstall({ t, managerText, refresh: emitUpdate })
    const sourceBusy = loading || saving || busyTarget !== undefined || removal.pending !== undefined
    const switches = usePluginSwitches({
      manager,
      t: managerText,
      enabledLabel: t('collectionMemberOn'),
      deniedLabel: t('collectionReasonReadOnly'),
      plugins: canListPlugins ? plugins : [],
      canSetBundles,
      canSetPlugins,
      busy: sourceBusy || collections.busy,
      refresh: emitUpdate,
    })
    const busy = sourceBusy || collections.busy || switches.busy

    async function saveWorkspaceDir() {
      const trimmed = workspaceDir.trim()
      if (busy || !canEdit || (trimmed !== '' && normalizeWorkspaceDir(trimmed) === undefined)) return
      setSaving(true)
      setSaveFailed(false)
      setJustSaved(false)
      try {
        const saved = await form.mutate([
          { op: 'set', path: ['localWorkspaceDir'], value: trimmed },
        ], settings.revision)
        if (!saved) {
          setSaveFailed(true)
          return
        }
        setDraft(undefined)
        setJustSaved(true)
        emitUpdate()
      } catch {
        setSaveFailed(true)
      } finally {
        setSaving(false)
      }
    }

    async function runAction(request: LocalDevRequest) {
      if (busy || !canSwitch) return
      const pkgName = 'packageName' in request ? request.packageName : PACKAGE
      setBusyTarget(pkgName)
      setSwitchError(undefined)
      try {
        const response = await requestLocalDev<BundleLocalDevStatus>(request)
        if (!response.ok) {
          setSwitchError({ packageName: pkgName, code: response.error, detail: response.detail })
        } else {
          emitUpdate()
        }
      } finally {
        setBusyTarget(undefined)
      }
    }

    const resolveTitle = (packageName: string): string => {
      const info = bundleMeta.get(packageName)
      return info?.meta?.title ? resolveText(info.meta.title) : packageName
    }
    const filter = place.kind === 'bundles' ? place.filter : 'all'
    const { result, visible, visibleUninstalled, count } = useBundleSearch(
      overview?.bundles,
      overview?.uninstalled,
      bundleMeta,
      query,
      filter,
    )
    const reasonLabel = useReasonLabel(localeSnapshot().active, t)
    const savedDir = settings.value?.localWorkspaceDir?.trim() ?? ''
    const dirIssue = overview?.workspaceDirIssue
    const Heading = visit ? 'h2' : 'h4'

    // The search box always describes the list beside it. Typing leads to the list, and leaving the list ends the search.
    function search(next: string) {
      setQuery(next)
      if (place.kind !== 'bundles') setPlace(HOME)
    }
    function go(next: Place) {
      if (next.kind !== 'bundles') setQuery('')
      setPlace(next)
    }

    const placeKey = place.kind === 'bundles' ? place.filter : place.kind === 'collection' ? place.id : place.kind
    const lastPlace = useRef(placeKey)
    useLayoutEffect(() => {
      if (visit) Object.assign(visit, { place, query })
    }, [placeKey, query])
    // A new page starts at its top, also when the last one was scrolled.
    useLayoutEffect(() => {
      if (lastPlace.current === placeKey) return
      lastPlace.current = placeKey
      const element = pane.current
      if (!element?.scrollIntoView) return
      if (element.getBoundingClientRect().top < parseFloat(getComputedStyle(element).scrollMarginTop)) element.scrollIntoView({ block: 'start' })
    }, [placeKey])

    const countBundleFaults = (status: BundleLocalDevStatus): number =>
      diagnostics.forTarget({ packageName: status.packageName }).length

    const inventoryRetry = inventoryFailed && (
      <div role="alert" className="dsh-atlas-dev-collections-note">
        <span className="dsh-atlas-dev-status" data-error="">{managerText('refreshError')}</span>
        <Button variant="outline" size="sm" data-atlas-dev-inventory-retry="" disabled={busy} onClick={() => emitUpdate()}>
          {t('retry')}
        </Button>
      </div>
    )

    const workspacePage = () => (
      <section className="dsh-atlas-dev-workspace" aria-busy={saving}>
        <header className="dsh-atlas-dev-head">
          <Heading className="dsh-atlas-dev-title"><label htmlFor={pathId}>{t('localWorkspaceDir')}</label></Heading>
        </header>
        <div className="dsh-atlas-dev-path-row">
          <Input
            type="text"
            id={pathId}
            className="dsh-atlas-dev-path-input"
            value={workspaceDir}
            placeholder="/path/to/plugins"
            spellCheck={false}
            autoComplete="off"
            aria-describedby={`${pathId}-help`}
            aria-invalid={!pathValid}
            disabled={!canEdit || busy}
            onChange={event => {
              setDraft(event.currentTarget.value)
              setSaveFailed(false)
              setJustSaved(false)
            }}
            onKeyDown={event => { if (event.key === 'Enter') void saveWorkspaceDir() }}
          />
          <Button
            variant="outline"
            size="sm"
            className="dsh-atlas-dev-save"
            disabled={!canEdit || busy || !pathValid || !pathDirty}
            onClick={() => { void saveWorkspaceDir() }}
          >
            {t('saveWorkspaceDir')}
          </Button>
          {saving && <StateDot state="ongoing" size={14} />}
        </div>
        <p id={`${pathId}-help`} className="dsh-atlas-dev-status" data-error={!pathValid || dirIssue ? '' : undefined}>
          {!pathValid ? t('invalidWorkspaceDir') : dirIssue ?? t('localWorkspaceDirHelp')}
        </p>
        {settings.status !== 'loading' && !canEdit && <p className="dsh-atlas-dev-status">{t('writeDenied')}</p>}
        {justSaved && !pathDirty && <p className="dsh-atlas-dev-status" role="status">{t('localDevSaved')}</p>}
        {saveFailed && <p className="dsh-atlas-dev-status" data-error="" role="alert">{t('localDevApplyFailed')}</p>}
      </section>
    )

    const bundlesPage = () => (
      <>
        {diagSnap.records.length > 0 && (
          <RuntimeDiagnosticsList
            records={diagSnap.records}
            t={t}
            onOpenPackage={openPackage}
            onClear={() => diagnostics.acknowledgeAll()}
          />
        )}
        {settings.status === 'ready' && overview !== undefined && (dirIssue || (!savedDir && (filter === 'notInstalled' || count('npm') > 0))) && (
          <div className="dsh-atlas-dev-hint" data-atlas-dev-workspace-hint="">
            <span>{dirIssue ?? t('workspaceUnset')}</span>
            <Button variant="outline" size="sm" onClick={() => go({ kind: 'workspace' })}>{t('workspaceSetup')}</Button>
          </div>
        )}
        {inventoryRetry}
        {result && busyTarget && !result.has(busyTarget) && (
          <p className="dsh-atlas-dev-status" role="status">{resolveTitle(busyTarget)} · {t('localDevWorking')}</p>
        )}
        {result && switchError && !result.has(switchError.packageName) && (
          <p className="dsh-atlas-dev-status" role="alert" data-error="">
            {resolveTitle(switchError.packageName)} · {t(localDevErrorKey(switchError.code))}
            {switchError.detail ? ` (${switchError.detail})` : ''}
          </p>
        )}

        <div className="dsh-atlas-dev-heading-row">
          <h4 className="dsh-atlas-dev-heading" id={listId}>{t(filter === 'all' ? 'installedBundles' : FILTER_LABELS[filter])}</h4>
          <span className="dsh-atlas-dev-matches" role="status" aria-atomic="true">
            {!query.trim() ? '' : result?.size ? t('bundleMatches', { bundles: result.size }) : t(filter === 'all' ? 'noResults' : 'noFilteredResults')}
          </span>
        </div>

        {loading && overview === undefined ? (
          <p className="dsh-atlas-dev-status" role="status">{t('loading')}</p>
        ) : loadError && overview === undefined ? (
          <div role="alert">
            <p className="dsh-atlas-dev-status" data-error="">{t('loadFailed')}</p>
            <Button variant="outline" size="sm" className="dsh-atlas-dev-retry" onClick={() => emitUpdate()}>
              {t('retry')}
            </Button>
          </div>
        ) : filter !== 'notInstalled' && !overview?.bundles.length ? (
          <p className="dsh-atlas-dev-status">{t('emptyBundles')}</p>
        ) : !(filter === 'notInstalled' ? visibleUninstalled : visible).length && !query.trim() ? (
          <p className="dsh-atlas-dev-status">{t('emptyFilter')}</p>
        ) : (
          <ul className="dsh-atlas-dev-list" data-atlas-dev-bundles="" aria-labelledby={listId}>
            {filter === 'notInstalled'
              ? visibleUninstalled.map(item => (
                <UninstalledBundleRow
                  key={item.packageName}
                  item={item}
                  hit={query.trim() ? result?.get(item.packageName) : undefined}
                  reasonLabel={reasonLabel}
                  busy={busy}
                  canInstall={canInstall}
                  install={install}
                />
              ))
              : visible.map((status, index) => (
                <BundleDevRow
                  key={status.packageName}
                  status={status}
                  bundleInfo={bundleMeta.get(status.packageName)}
                  hit={query.trim() ? result?.get(status.packageName) : undefined}
                  reasonLabel={reasonLabel}
                  switches={switches}
                  title={resolveTitle(status.packageName)}
                  idPrefix={`${listId}-b-${index}`}
                  workspaceDirValid={overview?.workspaceDirValid ?? false}
                  busy={busy}
                  switching={busyTarget === status.packageName}
                  canSwitch={canSwitch}
                  canRemove={canRemove}
                  uninstalling={removal.pending === status.packageName}
                  openPackage={openPackage}
                  faultCount={countBundleFaults(status)}
                  error={switchError?.packageName === status.packageName ? switchError : undefined}
                  onAction={req => { void runAction(req) }}
                  onUninstall={() => {
                    setSwitchError(undefined)
                    void removal.uninstall(status.packageName, resolveTitle(status.packageName))
                  }}
                />
              ))}
          </ul>
        )}
      </>
    )

    const collectionsUi = {
      state: collections,
      canOperate: canSetBundles && canSetPlugins,
      disabled: sourceBusy || switches.busy,
      t,
    }
    return (
      <>
      {switches.notice}
      {removal.notice}
      <div className="dsh-atlas-dev-shell">
        <nav className="dsh-atlas-dev-rail" aria-label={t('devBundleTitle')}>
          <BundleSearchField query={query} change={search} t={t} />
          <div className="dsh-atlas-dev-rail-list">
            <section className="dsh-atlas-dev-nav-group" aria-labelledby={`${listId}-filters`}>
              <div className="dsh-atlas-dev-nav-head"><h4 id={`${listId}-filters`}>{t('pluginBundles')}</h4></div>
              <ul className="dsh-atlas-dev-nav-list">
                {BUNDLE_FILTERS.map(id => (
                  <li key={id} className="dsh-atlas-dev-nav-row">
                    <button type="button" className="dsh-atlas-dev-nav-item" data-atlas-dev-filter={id}
                      aria-current={place.kind === 'bundles' && filter === id ? 'page' : undefined}
                      onClick={() => go({ kind: 'bundles', filter: id })}>
                      <span className="dsh-atlas-dev-nav-label">{t(FILTER_LABELS[id])}</span>
                      {overview !== undefined && <span className="dsh-atlas-dev-nav-count">{count(id)}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
            <CollectionsNav {...collectionsUi} selected={place.kind === 'collection' ? place.id : undefined}
              onSelect={id => go({ kind: 'collection', id })} />
            <section className="dsh-atlas-dev-nav-group">
              <button type="button" className="dsh-atlas-dev-nav-item" data-atlas-dev-open-workspace=""
                aria-current={place.kind === 'workspace' ? 'page' : undefined} onClick={() => go({ kind: 'workspace' })}>
                <span className="dsh-atlas-dev-nav-copy">
                  <span className="dsh-atlas-dev-nav-label">{t('localWorkspaceDir')}</span>
                  {savedDir && <bdi className="dsh-atlas-dev-nav-path" dir="ltr" title={savedDir}>{savedDir}</bdi>}
                </span>
                {dirIssue && <StateDot state="warning" size={10} />}
              </button>
            </section>
          </div>
        </nav>
        <div className="dsh-atlas-dev-pane" ref={pane}>
          {visit && place.kind === 'bundles' && (
            <header className="dsh-atlas-dev-head"><h2 className="dsh-atlas-dev-title">{t('devBundleTitle')}</h2></header>
          )}
          {place.kind === 'bundles' ? bundlesPage()
            : place.kind === 'workspace' ? workspacePage()
            : collection ? (
              <>
                {inventoryRetry}
                <CollectionPage key={collection.id} {...collectionsUi} collection={collection} switches={switches} heading={Heading} />
              </>
            )
            : <p className="dsh-atlas-dev-status" role="status">{t('collectionLoading')}</p>}
        </div>
      </div>
      {collections.editor({ ...collectionsUi, switches, inventoryRetry })}
      </>
    )
  }

  function DevPanel({ useRemoteAccess, openPackage, install, visit }: PanelProps) {
    useSyncExternalStore(subscribeLocale, localeSnapshot)
    const canList = useRemoteAccess('pluginManager/listBundles')
    return (
      <div className="dsh-atlas-dev-panel" data-atlas-dev-panel="" data-page={visit ? '' : undefined}>
        <style>{PANEL_CSS + PLUGIN_SWITCH_CSS + heldFocusCss('.dsh-atlas-dev-control')}</style>
        {canList
          ? <DevPanelContent useRemoteAccess={useRemoteAccess} openPackage={openPackage ?? getBundleOpener()} install={install} visit={visit} />
          : <div className="dsh-atlas-dev-pane">
            {visit && <h2 className="dsh-atlas-dev-title">{t('devBundleTitle')}</h2>}
            <p className="dsh-atlas-dev-status">{t('readDenied')}</p>
          </div>}
      </div>
    )
  }

  const visit: Visit = { place: HOME, query: '' }
  function DevTab({ useRemoteAccess, openPackage, install }: Pick<PluginTabProps, 'openPackage' | 'install'> & Pick<ConfigProps, 'useRemoteAccess'>) {
    return <DevPanel useRemoteAccess={useRemoteAccess} openPackage={openPackage} install={install} visit={visit} />
  }

  ctx.effect(() => ctx.locale.register(NS, LABELS), `${NS}: locale`)
  registerPluginTab(ctx, { id: ENTRY_ID, label: () => t('devTab'), Panel: DevTab })
  ctx.effect(() => {
    // Outside the panel, which reads its own copy, the bundle list only tells which bundle owns a fault.
    // The Host rescans every plugin to answer and holds back the session list meanwhile, so ask once a fault exists.
    let catalogEpoch = 0
    let catalogState: 'idle' | 'loading' | 'loaded' = 'idle'
    const requestCatalog = () => {
      if (catalogState !== 'idle' || diagnostics.getSnapshot().records.length === 0) return
      if (typeof manager.listBundles !== 'function') return
      const epoch = ++catalogEpoch
      catalogState = 'loading'
      void listAllBundles(manager).then(result => {
        if (disposed || epoch !== catalogEpoch) return
        if (result.ok && 'value' in result) {
          catalogState = 'loaded'
          diagnostics.updateCatalog({ bundles: result.value })
        } else {
          catalogState = 'idle'
        }
      }, () => {
        if (!disposed && epoch === catalogEpoch) catalogState = 'idle'
      })
    }
    const stopCatalog = diagnostics.subscribe(requestCatalog)
    const stopDiagnostics = diagnostics.start()
    const refreshFromHost = () => {
      if (!disposed) {
        catalogEpoch += 1
        catalogState = 'idle'
        emitUpdate()
        diagnostics.refresh()
        requestCatalog()
      }
    }
    const changed = ctx.remote.$on('plugin-manager/changed', refreshFromHost)
    const reset = ctx.on('connection/reset', refreshFromHost)
    let workspaceDir = formSnapshot().value?.localWorkspaceDir
    const formChanged = subscribeForm(() => {
      const next = formSnapshot().value?.localWorkspaceDir
      if (next === workspaceDir) return
      workspaceDir = next
      detailStore.refresh()
    })
    const panel = ctx.slots.inject(
      CONFIG_SLOT,
      () => ctx.slots.register({ name: CONFIG_SLOT, key: PACKAGE }, ({ view, useRemoteAccess }: ConfigProps) => (
        view === 'page' ? <DevPanel useRemoteAccess={useRemoteAccess} /> : null
      )),
    )
    const overlayPill = ctx.slots.inject(
      OVERLAY_SLOT,
      () => ctx.slots.register({
        name: OVERLAY_SLOT,
        id: OVERLAY_ID,
        order: 90,
        locale: NS,
      }, ({ t: slotT }: { t: DevPanelLocale }) => (
        <RuntimeDiagnosticsPill
          diagnostics={diagnostics}
          t={slotT}
          onOpenDevPanel={() => { getPluginNavigation()?.openBundle(PACKAGE) }}
        />
      )),
    )
    const detailAction = ctx.slots.inject(
      DETAIL_ACTION_SLOT,
      () => ctx.slots.register({
        name: DETAIL_ACTION_SLOT,
        id: PACKAGE,
        order: 100,
        locale: NS,
      }, ({ subject, t: slotT, useRemoteAccess }: DetailSwitchSlotProps & { t: DevPanelLocale }) => (
        <LocalDevDetailAction subject={subject} store={detailStore} t={slotT} canSwitch={useCanSwitch(useRemoteAccess)} />
      )),
    )
    const detailBadge = ctx.slots.inject(
      DETAIL_BADGE_SLOT,
      () => ctx.slots.register({
        name: DETAIL_BADGE_SLOT,
        id: PACKAGE,
        locale: NS,
      }, ({ subject, t: slotT }: PluginDetailProps & { t: DevPanelLocale }) => (
        <LocalDevBadge
          subject={subject}
          store={detailStore}
          diagnostics={diagnostics}
          t={slotT}
        />
      )),
    )
    const detailSection = ctx.slots.inject(
      DETAIL_SECTION_SLOT,
      () => ctx.slots.register({
        name: DETAIL_SECTION_SLOT,
        id: PACKAGE,
        locale: NS,
      }, ({ subject, t: slotT }: PluginDetailProps & { t: DevPanelLocale }) => (
        <LocalDevDetailSection
          subject={subject}
          store={detailStore}
          diagnostics={diagnostics}
          t={slotT}
        />
      )),
    )

    return () => {
      disposed = true
      detailSection()
      detailBadge()
      detailAction()
      overlayPill()
      panel()
      formChanged()
      reset()
      changed()
      stopCatalog()
      stopDiagnostics()
    }
  }, `${NS}: detail panel`)
}
