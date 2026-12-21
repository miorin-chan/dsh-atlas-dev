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
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react'
import devIcon from '../../icon.svg'
import type { BundleMatch } from '../lib/bundle-search.js'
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
} from '../lib/local-dev-types.js'
import { describeMatch } from '../lib/search-match.js'
import { BundleSearch, useBundleSearch } from './bundle-search.js'
import { UninstallButton, useBundleUninstall } from './bundle-uninstall.js'
import { PluginsCollections } from './collections.js'
import { createDetailStore } from './detail-store.js'
import { LABELS, localDevErrorKey, type DevLabelKey } from './labels.js'
import { fetchLocalDevOverview, requestLocalDev } from './local-dev-api.js'
import {
  BundleRowIcon,
  ChevronArrow,
  CountPill,
  ExpandAllIcon,
  listAllBundles,
  LocalDevBadge,
  LocalDevDetailAction,
  LocalDevDetailSection,
  MemberLocalDevList,
  OpenDetailsIcon,
  RuntimeDiagnosticsList,
  RuntimeDiagnosticsPill,
  SourceSegmentedControl,
} from './local-dev-detail.js'
import { PLUGIN_SWITCH_CSS, usePluginSwitches, type PluginSwitches } from './plugin-switches.js'
import { registerPluginTab } from './plugin-tab.js'
import { createRuntimeDiagnosticsStore } from './runtime-diagnostics.js'
import { marked, MatchReasons, useReasonLabel, type ReasonLabel } from './search-evidence.js'
import { PANEL_CSS, SHORTCUT_CSS } from './styles.js'

const NS = 'dsh-atlas-dev'
const DEV_SHORTCUT_FACTORY = 'dsh-atlas-dev.manager-shortcut'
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
type NavigationProps = Partial<Pick<PluginTabProps, 'openPackage'>>
type PanelProps = Pick<ConfigProps, 'useRemoteAccess'> & NavigationProps
type DetailSwitchSlotProps = PluginDetailProps & Pick<PropsRuntime<typeof DETAIL_ACTION_SLOT>, 'useRemoteAccess'>
type DevPanelLocale = PropsLocale<typeof NS>['t']
type BusyTarget = { readonly packageName: string; readonly memberName?: string }

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SlotFactoryMap {
    'dsh-atlas-dev.manager-shortcut': { scope: 'root' }
  }
  interface LocaleNamespaceMap {
    'dsh-atlas-dev': DevLabelKey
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
    busyTarget,
    canSwitch,
    canRemove,
    uninstalling,
    openPackage,
    isExpanded,
    onToggleExpand,
    faultCount,
    error,
    onAction,
    onUninstall,
  }: {
    readonly status: BundleLocalDevStatus
    readonly bundleInfo?: BundleInfo
    readonly hit?: BundleMatch
    readonly reasonLabel: ReasonLabel
    readonly switches: PluginSwitches
    readonly title: string
    readonly idPrefix: string
    readonly workspaceDirValid: boolean
    readonly busy: boolean
    readonly busyTarget?: BusyTarget
    readonly canSwitch: boolean
    readonly canRemove: boolean
    readonly uninstalling: boolean
    readonly openPackage?: PluginTabProps['openPackage']
    readonly isExpanded: boolean
    readonly onToggleExpand?: () => void
    readonly faultCount: number
    readonly error?: { readonly code: LocalDevErrorCode; readonly detail?: string }
    readonly onAction: (request: LocalDevRequest) => void
    readonly onUninstall: () => void
  }) {
    const row = useRef<HTMLLIElement>(null)
    const canExpand = status.isAggregate && status.members.length > 0 && onToggleExpand !== undefined
    // A heading-only keyword match can still expand the entire bundle.
    const fullMemberList = !hit || hit.members.size === status.members.length || (canExpand && !hit.members.size)
    const membersBodyId = `${idPrefix}-members`
    const isRowBusy = busyTarget?.packageName === status.packageName
    const isBundleBusy = isRowBusy && busyTarget?.memberName === undefined
    const busyMemberName = isRowBusy ? busyTarget?.memberName : undefined
    const toggle = switches.bundle(bundleInfo, title)
    const match = hit && describeMatch(hit.heading, title)
    const heading = (
      <>
        <span>{marked(title, match?.title)}</span>
        {status.isAggregate && status.members.length > 0 && <CountPill status={status} />}
      </>
    )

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
            onPress={canExpand ? onToggleExpand : undefined}
          />
          <div className="dsh-atlas-dev-copy">
            <div className="dsh-atlas-dev-label">
              {canExpand ? (
                <button
                  type="button"
                  className="dsh-atlas-dev-expand-toggle"
                  data-atlas-dev-expand={status.packageName}
                  aria-expanded={isExpanded}
                  aria-controls={membersBodyId}
                  onClick={onToggleExpand}
                >
                  {heading}
                  <ChevronArrow className="dsh-atlas-dev-chevron" />
                </button>
              ) : heading}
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
            {status.overlayStale && (
              <p className="dsh-atlas-dev-status" data-stale="">
                {t('overlayStaleHint')}
              </p>
            )}
            {isRowBusy && (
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
            {(isBundleBusy || uninstalling) && <StateDot state="ongoing" size={14} />}
            {status.mode === 'local' && status.canSwitchToLocal && fullMemberList && (
              <Button
                variant="outline"
                size="sm"
                className="dsh-atlas-dev-promote"
                data-atlas-dev-promote={status.packageName}
                disabled={busy || !canSwitch}
                onClick={() => onAction({ action: 'switch', packageName: status.packageName, mode: 'local' })}
              >
                {t(status.overlayStale && !status.members.some(m => m.mode !== 'local') ? 'rebuildLocalOverlay' : 'switchAllToLocal')}
              </Button>
            )}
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

        {canExpand && isExpanded && (
          <div
            id={membersBodyId}
            className="dsh-atlas-dev-members-body"
            data-atlas-dev-members-body={status.packageName}
          >
            <MemberLocalDevList
              status={status}
              bundleInfo={bundleInfo}
              hits={hit?.members}
              reasonLabel={reasonLabel}
              switches={switches}
              resolveText={resolveText}
              busy={busy}
              busyMemberName={busyMemberName}
              canSwitch={canSwitch}
              idPrefix={idPrefix}
              diagnostics={diagnostics}
              t={t}
              onAction={onAction}
            />
          </div>
        )}
      </li>
    )
  }

  function DevPanelContent({ useRemoteAccess, openPackage }: PanelProps) {
    const canSwitch = useCanSwitch(useRemoteAccess)
    const canRemove = useRemoteAccess('pluginManager/removeBundle')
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
    const [busyTarget, setBusyTarget] = useState<BusyTarget>()
    const [collectionsBusy, setCollectionsBusy] = useState(false)
    const [switchError, setSwitchError] = useState<{ readonly packageName: string; readonly code: LocalDevErrorCode; readonly detail?: string }>()
    const [tick, setTick] = useState(0)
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
      busy: sourceBusy || collectionsBusy,
      refresh: emitUpdate,
    })
    const busy = sourceBusy || collectionsBusy || switches.busy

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
      setBusyTarget({
        packageName: pkgName,
        ...(request.action === 'switch-member' ? { memberName: request.memberName } : {}),
      })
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
    const search = useBundleSearch(overview?.bundles, bundleMeta, canListPlugins ? plugins : undefined)
    const { result, visible, expandable, allExpanded } = search
    const reasonLabel = useReasonLabel(localeSnapshot().active, t)
    // A batch rebuild changes every source in a package, including members outside a search.
    const staleBundles = result ? [] : visible.filter(item => item.mode === 'local' && item.overlayStale && item.canSwitchToLocal)

    async function rebuildAllStale() {
      if (busy || !canSwitch || staleBundles.length === 0) return
      setSwitchError(undefined)
      try {
        for (const item of staleBundles) {
          setBusyTarget({ packageName: item.packageName })
          const response = await requestLocalDev<BundleLocalDevStatus>({
            action: 'switch',
            packageName: item.packageName,
            mode: 'local',
          })
          if (!response.ok) {
            setSwitchError({ packageName: item.packageName, code: response.error, detail: response.detail })
            return
          }
        }
      } finally {
        setBusyTarget(undefined)
        emitUpdate()
      }
    }

    const showWorkspaceHelp = !pathValid
      || Boolean(overview?.workspaceDirIssue)
      || workspaceDir.trim() === ''
      || pathDirty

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

    return (
      <>
        {switches.notice}
        {removal.notice}
        {diagSnap.records.length > 0 && (
          <RuntimeDiagnosticsList
            records={diagSnap.records}
            t={t}
            onOpenPackage={openPackage}
            onClear={() => diagnostics.acknowledgeAll()}
          />
        )}
        <section className="dsh-atlas-dev-workspace" aria-busy={saving}>
          <label className="dsh-atlas-dev-field-label" htmlFor={pathId}>{t('localWorkspaceDir')}</label>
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
          <p
            id={`${pathId}-help`}
            className={showWorkspaceHelp ? 'dsh-atlas-dev-status' : 'dsh-atlas-dev-sr-only'}
            data-error={!pathValid || overview?.workspaceDirIssue ? '' : undefined}
          >
            {!pathValid
              ? t('invalidWorkspaceDir')
              : overview?.workspaceDirIssue ?? t('localWorkspaceDirHelp')}
          </p>
          {settings.status !== 'loading' && !canEdit && <p className="dsh-atlas-dev-status">{t('writeDenied')}</p>}
          {justSaved && !pathDirty && <p className="dsh-atlas-dev-status" role="status">{t('localDevSaved')}</p>}
          {saveFailed && <p className="dsh-atlas-dev-status" data-error="" role="alert">{t('localDevApplyFailed')}</p>}
        </section>

        {!!overview?.bundles.length && <BundleSearch search={search} t={t} />}
        {inventoryRetry}
        {result && busyTarget && !result.matches.has(busyTarget.packageName) && (
          <p className="dsh-atlas-dev-status" role="status">{resolveTitle(busyTarget.packageName)} · {t('localDevWorking')}</p>
        )}
        {result && switchError && !result.matches.has(switchError.packageName) && (
          <p className="dsh-atlas-dev-status" role="alert" data-error="">
            {resolveTitle(switchError.packageName)} · {t(localDevErrorKey(switchError.code))}
            {switchError.detail ? ` (${switchError.detail})` : ''}
          </p>
        )}

        <div className="dsh-atlas-dev-heading-row">
          <h4 className="dsh-atlas-dev-heading" id={listId}>{t('installedBundles')}</h4>
          {expandable.length > 0 && (
            <Tooltip label={t(allExpanded ? 'collapseAll' : 'expandAll')} side="right" portal delayMs={300} focusDelayMs={300}>
              <Button
                variant="ghost"
                size="sm"
                className="dsh-atlas-dev-expand-all"
                data-atlas-dev-expand-all=""
                aria-label={t(allExpanded ? 'collapseAll' : 'expandAll')}
                icon={<ExpandAllIcon expanded={allExpanded} />}
                onClick={search.toggleAll}
              />
            </Tooltip>
          )}
          {staleBundles.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="dsh-atlas-dev-rebuild-all"
              data-atlas-dev-rebuild-all=""
              disabled={busy || !canSwitch}
              onClick={() => { void rebuildAllStale() }}
            >
              {t('rebuildAllStaleOverlays', { count: staleBundles.length })}
            </Button>
          )}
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
        ) : !overview?.bundles.length ? (
          <p className="dsh-atlas-dev-status">{t('emptyBundles')}</p>
        ) : (
          <ul className="dsh-atlas-dev-list" data-atlas-dev-bundles="" aria-labelledby={listId}>
            {visible.map((status, index) => (
              <BundleDevRow
                key={status.packageName}
                status={status}
                bundleInfo={bundleMeta.get(status.packageName)}
                hit={result?.matches.get(status.packageName)}
                reasonLabel={reasonLabel}
                switches={switches}
                title={resolveTitle(status.packageName)}
                idPrefix={`${listId}-b-${index}`}
                workspaceDirValid={overview?.workspaceDirValid ?? false}
                busy={busy}
                busyTarget={busyTarget}
                canSwitch={canSwitch}
                canRemove={canRemove}
                uninstalling={removal.pending === status.packageName}
                openPackage={openPackage}
                isExpanded={search.expanded(status.packageName)}
                onToggleExpand={expandable.includes(status.packageName) ? () => search.toggle(status.packageName) : undefined}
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
        <PluginsCollections
          t={t}
          resolveText={resolveText}
          bundleMeta={bundleMeta}
          switches={switches}
          inventoryRetry={inventoryRetry}
          canOperate={canSetBundles && canSetPlugins}
          disabled={sourceBusy || switches.busy}
          refreshToken={tick}
          onBusyChange={setCollectionsBusy}
          onChanged={emitUpdate}
        />
      </>
    )
  }

  function DevPanel({ useRemoteAccess, openPackage }: PanelProps) {
    useSyncExternalStore(subscribeLocale, localeSnapshot)
    const canList = useRemoteAccess('pluginManager/listBundles')
    return (
      <div className="dsh-atlas-dev-panel" data-atlas-dev-panel="">
        <style>{PANEL_CSS + PLUGIN_SWITCH_CSS}</style>
        {canList
          ? <DevPanelContent useRemoteAccess={useRemoteAccess} openPackage={openPackage ?? getBundleOpener()} />
          : <p className="dsh-atlas-dev-status">{t('readDenied')}</p>}
      </div>
    )
  }

  ctx.effect(() => ctx.locale.register(NS, LABELS), `${NS}: locale`)
  registerPluginTab(ctx, { id: ENTRY_ID, label: () => t('devTab'), title: () => t('devBundleTitle'), Panel: DevPanel })
  ctx.effect(() => {
    const stopDiagnostics = diagnostics.start()
    const syncBundlesCatalog = () => {
      if (typeof manager.listBundles !== 'function') return
      void listAllBundles(manager).then(result => {
        if (!disposed && result.ok && 'value' in result) {
          diagnostics.updateCatalog({ bundles: result.value })
        }
      }).catch(() => {})
    }
    syncBundlesCatalog()
    const refreshFromHost = () => {
      if (!disposed) {
        emitUpdate()
        diagnostics.refresh()
        syncBundlesCatalog()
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
    const shortcut = ctx.slots.registerFactory({ name: DEV_SHORTCUT_FACTORY, scope: 'root' }, ({ openPackage }: NavigationProps) => {
      useSyncExternalStore(subscribeLocale, localeSnapshot)
      const diagSnap = useSyncExternalStore(subscribeDiagnostics, diagnosticsSnapshot, diagnosticsSnapshot)
      const open = openPackage ?? getBundleOpener()
      if (!open) return null
      const issueTotal = diagSnap.hardFaultCount + diagSnap.warningCount
      return (
        <>
          <style>{SHORTCUT_CSS}</style>
          <Tooltip label={t('devBundleDescription')} side="top" portal delayMs={300} focusDelayMs={300}>
            <button
              type="button"
              className="dsh-atlas-dev-shortcut"
              data-atlas-dev-shortcut=""
              onClick={() => open(PACKAGE)}
            >
              <img src={devIcon} width={16} height={16} alt="" />
              <span className="dsh-atlas-dev-shortcut-title">{t('devBundleTitle')}</span>
              {issueTotal > 0 && <StateDot state="warning" size={8} />}
              <span className="dsh-atlas-dev-shortcut-open" aria-hidden="true"><OpenDetailsIcon /></span>
            </button>
          </Tooltip>
        </>
      )
    })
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
      }, ({ subject, t: slotT, useRemoteAccess }: DetailSwitchSlotProps & { t: DevPanelLocale }) => (
        <LocalDevDetailSection
          subject={subject}
          store={detailStore}
          diagnostics={diagnostics}
          t={slotT}
          canSwitch={useCanSwitch(useRemoteAccess)}
          manager={manager}
          resolveText={resolveText}
        />
      )),
    )

    return () => {
      disposed = true
      detailSection()
      detailBadge()
      detailAction()
      overlayPill()
      shortcut()
      panel()
      formChanged()
      reset()
      changed()
      stopDiagnostics()
    }
  }, `${NS}: detail panel`)
}
