import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remote-access/client'
import type { BundleInfo, ClientRemote } from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-connection/client'
import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type { PluginConfigViewProps, PluginDetailProps } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import {
  Button,
  Input,
  StateDot,
  Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-plugin-manager/remote'
import type {} from '@deepseek-ai/dsh-plugin-manager/types'
import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import devIcon from '../../icon.svg'
import {
  ENTRY_ID,
  normalizeWorkspaceDir,
  PACKAGE,
  type BundleLocalDevStatus,
  type LocalDevConfig,
  type LocalDevErrorCode,
  type LocalDevOverview,
  type LocalDevRequest,
} from '../lib/local-dev-types.js'
import { createDetailStore } from './detail-store.js'
import { LABELS, localDevErrorKey, type DevLabelKey } from './labels.js'
import { fetchLocalDevOverview, requestLocalDev } from './local-dev-api.js'
import {
  BundleRowIcon,
  ChevronArrow,
  CountPill,
  ExpandAllIcon,
  LocalDevBadge,
  LocalDevDetailAction,
  LocalDevDetailSection,
  MemberLocalDevList,
  OpenDetailsIcon,
  SourceSegmentedControl,
} from './local-dev-detail.js'
import { CSS, SHORTCUT_CSS } from './styles.js'

const NS = 'dsh-atlas-dev'
const DEV_SHORTCUT_FACTORY = 'dsh-atlas-dev.manager-shortcut'
const CONFIG_SLOT = 'plugins.bundle.config'
const DETAIL_ACTION_SLOT = 'plugins.detail.actions'
const DETAIL_BADGE_SLOT = 'plugins.detail.badge'
const DETAIL_SECTION_SLOT = 'plugins.detail.section'
export const inject = ['locale', 'slots', 'remote', 'remote.pluginManager', 'configForms']

type ClientContext = Pick<Context, 'effect' | 'on'> & Partial<Pick<Context, 'get'>> & {
  locale: LocaleRuntime
  slots: SlotRegistry
  remote: ClientRemote
  configForms: Context['configForms']
}
type PanelProps = PluginConfigViewProps & Pick<PropsRuntime<typeof CONFIG_SLOT>, 'useRemoteAccess'>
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
  const subscribeLocale = (listener: () => void) => ctx.locale.subscribe(listener)
  const localeSnapshot = () => ctx.locale.getSnapshot()
  const resolveText = (text: Parameters<LocaleRuntime['resolveText']>[0]) => ctx.locale.resolveText(text)
  const getPluginNavigation = () => (typeof ctx.get === 'function' ? ctx.get('pluginNavigation') : undefined)

  function BundleDevRow({
    status,
    bundleInfo,
    title,
    idPrefix,
    workspaceDirValid,
    busy,
    busyTarget,
    canSwitch,
    canNavigate,
    isExpanded,
    onToggleExpand,
    error,
    onAction,
  }: {
    readonly status: BundleLocalDevStatus
    readonly bundleInfo?: BundleInfo
    readonly title: string
    readonly idPrefix: string
    readonly workspaceDirValid: boolean
    readonly busy: boolean
    readonly busyTarget?: BusyTarget
    readonly canSwitch: boolean
    readonly canNavigate: boolean
    readonly isExpanded: boolean
    readonly onToggleExpand?: () => void
    readonly error?: { readonly code: LocalDevErrorCode; readonly detail?: string }
    readonly onAction: (request: LocalDevRequest) => void
  }) {
    const canOpenBundle = status.installed && canNavigate
    const canExpand = status.isAggregate && status.members.length > 0 && onToggleExpand !== undefined
    const membersBodyId = `${idPrefix}-members`
    const isRowBusy = busyTarget?.packageName === status.packageName
    const isBundleBusy = isRowBusy && busyTarget?.memberName === undefined
    const busyMemberName = isRowBusy ? busyTarget?.memberName : undefined

    return (
      <li
        className="dsh-atlas-dev-row"
        data-atlas-dev-bundle={status.packageName}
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
                  <ChevronArrow className="dsh-atlas-dev-chevron" />
                  <span>{title}</span>
                  <CountPill status={status} />
                </button>
              ) : (
                <span>{title}</span>
              )}
              {canOpenBundle && (
                <Tooltip label={t('openBundleDetails', { name: title })} side="top" portal delayMs={200}>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="dsh-atlas-dev-open"
                    data-atlas-dev-open={status.packageName}
                    aria-label={t('openBundleDetails', { name: title })}
                    icon={<OpenDetailsIcon />}
                    onClick={() => { getPluginNavigation()?.openBundle(status.packageName) }}
                  />
                </Tooltip>
              )}
            </div>
            {!status.enabled && (
              <p className="dsh-atlas-dev-status">{t('disabled')}</p>
            )}
            {status.mode === 'npm' && workspaceDirValid && !status.localCheckoutAvailable && (
              <p className="dsh-atlas-dev-status" title={status.localCheckoutIssue}>
                {t('localCheckoutUnavailable')}
              </p>
            )}
            {isRowBusy && (
              <p className="dsh-atlas-dev-status" role="status">{t('localDevWorking')}</p>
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
            {isBundleBusy && <StateDot state="ongoing" size={14} />}
            {status.mode === 'local' && status.canSwitchToLocal && (
              <Button
                variant="outline"
                size="sm"
                className="dsh-atlas-dev-promote"
                data-atlas-dev-promote={status.packageName}
                disabled={busy || !canSwitch}
                onClick={() => onAction({ action: 'switch', packageName: status.packageName, mode: 'local' })}
              >
                {t('switchAllToLocal')}
              </Button>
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
              resolveText={resolveText}
              busy={busy}
              busyMemberName={busyMemberName}
              canSwitch={canSwitch}
              idPrefix={idPrefix}
              t={t}
              onAction={onAction}
            />
          </div>
        )}
      </li>
    )
  }

  function DevPanelPage({ useRemoteAccess }: PanelProps) {
    const canList = useRemoteAccess('pluginManager/listBundles')
    const canInstall = useRemoteAccess('pluginManager/installBundle')
    const canRemove = useRemoteAccess('pluginManager/removeBundle')
    const settings = useSyncExternalStore(subscribeForm, formSnapshot, formSnapshot)
    useSyncExternalStore(subscribeLocale, localeSnapshot)

    const [draft, setDraft] = useState<string>()
    const [saving, setSaving] = useState(false)
    const [saveFailed, setSaveFailed] = useState(false)
    const [justSaved, setJustSaved] = useState(false)
    const [overview, setOverview] = useState<LocalDevOverview>()
    const [bundleMeta, setBundleMeta] = useState<ReadonlyMap<string, BundleInfo>>(() => new Map())
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState<{ readonly code: LocalDevErrorCode; readonly detail?: string }>()
    const [busyTarget, setBusyTarget] = useState<BusyTarget>()
    const [switchError, setSwitchError] = useState<{ readonly packageName: string; readonly code: LocalDevErrorCode; readonly detail?: string }>()
    const [expandedBundles, setExpandedBundles] = useState<Readonly<Record<string, true>>>({})
    const [tick, setTick] = useState(0)
    const pathId = useId()
    const listId = useId()

    useEffect(() => subscribeUpdates(() => setTick(n => n + 1)), [])

    useEffect(() => {
      if (!canList) return
      const controller = new AbortController()
      setLoading(true)
      void Promise.all([
        fetchLocalDevOverview(controller.signal),
        manager.listBundles().catch(() => ({ ok: false as const })),
      ]).then(([overviewRes, listRes]) => {
        if (controller.signal.aborted) return
        if (overviewRes.ok) {
          setOverview(overviewRes.value)
          setLoadError(undefined)
        } else {
          setLoadError({ code: overviewRes.error, detail: overviewRes.detail })
        }
        if (listRes.ok && 'value' in listRes) {
          setBundleMeta(new Map(listRes.value.map(item => [item.name, item])))
        }
        setLoading(false)
      })
      return () => controller.abort()
    }, [canList, settings.value?.localWorkspaceDir, tick])

    if (!canList) return <p className="dsh-atlas-dev-status">{t('readDenied')}</p>

    const workspaceDir = draft ?? settings.value?.localWorkspaceDir ?? ''
    const pathValid = workspaceDir.trim() === '' || normalizeWorkspaceDir(workspaceDir) !== undefined
    const pathDirty = settings.status === 'ready' && workspaceDir.trim() !== (settings.value?.localWorkspaceDir ?? '')
    const canEdit = settings.status === 'ready' && settings.writable
    const canSwitch = canInstall && canRemove
    const busy = saving || busyTarget !== undefined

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
    const canNavigate = typeof getPluginNavigation()?.openBundle === 'function'
    const allBundles = overview?.bundles ?? []
    const expandablePackages = allBundles
      .filter(item => item.isAggregate && item.members.length > 0)
      .map(item => item.packageName)
    const allExpanded = expandablePackages.length > 0 && expandablePackages.every(pkg => Boolean(expandedBundles[pkg]))

    const toggleExpanded = (packageName: string) => {
      setExpandedBundles(prev => {
        const next = { ...prev }
        if (next[packageName]) delete next[packageName]
        else next[packageName] = true
        return next
      })
    }

    const toggleExpandAll = () => {
      if (expandablePackages.length === 0) return
      if (allExpanded) {
        setExpandedBundles({})
        return
      }
      const next: Record<string, true> = {}
      for (const pkg of expandablePackages) next[pkg] = true
      setExpandedBundles(next)
    }

    const showWorkspaceHelp = !pathValid
      || Boolean(overview?.workspaceDirIssue)
      || workspaceDir.trim() === ''
      || pathDirty

    return (
      <div className="dsh-atlas-dev-panel" data-atlas-dev-panel="">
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

        <div className="dsh-atlas-dev-heading-row">
          <h4 className="dsh-atlas-dev-heading" id={listId}>{t('installedBundles')}</h4>
          {expandablePackages.length > 0 && (
            <Tooltip label={t(allExpanded ? 'collapseAll' : 'expandAll')} side="right" portal delayMs={300} focusDelayMs={300}>
              <Button
                variant="ghost"
                size="sm"
                className="dsh-atlas-dev-expand-all"
                data-atlas-dev-expand-all=""
                aria-label={t(allExpanded ? 'collapseAll' : 'expandAll')}
                icon={<ExpandAllIcon expanded={allExpanded} />}
                onClick={toggleExpandAll}
              />
            </Tooltip>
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
        ) : allBundles.length === 0 ? (
          <p className="dsh-atlas-dev-status">{t('emptyBundles')}</p>
        ) : (
          <ul className="dsh-atlas-dev-list" data-atlas-dev-bundles="" aria-labelledby={listId}>
            {allBundles.map((status, index) => (
              <BundleDevRow
                key={status.packageName}
                status={status}
                bundleInfo={bundleMeta.get(status.packageName)}
                title={resolveTitle(status.packageName)}
                idPrefix={`${listId}-b-${index}`}
                workspaceDirValid={overview?.workspaceDirValid ?? false}
                busy={busy}
                busyTarget={busyTarget}
                canSwitch={canSwitch}
                canNavigate={canNavigate}
                isExpanded={status.isAggregate && status.members.length > 0 && Boolean(expandedBundles[status.packageName])}
                onToggleExpand={status.isAggregate && status.members.length > 0 ? () => toggleExpanded(status.packageName) : undefined}
                error={switchError?.packageName === status.packageName ? switchError : undefined}
                onAction={req => { void runAction(req) }}
              />
            ))}
          </ul>
        )}
      </div>
    )
  }

  function DevPanel(props: PanelProps) {
    if (props.view !== 'page') return null
    return (
      <>
        <style>{CSS}</style>
        <DevPanelPage {...props} />
      </>
    )
  }

  ctx.effect(() => ctx.locale.register(NS, LABELS), `${NS}: locale`)
  ctx.effect(() => {
    const refreshFromHost = () => {
      if (!disposed) emitUpdate()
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
      () => ctx.slots.register({ name: CONFIG_SLOT, key: PACKAGE }, (props: PanelProps) => <DevPanel {...props} />),
    )
    const shortcut = ctx.slots.registerFactory({ name: DEV_SHORTCUT_FACTORY, scope: 'root' }, () => {
      useSyncExternalStore(subscribeLocale, localeSnapshot)
      const id = useId()
      const navigation = getPluginNavigation()
      if (typeof navigation?.openBundle !== 'function') return null
      return (
        <>
          <style>{SHORTCUT_CSS}</style>
          <button
            type="button"
            className="dsh-atlas-dev-shortcut"
            data-atlas-dev-shortcut=""
            aria-labelledby={`${id}-title`}
            aria-describedby={`${id}-description`}
            onClick={() => navigation.openBundle(PACKAGE)}
          >
            <span className="dsh-atlas-dev-shortcut-icon" aria-hidden="true">
              <img src={devIcon} width={24} height={24} alt="" />
            </span>
            <span className="dsh-atlas-dev-shortcut-copy">
              <span id={`${id}-title`} className="dsh-atlas-dev-shortcut-title">{t('devBundleTitle')}</span>
              <span id={`${id}-description`} className="dsh-atlas-dev-shortcut-description">
                {t('devBundleDescription')}
              </span>
            </span>
            <span className="dsh-atlas-dev-shortcut-open" aria-hidden="true"><OpenDetailsIcon /></span>
          </button>
        </>
      )
    })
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
      shortcut()
      panel()
      formChanged()
      reset()
      changed()
    }
  }, `${NS}: detail panel`)
}
