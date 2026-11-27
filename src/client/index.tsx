import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remote-access/client'
import type { BundleInfo, ClientRemote } from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-connection/client'
import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type { PluginConfigViewProps, PluginDetailProps } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import {
  Button,
  IconRightUpOutlineRegular,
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
import { useEffect, useId, useState, useSyncExternalStore } from 'react'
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
import { LABELS, localDevErrorKey, type DevLabelKey } from './labels.js'
import { fetchLocalDevOverview, requestLocalDev } from './local-dev-api.js'
import { LocalDevBadge, LocalDevDetailSection, localTagText, MemberLocalDevList } from './local-dev-detail.js'
import { CSS } from './styles.js'

const NS = 'dsh-atlas-dev'
const CONFIG_SLOT = 'plugins.bundle.config'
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
type DetailBadgeSlotProps = PluginDetailProps
type DetailSectionSlotProps = PluginDetailProps & Pick<PropsRuntime<typeof DETAIL_SECTION_SLOT>, 'useRemoteAccess'>
type DevPanelLocale = PropsLocale<typeof NS>['t']

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    'dsh-atlas-dev': DevLabelKey
  }
}

export function apply(ctx: ClientContext): void {
  const manager = ctx.remote.pluginManager
  const form = ctx.configForms.get<LocalDevConfig>(ENTRY_ID)
  const subscribeForm = (listener: () => void) => form.subscribe(listener)
  const formSnapshot = () => form.getSnapshot()
  const updateListeners = new Set<() => void>()
  let disposed = false

  function emitUpdate(): void {
    for (const listener of updateListeners) listener()
  }

  function subscribeUpdates(listener: () => void): () => void {
    updateListeners.add(listener)
    return () => { updateListeners.delete(listener) }
  }

  const t = ctx.locale.bind(NS)
  const subscribeLocale = (listener: () => void) => ctx.locale.subscribe(listener)
  const localeSnapshot = () => ctx.locale.getSnapshot()
  const getPluginNavigation = () => (typeof ctx.get === 'function' ? ctx.get('pluginNavigation') : undefined)

  function BundleDevRow({
    status,
    title,
    busy,
    canSwitch,
    canNavigate,
    error,
    onAction,
  }: {
    readonly status: BundleLocalDevStatus
    readonly title: string
    readonly busy: boolean
    readonly canSwitch: boolean
    readonly canNavigate: boolean
    readonly error?: { readonly code: LocalDevErrorCode; readonly detail?: string }
    readonly onAction: (request: LocalDevRequest) => void
  }) {
    const canOpenBundle = status.installed && canNavigate
    return (
      <li
        className="dsh-atlas-dev-bundle-row"
        data-atlas-dev-bundle={status.packageName}
        data-local-dev-mode={status.mode}
      >
        <div className="dsh-atlas-dev-bundle-header">
          <div className="dsh-atlas-dev-bundle-copy">
            <div className="dsh-atlas-dev-bundle-title-row">
              <span className="dsh-atlas-dev-bundle-title">{title}</span>
              {status.mode === 'local' && (
                <span className="dsh-atlas-dev-tags">
                  <Tag tone="info" className="dsh-atlas-dev-tag">{localTagText(status, t)}</Tag>
                </span>
              )}
              {canOpenBundle && (
                <Tooltip label={t('openBundleDetails', { name: title })} side="top" portal delayMs={200}>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="dsh-atlas-dev-open"
                    data-atlas-dev-open={status.packageName}
                    aria-label={t('openBundleDetails', { name: title })}
                    icon={<IconRightUpOutlineRegular size={12} aria-hidden />}
                    onClick={() => { getPluginNavigation()?.openBundle(status.packageName) }}
                  />
                </Tooltip>
              )}
            </div>
            <div className="dsh-atlas-dev-bundle-meta">
              <code>{status.packageName}</code>
              {status.currentVersion ? ` · v${status.currentVersion}` : ''}
              {` · ${t(status.enabled ? 'enabled' : 'disabled')}`}
              {status.currentSource ? ` · ${status.currentSource}` : ''}
              {status.mode === 'npm' && status.localCheckoutIssue ? ` · ${status.localCheckoutIssue}` : ''}
            </div>
          </div>

          <div className="dsh-atlas-dev-actions">
            {status.mode === 'npm' ? (
              <Button
                variant="outline"
                size="sm"
                className="dsh-atlas-dev-btn"
                disabled={busy || !canSwitch || !status.canSwitchToLocal}
                onClick={() => onAction({ action: 'switch', packageName: status.packageName, mode: 'local' })}
              >
                {t('switchToLocal')}
              </Button>
            ) : (
              <>
                {status.canSwitchToLocal && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="dsh-atlas-dev-btn"
                    disabled={busy || !canSwitch}
                    onClick={() => onAction({ action: 'switch', packageName: status.packageName, mode: 'local' })}
                  >
                    {t('switchAllToLocal')}
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="dsh-atlas-dev-btn"
                  disabled={busy || !canSwitch || !status.canSwitchToNpm}
                  onClick={() => onAction({ action: 'switch', packageName: status.packageName, mode: 'npm' })}
                >
                  {t('switchToNpm')}
                </Button>
              </>
            )}
          </div>
        </div>

        {status.isAggregate && status.mode === 'local' && status.members.length > 0 && (
          <MemberLocalDevList
            status={status}
            busy={busy}
            canSwitch={canSwitch}
            t={t}
            onAction={onAction}
          />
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
    const [switching, setSwitching] = useState(false)
    const [switchError, setSwitchError] = useState<{ readonly packageName: string; readonly code: LocalDevErrorCode; readonly detail?: string }>()
    const [tick, setTick] = useState(0)
    const pathId = useId()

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
    const busy = saving || switching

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
      setSwitching(true)
      setSwitchError(undefined)
      try {
        const response = await requestLocalDev<BundleLocalDevStatus>(request)
        if (!response.ok) {
          const pkgName = 'packageName' in request ? request.packageName : PACKAGE
          setSwitchError({ packageName: pkgName, code: response.error, detail: response.detail })
        } else {
          emitUpdate()
        }
      } finally {
        setSwitching(false)
      }
    }

    const resolveTitle = (packageName: string): string => {
      const info = bundleMeta.get(packageName)
      return info?.meta?.title ? ctx.locale.resolveText(info.meta.title) : packageName
    }
    const canNavigate = typeof getPluginNavigation()?.openBundle === 'function'
    const allBundles = overview?.bundles ?? []
    const aggregateBundles = allBundles.filter(item => item.isAggregate)
    const standaloneBundles = allBundles.filter(item => !item.isAggregate)

    const renderGroup = (title: string, items: readonly BundleLocalDevStatus[], key: string) => {
      if (items.length === 0) return null
      return (
        <section key={key}>
          <h5 className="dsh-atlas-dev-group-title">{title}</h5>
          <ul className="dsh-atlas-dev-list" data-atlas-dev-group={key}>
            {items.map(status => (
              <BundleDevRow
                key={status.packageName}
                status={status}
                title={resolveTitle(status.packageName)}
                busy={busy}
                canSwitch={canSwitch}
                canNavigate={canNavigate}
                error={switchError?.packageName === status.packageName ? switchError : undefined}
                onAction={req => { void runAction(req) }}
              />
            ))}
          </ul>
        </section>
      )
    }

    return (
      <div className="dsh-atlas-dev-panel" data-atlas-dev-panel="">
        <h4 className="dsh-atlas-dev-head">{t('localDevTitle')}</h4>

        <section className="dsh-atlas-dev-workspace" aria-busy={busy}>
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
            {busy && <StateDot state="ongoing" size={14} />}
          </div>
          <p id={`${pathId}-help`} className="dsh-atlas-dev-status" data-error={!pathValid || overview?.workspaceDirIssue ? '' : undefined}>
            {!pathValid
              ? t('invalidWorkspaceDir')
              : overview?.workspaceDirIssue ?? t('localWorkspaceDirHelp')}
          </p>
          {settings.status !== 'loading' && !canEdit && <p className="dsh-atlas-dev-status">{t('writeDenied')}</p>}
          {justSaved && !pathDirty && <p className="dsh-atlas-dev-status" role="status">{t('localDevSaved')}</p>}
          {saveFailed && <p className="dsh-atlas-dev-status" data-error="" role="alert">{t('localDevApplyFailed')}</p>}
        </section>

        {switching && (
          <p className="dsh-atlas-dev-status" role="status">{t('localDevWorking')}</p>
        )}

        {loading && overview === undefined ? (
          <p className="dsh-atlas-dev-status" role="status">{t('loading')}</p>
        ) : loadError && overview === undefined ? (
          <div role="alert">
            <p className="dsh-atlas-dev-status" data-error="">{t('loadFailed')}</p>
            <Button variant="outline" size="sm" className="dsh-atlas-dev-btn" onClick={() => emitUpdate()}>
              {t('retry')}
            </Button>
          </div>
        ) : allBundles.length === 0 ? (
          <p className="dsh-atlas-dev-status">{t('emptyBundles')}</p>
        ) : (
          <div data-atlas-dev-bundles="">
            {renderGroup(t('standaloneBundles'), standaloneBundles, 'standalone')}
            {renderGroup(t('aggregateBundles'), aggregateBundles, 'aggregates')}
          </div>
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
    const panel = ctx.slots.inject(
      CONFIG_SLOT,
      () => ctx.slots.register({ name: CONFIG_SLOT, key: PACKAGE }, (props: PanelProps) => <DevPanel {...props} />),
    )
    const detailBadge = ctx.slots.inject(
      DETAIL_BADGE_SLOT,
      () => ctx.slots.register({
        name: DETAIL_BADGE_SLOT,
        id: PACKAGE,
        locale: NS,
      }, ({ subject, t: slotT }: DetailBadgeSlotProps & { t: DevPanelLocale }) => (
        <LocalDevBadge
          subject={subject}
          form={form}
          t={slotT}
          subscribeUpdates={subscribeUpdates}
        />
      )),
    )
    const detailSection = ctx.slots.inject(
      DETAIL_SECTION_SLOT,
      () => ctx.slots.register({
        name: DETAIL_SECTION_SLOT,
        id: PACKAGE,
        locale: NS,
      }, ({ subject, t: slotT, useRemoteAccess }: DetailSectionSlotProps & { t: DevPanelLocale }) => {
        const canInstall = useRemoteAccess('pluginManager/installBundle')
        const canRemove = useRemoteAccess('pluginManager/removeBundle')
        return (
          <LocalDevDetailSection
            subject={subject}
            form={form}
            t={slotT}
            canSwitch={canInstall && canRemove}
            subscribeUpdates={subscribeUpdates}
            notifyUpdate={emitUpdate}
          />
        )
      }),
    )

    return () => {
      disposed = true
      detailSection()
      detailBadge()
      panel()
      reset()
      changed()
    }
  }, `${NS}: detail panel`)
}
