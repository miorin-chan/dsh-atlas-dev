import type { ClientRemote } from '@deepseek-ai/dsh-api-remotes/client'
import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type { PluginDetailProps } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import {
  Button,
  IconRightUpOutlineRegular,
  PluginArtworkDefault,
  SegmentedControl,
  StateDot,
  Tag,
  Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useCallback, useEffect, useId, useSyncExternalStore } from 'react'
import {
  PACKAGE,
  type SourceMode,
} from '../lib/local-dev-types.js'
import type { DetailStore } from './detail-store.js'
import { localDevErrorKey } from './labels.js'
import type {
  RuntimeDiagnosticsSnapshot,
  RuntimeDiagnosticsStore,
  SlotFaultKind,
  SlotFaultRecord,
} from './runtime-diagnostics.js'
import { ACTION_CSS, BADGE_CSS, DETAIL_SECTION_CSS, OVERLAY_PILL_CSS } from './styles.js'

export type TranslateFn = PropsLocale<'dsh-atlas-dev'>['t']
export type ResolveTextFn = LocaleRuntime['resolveText']

/**
 * Call Client `pluginManager.listBundles({})` for DSH 0.3.0+ strict positional arity,
 * falling back to 0 arguments when running on legacy DSH 0.2.2/0.2.3 gateways.
 */
export async function listAllBundles(
  manager: Pick<ClientRemote['pluginManager'], 'listBundles'>,
): ReturnType<ClientRemote['pluginManager']['listBundles']> {
  try {
    return await manager.listBundles({})
  } catch (error) {
    if (error instanceof Error && /expected 0 argument/.test(error.message)) {
      return await (manager.listBundles as () => ReturnType<ClientRemote['pluginManager']['listBundles']>)()
    }
    throw error
  }
}

interface LocalDevBadgeProps extends PluginDetailProps {
  readonly store: DetailStore
  readonly diagnostics?: RuntimeDiagnosticsStore
  readonly t: TranslateFn
}

interface LocalDevActionProps extends LocalDevBadgeProps {
  readonly canSwitch: boolean
}

function diagnosticSubject(subject: PluginDetailProps['subject']): { readonly packageName: string; readonly memberName?: string } | undefined {
  if (subject.kind === 'bundle') {
    return { packageName: subject.pkg.name }
  }
  if (subject.kind === 'row') {
    return { packageName: subject.pkg.name, memberName: packageNameOf(subject.row.moduleName) }
  }
  return undefined
}

function useDiagnostics(diagnostics: RuntimeDiagnosticsStore | undefined): RuntimeDiagnosticsSnapshot | undefined {
  const subscribe = useCallback((listener: () => void) => (diagnostics ? diagnostics.subscribe(listener) : () => {}), [diagnostics])
  const getSnapshot = useCallback(() => diagnostics?.getSnapshot(), [diagnostics])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function faultKindLabel(kind: SlotFaultKind, t: TranslateFn): string {
  if (kind === 'slot-retired') return t('diagnosticsRetiredTag')
  if (kind === 'slot-crash') return t('diagnosticsCrashTag')
  if (kind === 'module-error') return t('diagnosticsModuleErrorTag')
  return t('diagnosticsLongFrameTag')
}

export function faultSummaryText(record: SlotFaultRecord, t: TranslateFn): string {
  if (record.kind === 'long-frame' && record.maxDurationMs !== undefined) {
    return t('diagnosticsLongFrameSummary', { count: record.count, ms: record.maxDurationMs })
  }
  return record.message
}

export function RuntimeDiagnosticsList({
  records,
  t,
  onOpenPackage,
  inline,
  onClear,
}: {
  readonly records: readonly SlotFaultRecord[]
  readonly t: TranslateFn
  readonly onOpenPackage?: (packageName: string) => void
  readonly inline?: boolean
  readonly onClear?: () => void
}) {
  if (records.length === 0) return null
  return (
    <section
      className={inline ? 'dsh-atlas-dev-diag dsh-atlas-dev-diag-inline' : 'dsh-atlas-dev-diag'}
      data-atlas-dev-diagnostics=""
      role="status"
    >
      <div className="dsh-atlas-dev-diag-head">
        <h4 className="dsh-atlas-dev-diag-title">
          <StateDot state="warning" size={10} />
          <span>{t('diagnosticsTitle')}</span>
          <Tag tone="warning" className="dsh-atlas-dev-tag">{t('diagnosticsBadgeCount', { count: records.length })}</Tag>
        </h4>
        {onClear && (
          <Button
            variant="ghost"
            size="sm"
            data-atlas-dev-diagnostics-clear=""
            onClick={onClear}
          >
            {t('diagnosticsClear')}
          </Button>
        )}
      </div>
      <ul className="dsh-atlas-dev-diag-list">
        {records.map(record => (
          <li
            key={record.id}
            className="dsh-atlas-dev-diag-item"
            data-atlas-dev-fault-kind={record.kind}
            data-atlas-dev-fault-pkg={record.packageName}
            data-atlas-dev-fault-slot={record.slotKey}
          >
            <div className="dsh-atlas-dev-diag-meta">
              <Tag tone="warning" className="dsh-atlas-dev-tag">{faultKindLabel(record.kind, t)}</Tag>
              {record.displaySubject && (
                <span className="dsh-atlas-dev-diag-pkg">{record.displaySubject}</span>
              )}
              {record.bundleName && onOpenPackage && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="dsh-atlas-dev-open"
                  data-atlas-dev-fault-open={record.bundleName}
                  aria-label={t('openBundleDetails', { name: record.bundleName })}
                  icon={<OpenDetailsIcon />}
                  onClick={() => onOpenPackage(record.bundleName!)}
                />
              )}
              {record.slotKey && (
                <span className="dsh-atlas-dev-diag-slot">{t('diagnosticsSlotLabel', { slot: record.slotKey })}</span>
              )}
              {record.count > 1 && record.kind !== 'long-frame' && (
                <span className="dsh-atlas-dev-count">×{record.count}</span>
              )}
            </div>
            <p className="dsh-atlas-dev-diag-msg">{faultSummaryText(record, t)}</p>
            {record.stackLine && <code className="dsh-atlas-dev-diag-stack">{record.stackLine}</code>}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function RuntimeDiagnosticsPill({
  diagnostics,
  t,
  onOpenDevPanel,
}: {
  readonly diagnostics: RuntimeDiagnosticsStore
  readonly t: TranslateFn
  readonly onOpenDevPanel?: () => void
}) {
  const snap = useDiagnostics(diagnostics)
  if (!snap || !snap.showOverlayPill) return null

  const firstHard = snap.records.find(r => r.kind !== 'long-frame')
  const detailHint = firstHard
    ? [firstHard.displaySubject, firstHard.slotKey, firstHard.message].filter(Boolean).join(' · ')
    : t('diagnosticsOverlayTooltip')

  return (
    <>
      <style>{OVERLAY_PILL_CSS}</style>
      <div className="dsh-atlas-dev-pill-wrap" data-atlas-dev-diag-pill="" role="status">
        <Tooltip label={detailHint} side="top" portal delayMs={200}>
          <button
            type="button"
            className="dsh-atlas-dev-pill-main"
            data-atlas-dev-diag-pill-open=""
            onClick={() => { onOpenDevPanel?.() }}
          >
            <StateDot state="warning" size={10} />
            <span className="dsh-atlas-dev-pill-text">
              {t('diagnosticsOverlayLabel', { count: snap.hardFaultCount })}
            </span>
          </button>
        </Tooltip>
        <button
          type="button"
          className="dsh-atlas-dev-pill-dismiss"
          data-atlas-dev-diag-pill-dismiss=""
          aria-label={t('diagnosticsDismiss')}
          onClick={() => { diagnostics.dismissOverlay() }}
        >
          ×
        </button>
      </div>
    </>
  )
}

/** Only whole bundles have a source. A component row follows the bundle that contains it. */
function sourcePackage(subject: PluginDetailProps['subject']): string | undefined {
  if (subject.kind !== 'bundle' || !subject.pkg.installed || subject.pkg.official || subject.pkg.name === PACKAGE) return undefined
  return subject.pkg.name
}

function packageNameOf(specifier: string): string {
  const parts = specifier.split('/')
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
}

export function BundleRowIcon({
  src,
  size = 24,
  onPress,
}: {
  readonly src?: string
  readonly size?: number
  readonly onPress?: () => void
}) {
  const artwork = src
    ? <img src={src} width={size} height={size} alt="" />
    : <PluginArtworkDefault size={size} />
  if (!onPress) {
    return <span className="dsh-atlas-dev-icon" aria-hidden="true">{artwork}</span>
  }
  return (
    <button
      type="button"
      className="dsh-atlas-dev-icon dsh-atlas-dev-icon-btn"
      tabIndex={-1}
      aria-hidden="true"
      onClick={onPress}
    >
      {artwork}
    </button>
  )
}

export function OpenDetailsIcon() {
  return <IconRightUpOutlineRegular size={12} aria-hidden />
}

export function SourceSegmentedControl({
  id,
  value,
  label,
  disabled,
  npmDisabled,
  localDisabled,
  npmTitle,
  localTitle,
  t,
  onChange,
}: {
  readonly id: string
  readonly value: SourceMode
  readonly label: string
  readonly disabled: boolean
  readonly npmDisabled?: boolean
  readonly localDisabled?: boolean
  readonly npmTitle?: string
  readonly localTitle?: string
  readonly t: TranslateFn
  readonly onChange: (next: SourceMode) => void
}) {
  return (
    <SegmentedControl<SourceMode>
      id={id}
      value={value}
      label={label}
      disabled={disabled}
      options={[
        {
          value: 'npm',
          label: t('sourceNpm'),
          ...(npmDisabled ? { disabled: true } : {}),
          ...(npmTitle ? { title: npmTitle } : {}),
        },
        {
          value: 'local',
          label: t('localSourceTag'),
          ...(localDisabled ? { disabled: true } : {}),
          ...(localTitle ? { title: localTitle } : {}),
        },
      ]}
      onChange={next => {
        if (next !== value) onChange(next)
      }}
    />
  )
}

function useDetail(store: DetailStore, packageName: string | undefined) {
  const subscribe = useCallback((listener: () => void) => store.subscribe(packageName, listener), [store, packageName])
  const getSnapshot = useCallback(() => store.getSnapshot(packageName), [store, packageName])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function LocalDevBadge({ subject, store, diagnostics, t }: LocalDevBadgeProps) {
  const diagTarget = diagnosticSubject(subject)
  const { status } = useDetail(store, sourcePackage(subject))
  useDiagnostics(diagnostics)
  useEffect(() => {
    if (status !== undefined) diagnostics?.updateCatalog({ bundleStatus: status })
  }, [diagnostics, status])
  const faults = diagnostics && diagTarget
    ? diagnostics.forTarget(diagTarget)
    : []
  const localTag = status?.mode === 'local' ? t('localSourceTag') : undefined
  const badgeKey = diagTarget?.memberName ?? diagTarget?.packageName ?? ''

  if (localTag === undefined && faults.length === 0) return null

  return (
    <>
      <style>{BADGE_CSS}</style>
      <span className="dsh-atlas-dev-tags" data-atlas-local-badges={badgeKey}>
        {localTag !== undefined && (
          <Tag tone="info" className="dsh-atlas-dev-tag">{localTag}</Tag>
        )}
        {faults.length > 0 && (
          <Tag tone="warning" className="dsh-atlas-dev-tag" data-atlas-dev-diag-badge="">
            {faults.length === 1 ? faultKindLabel(faults[0].kind, t) : t('diagnosticsBadgeCount', { count: faults.length })}
          </Tag>
        )}
      </span>
    </>
  )
}

export function LocalDevDetailAction({ subject, store, t, canSwitch }: LocalDevActionProps) {
  const packageName = sourcePackage(subject)
  const { status, working = false } = useDetail(store, packageName)
  const id = useId()
  if (packageName === undefined || !status?.manageable) return null

  return (
    <div className="dsh-atlas-dev-control" data-atlas-dev-detail-source={packageName}>
      <style>{ACTION_CSS}</style>
      {working && <StateDot state="ongoing" size={14} />}
      <SourceSegmentedControl
        id={id}
        value={status.mode}
        label={t('localSourceLabel')}
        disabled={working || !canSwitch}
        npmDisabled={status.mode === 'local' && !status.canSwitchToNpm}
        localDisabled={status.mode === 'npm' && !status.canSwitchToLocal}
        localTitle={status.mode === 'npm' && !status.canSwitchToLocal
          ? status.localCheckoutIssue ?? t('localCheckoutUnavailable')
          : undefined}
        t={t}
        onChange={mode => { void store.switchSource({ action: 'switch', packageName, mode }) }}
      />
    </div>
  )
}

export function LocalDevDetailSection({ subject, store, diagnostics, t }: LocalDevBadgeProps) {
  const packageName = sourcePackage(subject)
  const diagTarget = diagnosticSubject(subject)
  const { status, working, inspectError, switchError, restartRequired } = useDetail(store, packageName)
  useDiagnostics(diagnostics)
  useEffect(() => {
    if (status !== undefined) diagnostics?.updateCatalog({ bundleStatus: status })
  }, [diagnostics, status])

  const faults = diagnostics && diagTarget
    ? diagnostics.forTarget(diagTarget)
    : []
  const visible = packageName !== undefined && !(status?.manageable === false && switchError === undefined)
  const error = switchError ?? inspectError
  const missingCheckout = status?.mode === 'npm' && !status.localCheckoutAvailable
  const hasSourceBody = visible && Boolean(missingCheckout || working || restartRequired || error)
  if (!hasSourceBody && faults.length === 0) return null

  return (
    <section className="dsh-atlas-dev-detail" data-atlas-local-dev-section={diagTarget?.memberName ?? diagTarget?.packageName}>
      <style>{DETAIL_SECTION_CSS}</style>
      {faults.length > 0 && (
        <RuntimeDiagnosticsList
          inline
          records={faults}
          t={t}
          onClear={diagnostics && diagTarget ? () => diagnostics.acknowledgeTarget(diagTarget) : undefined}
        />
      )}
      {hasSourceBody && (
        <>
          <div className="dsh-atlas-dev-detail-head">
            <h4>{t('localDevTitle')}</h4>
          </div>
          {missingCheckout && <p className="dsh-atlas-dev-status" title={status.localCheckoutIssue}>{t('localCheckoutUnavailable')}</p>}
          {working && <p className="dsh-atlas-dev-status" role="status">{t('localDevWorking')}</p>}
          {restartRequired && <p className="dsh-atlas-dev-status" role="status">{t('localDevRestart')}</p>}
          {error && (
            <div role="alert">
              <p className="dsh-atlas-dev-status" data-error="">{t(localDevErrorKey(error.error))}</p>
              {error.detail && <code className="dsh-atlas-dev-status">{error.detail}</code>}
            </div>
          )}
        </>
      )}
    </section>
  )
}
