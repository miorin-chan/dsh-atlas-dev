import type { BundleInfo, ClientRemote } from '@deepseek-ai/dsh-api-remotes/client'
import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type { PluginDetailProps } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import {
  Button,
  IconChevronRightOutlineRegular,
  IconChevronsUpDownOutlineMedium,
  IconRightUpOutlineRegular,
  PluginArtworkDefault,
  PluginArtworkSubagent,
  SegmentedControl,
  StateDot,
  Tag,
  Tooltip,
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useCallback, useEffect, useId, useState, useSyncExternalStore } from 'react'
import { memberRows, type MemberMatch } from '../lib/bundle-search.js'
import {
  PACKAGE,
  type BundleLocalDevStatus,
  type MemberLocalStatus,
  type SourceMode,
} from '../lib/local-dev-types.js'
import { describeMatch } from '../lib/search-match.js'
import type { DetailStore, SwitchRequest } from './detail-store.js'
import { localDevErrorKey } from './labels.js'
import type { PluginSwitches } from './plugin-switches.js'
import type {
  RuntimeDiagnosticsSnapshot,
  RuntimeDiagnosticsStore,
  SlotFaultKind,
  SlotFaultRecord,
} from './runtime-diagnostics.js'
import { marked, MatchReasons, type ReasonLabel } from './search-evidence.js'
import { ACTION_CSS, BADGE_CSS, DETAIL_SECTION_CSS, OVERLAY_PILL_CSS } from './styles.js'

export type TranslateFn = PropsLocale<'dsh-atlas-dev'>['t']
export type ResolveTextFn = LocaleRuntime['resolveText']
type LocalizedText = Parameters<ResolveTextFn>[0]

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

interface LocalDevDetailProps extends LocalDevActionProps {
  readonly manager?: Pick<ClientRemote['pluginManager'], 'listBundles'>
  readonly resolveText?: ResolveTextFn
}

type SubjectTarget =
  | { readonly kind: 'bundle'; readonly packageName: string }
  | { readonly kind: 'row'; readonly packageName: string; readonly moduleName: string }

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

function subjectTarget(subject: PluginDetailProps['subject']): SubjectTarget | undefined {
  if (subject.kind === 'bundle') {
    if (!subject.pkg.installed || subject.pkg.official || subject.pkg.name === PACKAGE) return undefined
    return { kind: 'bundle', packageName: subject.pkg.name }
  }
  if (subject.kind === 'row') {
    if (!subject.pkg.installed || subject.pkg.official || subject.pkg.name === PACKAGE) return undefined
    return { kind: 'row', packageName: subject.pkg.name, moduleName: subject.row.moduleName }
  }
  return undefined
}

function packageNameOf(specifier: string): string {
  const parts = specifier.split('/')
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
}

function matchMember(members: readonly MemberLocalStatus[], moduleName: string): MemberLocalStatus | undefined {
  return members.find(m => m.name === moduleName || moduleName.startsWith(`${m.name}/`))
}

function resolveDisplayText(text: LocalizedText | undefined, resolveText?: ResolveTextFn): string | undefined {
  if (text === undefined) return undefined
  if (resolveText) {
    const resolved = resolveText(text)
    if (resolved !== '') return resolved
  }
  if (typeof text === 'string') return text === '' ? undefined : text
  if (typeof text.en === 'string' && text.en !== '') return text.en
  return undefined
}

function resolveMemberDisplay(
  bundleInfo: BundleInfo | undefined,
  memberName: string,
  resolveText?: ResolveTextFn,
  matchedRow?: MemberMatch['row'],
) {
  const rows = memberRows(bundleInfo, memberName)
  const titledRow = matchedRow ?? rows.find(row => resolveDisplayText(row.meta?.title, resolveText))
  const iconRow = matchedRow ?? rows.find(row => row.meta?.icon)
  return {
    title: resolveDisplayText(titledRow?.meta?.title, resolveText) ?? memberName,
    // One source checkout can provide several independent patch rows.
    rowId: rows.length === 1 ? rows[0].rowId : undefined,
    matchedId: rows.length > 1 ? matchedRow?.rowId : undefined,
    ...(typeof iconRow?.meta?.icon === 'string' && iconRow.meta.icon !== '' ? { icon: iconRow.meta.icon } : {}),
  }
}

export function localTagText(status: BundleLocalDevStatus, t: TranslateFn): string {
  if (status.isAggregate && status.members.length > 0) {
    const localCount = status.members.filter(m => m.mode === 'local').length
    if (localCount < status.members.length) {
      return `${t('localSourceTag')} (${localCount}/${status.members.length})`
    }
  }
  return t('localSourceTag')
}

export function memberCountLabel(status: BundleLocalDevStatus): { readonly text: string; readonly partial: boolean } {
  const total = status.members.length
  if (status.mode === 'local' && total > 0) {
    const localCount = status.members.filter(m => m.mode === 'local').length
    if (localCount < total) {
      return { text: `${localCount}/${total}`, partial: true }
    }
  }
  return { text: String(total), partial: false }
}

export function CountPill({ status }: { readonly status: BundleLocalDevStatus }) {
  const { text, partial } = memberCountLabel(status)
  return (
    <span className="dsh-atlas-dev-count" data-partial={partial ? '' : undefined}>
      {text}
    </span>
  )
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

export function ChevronArrow({ className }: { readonly className: string }) {
  return <IconChevronRightOutlineRegular size={12} className={className} aria-hidden />
}

function CollapseAllIcon() {
  // Inward chevron mirror of IconChevronsUpDownOutlineMedium in @deepseek-ai/dsh-client-ui-primitives@0.2.2-rc.5.
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m5.1 3.5 2.9 2.9 2.9-2.9" />
      <path d="m5.1 12.5 2.9-2.9 2.9 2.9" />
    </svg>
  )
}

export function ExpandAllIcon({ expanded }: { readonly expanded: boolean }) {
  return expanded ? <CollapseAllIcon /> : <IconChevronsUpDownOutlineMedium size={14} aria-hidden />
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
  compact,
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
  readonly compact?: boolean
  readonly t: TranslateFn
  readonly onChange: (next: SourceMode) => void
}) {
  return (
    <SegmentedControl<SourceMode>
      id={id}
      value={value}
      label={label}
      disabled={disabled}
      className={compact ? 'dsh-atlas-dev-source-sm' : undefined}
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

export function MemberLocalDevList({
  status,
  bundleInfo,
  hits,
  reasonLabel,
  switches,
  resolveText,
  busy,
  busyMemberName,
  canSwitch,
  idPrefix,
  diagnostics,
  t,
  onAction,
}: {
  readonly status: BundleLocalDevStatus
  readonly bundleInfo?: BundleInfo
  readonly hits?: ReadonlyMap<string, MemberMatch>
  readonly reasonLabel?: ReasonLabel
  readonly switches?: PluginSwitches
  readonly resolveText?: ResolveTextFn
  readonly busy: boolean
  readonly busyMemberName?: string
  readonly canSwitch: boolean
  readonly idPrefix: string
  readonly diagnostics?: RuntimeDiagnosticsStore
  readonly t: TranslateFn
  readonly onAction: (request: SwitchRequest) => void
}) {
  useDiagnostics(diagnostics)
  return (
    <>
      <ul className="dsh-atlas-dev-member-list">
        {status.members.map((member, index) => {
          const hit = hits?.get(member.name)
          if (hits?.size && !hit) return null
          const display = resolveMemberDisplay(bundleInfo, member.name, resolveText, hit?.row)
          const match = hit && describeMatch(hit, display.title, display.matchedId)
          const toggle = display.rowId && member.name !== PACKAGE ? switches?.row(bundleInfo, display.rowId, display.title) : null
          const memberFaults = diagnostics
            ? diagnostics.forTarget({ packageName: status.packageName, memberName: member.name })
            : []
          return (
            <li
              key={member.name}
              className="dsh-atlas-dev-member-row"
              data-local-dev-member={member.name}
              data-local-dev-member-mode={member.mode}
            >
              <div className="dsh-atlas-dev-member-main">
                <span className="dsh-atlas-dev-member-icon" aria-hidden="true">
                  {display.icon
                    ? <img src={display.icon} width={15} height={15} alt="" />
                    : <PluginArtworkSubagent size={15} />}
                </span>
                <div className="dsh-atlas-dev-member-copy">
                  <div className="dsh-atlas-dev-member-title">
                    <span>{marked(display.title, match?.title)}</span>
                    {memberFaults.length > 0 && (
                      <>
                        {' '}
                        <Tag tone="warning" className="dsh-atlas-dev-tag">
                          {t('diagnosticsBadgeCount', { count: memberFaults.length })}
                        </Tag>
                      </>
                    )}
                  </div>
                  {display.matchedId && <span className="dsh-search-reason">{marked(display.matchedId, match?.description)}</span>}
                  {match && reasonLabel && <MatchReasons reasons={match.reasons} label={reasonLabel} />}
                  {!member.available && (
                    <p className="dsh-atlas-dev-status" title={member.issue}>
                      {t('memberUnavailable')}
                    </p>
                  )}
                </div>
                {(status.mode === 'local' || toggle != null) && (
                  <div className="dsh-atlas-dev-member-control">
                    {busyMemberName === member.name && <StateDot state="ongoing" size={14} />}
                    {status.mode === 'local' && (
                      <SourceSegmentedControl
                        compact
                        id={`${idPrefix}-m-${index}`}
                        value={member.mode}
                        label={t('sourceControlLabel', { name: display.title })}
                        disabled={busy || !canSwitch}
                        npmDisabled={member.mode === 'local' && !member.canSwitchToNpm}
                        localDisabled={member.mode === 'npm' && !member.canSwitchToLocal}
                        localTitle={member.mode === 'npm' ? member.issue : undefined}
                        t={t}
                        onChange={next => onAction({
                          action: 'switch-member',
                          packageName: status.packageName,
                          memberName: member.name,
                          mode: next,
                        })}
                      />
                    )}
                    {toggle}
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ul>
      {status.mode === 'npm' && (
        <p className="dsh-atlas-dev-status dsh-atlas-dev-member-hint">{t('parentNpmHint')}</p>
      )}
    </>
  )
}

function useDetail(store: DetailStore, packageName: string | undefined) {
  const subscribe = useCallback((listener: () => void) => store.subscribe(packageName, listener), [store, packageName])
  const getSnapshot = useCallback(() => store.getSnapshot(packageName), [store, packageName])
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

export function LocalDevBadge({ subject, store, diagnostics, t }: LocalDevBadgeProps) {
  const target = subjectTarget(subject)
  const diagTarget = diagnosticSubject(subject)
  const { status } = useDetail(store, target?.packageName)
  useDiagnostics(diagnostics)
  useEffect(() => {
    if (status !== undefined) diagnostics?.updateCatalog({ bundleStatus: status })
  }, [diagnostics, status])
  const faults = diagnostics && diagTarget
    ? diagnostics.forTarget(diagTarget)
    : []

  let localTag: string | undefined
  let badgeKey = diagTarget?.memberName ?? diagTarget?.packageName ?? ''
  if (target !== undefined && status !== undefined && status.mode === 'local') {
    if (target.kind === 'row') {
      const member = matchMember(status.members, target.moduleName)
      if (member?.mode === 'local') {
        localTag = t('localSourceTag')
        badgeKey = member.name
      }
    } else {
      localTag = localTagText(status, t)
      badgeKey = status.packageName
    }
  }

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
  const target = subjectTarget(subject)
  const { status, workingMember } = useDetail(store, target?.packageName)
  const id = useId()
  if (target === undefined || !status?.manageable) return null

  const member = target.kind === 'row' ? matchMember(status.members, target.moduleName) : undefined
  if (target.kind === 'row' && member === undefined) return null

  const working = workingMember !== undefined
  const source = member ?? status
  let localTitle: string | undefined
  if (source.mode === 'npm' && !source.canSwitchToLocal) {
    localTitle = member === undefined
      ? status.localCheckoutIssue ?? t('localCheckoutUnavailable')
      : status.mode === 'npm' ? t('parentNpmHint') : member.issue
  }

  return (
    <div className="dsh-atlas-dev-control" data-atlas-dev-detail-source={member?.name ?? status.packageName}>
      <style>{ACTION_CSS}</style>
      {working && <StateDot state="ongoing" size={14} />}
      {target.kind === 'bundle' && status.mode === 'local' && status.overlayStale && status.canSwitchToLocal && (
        <Button
          variant="outline"
          size="sm"
          className="dsh-atlas-dev-promote"
          data-atlas-dev-detail-rebuild={status.packageName}
          disabled={working || !canSwitch}
          onClick={() => {
            void store.switchSource({ action: 'switch', packageName: target.packageName, mode: 'local' })
          }}
        >
          {t('rebuildLocalOverlay')}
        </Button>
      )}
      <SourceSegmentedControl
        id={id}
        value={source.mode}
        label={t('localSourceLabel')}
        disabled={working || !canSwitch}
        npmDisabled={source.mode === 'local' && !source.canSwitchToNpm}
        localDisabled={source.mode === 'npm' && !source.canSwitchToLocal}
        localTitle={localTitle}
        t={t}
        onChange={mode => {
          const packageName = target.packageName
          void store.switchSource(member === undefined
            ? { action: 'switch', packageName, mode }
            : { action: 'switch-member', packageName, memberName: member.name, mode })
        }}
      />
    </div>
  )
}

export function LocalDevDetailSection({ subject, store, diagnostics, t, canSwitch, manager, resolveText }: LocalDevDetailProps) {
  const target = subjectTarget(subject)
  const diagTarget = diagnosticSubject(subject)
  const packageName = target?.packageName
  const { status, workingMember, inspectError, switchError, restartRequired } = useDetail(store, packageName)
  useDiagnostics(diagnostics)
  useEffect(() => {
    if (status !== undefined) diagnostics?.updateCatalog({ bundleStatus: status })
  }, [diagnostics, status])
  const [bundleInfo, setBundleInfo] = useState<BundleInfo>()
  const sectionId = useId()
  const showMembers = target?.kind === 'bundle' && status?.manageable && status.members.length > 0

  useEffect(() => {
    if (!showMembers || typeof manager?.listBundles !== 'function') return
    let active = true
    void listAllBundles(manager).then(result => {
      if (active && result.ok) setBundleInfo(result.value.find(item => item.name === packageName))
    }).catch(() => {})
    return () => { active = false }
  }, [showMembers, packageName, manager, status?.currentSource, status?.currentVersion])

  const faults = diagnostics && diagTarget
    ? diagnostics.forTarget(diagTarget)
    : []

  const member = target?.kind === 'row' && status !== undefined ? matchMember(status.members, target.moduleName) : undefined
  const manageableVisible = target !== undefined
    && !(status?.manageable === false && switchError === undefined)
    && !(target.kind === 'row' && status !== undefined && member === undefined)

  const working = manageableVisible && workingMember !== undefined
  const error = manageableVisible ? (switchError ?? inspectError) : undefined
  const missingCheckout = manageableVisible && target.kind === 'bundle' && status?.mode === 'npm' && !status.localCheckoutAvailable
  const staleOverlay = manageableVisible && target.kind === 'bundle' && Boolean(status?.overlayStale)
  const promote = manageableVisible && target.kind === 'bundle' && status?.mode === 'local' && status.canSwitchToLocal
  const parentNpm = manageableVisible && member !== undefined && status?.mode === 'npm'
  const missingMember = manageableVisible && member !== undefined && !member.available && !parentNpm
  const hasSourceBody = Boolean(
    (manageableVisible && showMembers) || promote || staleOverlay || parentNpm || missingMember || missingCheckout || working || restartRequired || error,
  )
  if (!hasSourceBody && faults.length === 0) return null

  return (
    <section className="dsh-atlas-dev-detail" data-atlas-local-dev-section={member?.name ?? diagTarget?.memberName ?? diagTarget?.packageName}>
      <style>{DETAIL_SECTION_CSS}</style>
      {faults.length > 0 && (
        <RuntimeDiagnosticsList
          inline
          records={faults}
          t={t}
          onClear={diagnostics && diagTarget ? () => diagnostics.acknowledgeTarget(diagTarget) : undefined}
        />
      )}
      {hasSourceBody && target !== undefined && (
        <>
          <div className="dsh-atlas-dev-detail-head">
            <h4>{t('localDevTitle')}</h4>
            {promote && (
              <Button
                variant="outline"
                size="sm"
                className="dsh-atlas-dev-promote"
                data-atlas-dev-promote={target.packageName}
                disabled={working || !canSwitch}
                onClick={() => { void store.switchSource({ action: 'switch', packageName: target.packageName, mode: 'local' }) }}
              >
                {t(status?.overlayStale && !status.members.some(m => m.mode !== 'local') ? 'rebuildLocalOverlay' : 'switchAllToLocal')}
              </Button>
            )}
          </div>
          {staleOverlay && <p className="dsh-atlas-dev-status" data-stale="">{t('overlayStaleHint')}</p>}
          {missingCheckout && <p className="dsh-atlas-dev-status" title={status.localCheckoutIssue}>{t('localCheckoutUnavailable')}</p>}
          {parentNpm && <p className="dsh-atlas-dev-status">{t('parentNpmHint')}</p>}
          {missingMember && <p className="dsh-atlas-dev-status" title={member.issue}>{t('memberUnavailable')}</p>}
          {showMembers && status !== undefined && (
            <div className="dsh-atlas-dev-detail-members">
              <div className="dsh-atlas-dev-detail-members-head">
                <span>{t('membersSectionTitle')}</span>
                <CountPill status={status} />
              </div>
              <div className="dsh-atlas-dev-members-body" data-atlas-dev-members-body={target.packageName}>
                <MemberLocalDevList
                  status={status}
                  bundleInfo={bundleInfo?.name === target.packageName ? bundleInfo : undefined}
                  resolveText={resolveText}
                  busy={working}
                  busyMemberName={typeof workingMember === 'string' ? workingMember : undefined}
                  canSwitch={canSwitch}
                  idPrefix={sectionId}
                  diagnostics={diagnostics}
                  t={t}
                  onAction={req => { void store.switchSource(req) }}
                />
              </div>
            </div>
          )}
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
