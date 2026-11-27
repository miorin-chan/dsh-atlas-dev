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
} from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import {
  PACKAGE,
  type BundleLocalDevStatus,
  type LocalDevConfig,
  type LocalDevErrorCode,
  type LocalDevRequest,
  type MemberLocalStatus,
  type SourceMode,
} from '../lib/local-dev-types.js'
import { localDevErrorKey, type DevLabelKey } from './labels.js'
import { inspectBundleLocalDev, requestLocalDev } from './local-dev-api.js'
import { CSS } from './styles.js'

export type TranslateFn = PropsLocale<'dsh-atlas-dev'>['t']
export type ResolveTextFn = LocaleRuntime['resolveText']
type LocalizedText = Parameters<ResolveTextFn>[0]

export interface LocalDevFormStore {
  getSnapshot(): { status: string; value?: Partial<LocalDevConfig>; writable?: boolean; revision?: number }
  subscribe(listener: () => void): () => void
}

export interface LocalDevBadgeProps extends PluginDetailProps {
  readonly form: LocalDevFormStore
  readonly t: TranslateFn
  readonly subscribeUpdates: (listener: () => void) => () => void
}

export interface LocalDevDetailProps extends PluginDetailProps {
  readonly form: LocalDevFormStore
  readonly t: TranslateFn
  readonly canSwitch: boolean
  readonly manager?: Pick<ClientRemote['pluginManager'], 'listBundles'>
  readonly resolveText?: ResolveTextFn
  readonly subscribeUpdates: (listener: () => void) => () => void
  readonly notifyUpdate: () => void
}

type SubjectTarget =
  | { readonly kind: 'bundle'; readonly packageName: string }
  | { readonly kind: 'row'; readonly packageName: string; readonly moduleName: string }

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
): { readonly title: string; readonly icon?: string } {
  const rows = bundleInfo?.rows.filter(row => packageNameOf(row.moduleName) === memberName) ?? []
  const titledRow = rows.find(row => resolveDisplayText(row.meta?.title, resolveText) !== undefined) ?? rows[0]
  const iconRow = rows.find(row => typeof row.meta?.icon === 'string' && row.meta.icon !== '')
  return {
    title: resolveDisplayText(titledRow?.meta?.title, resolveText) ?? memberName,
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
  resolveText,
  busy,
  busyMemberName,
  canSwitch,
  idPrefix,
  t,
  onAction,
}: {
  readonly status: BundleLocalDevStatus
  readonly bundleInfo?: BundleInfo
  readonly resolveText?: ResolveTextFn
  readonly busy: boolean
  readonly busyMemberName?: string
  readonly canSwitch: boolean
  readonly idPrefix: string
  readonly t: TranslateFn
  readonly onAction: (request: LocalDevRequest) => void
}) {
  return (
    <>
      <ul className="dsh-atlas-dev-member-list">
        {status.members.map((member, index) => {
          const display = resolveMemberDisplay(bundleInfo, member.name, resolveText)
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
                  <div className="dsh-atlas-dev-member-title">{display.title}</div>
                  {!member.available && (
                    <p className="dsh-atlas-dev-status" title={member.issue}>
                      {t('memberUnavailable')}
                    </p>
                  )}
                </div>
                {status.mode === 'local' && (
                  <div className="dsh-atlas-dev-member-control">
                    {busyMemberName === member.name && <StateDot state="ongoing" size={14} />}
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

export function LocalDevBadge({ subject, form, t, subscribeUpdates }: LocalDevBadgeProps) {
  const configSnapshot = useSyncExternalStore(
    listener => form.subscribe(listener),
    () => form.getSnapshot(),
    () => form.getSnapshot(),
  )
  const workspaceDir = configSnapshot.value?.localWorkspaceDir ?? ''
  const target = subjectTarget(subject)
  const packageName = target?.packageName
  const [status, setStatus] = useState<BundleLocalDevStatus>()
  const [tick, setTick] = useState(0)

  useEffect(() => subscribeUpdates(() => setTick(n => n + 1)), [subscribeUpdates])

  useEffect(() => {
    if (packageName === undefined) {
      setStatus(undefined)
      return
    }
    const controller = new AbortController()
    void inspectBundleLocalDev(packageName, controller.signal).then(response => {
      if (!controller.signal.aborted && response.ok) setStatus(response.value)
    })
    return () => controller.abort()
  }, [workspaceDir, packageName, tick])

  if (target === undefined || status === undefined || status.mode !== 'local') return null

  if (target.kind === 'row') {
    const member = matchMember(status.members, target.moduleName)
    if (member?.mode !== 'local') return null
    return (
      <>
        <style>{CSS}</style>
        <span className="dsh-atlas-dev-tags" data-atlas-local-badges={member.name}>
          <Tag tone="info" className="dsh-atlas-dev-tag">{t('localSourceTag')}</Tag>
        </span>
      </>
    )
  }

  return (
    <>
      <style>{CSS}</style>
      <span className="dsh-atlas-dev-tags" data-atlas-local-badges={status.packageName}>
        <Tag tone="info" className="dsh-atlas-dev-tag">{localTagText(status, t)}</Tag>
      </span>
    </>
  )
}

export function LocalDevDetailSection({
  subject,
  form,
  t,
  canSwitch,
  manager,
  resolveText,
  subscribeUpdates,
  notifyUpdate,
}: LocalDevDetailProps) {
  const configSnapshot = useSyncExternalStore(
    listener => form.subscribe(listener),
    () => form.getSnapshot(),
    () => form.getSnapshot(),
  )
  const workspaceDir = configSnapshot.value?.localWorkspaceDir ?? ''
  const target = subjectTarget(subject)
  const packageName = target?.packageName
  const [status, setStatus] = useState<BundleLocalDevStatus>()
  const [bundleInfo, setBundleInfo] = useState<BundleInfo>()
  const [workingMember, setWorkingMember] = useState<string | null>()
  const [error, setError] = useState<{ code: LocalDevErrorCode; detail?: string }>()
  const [tick, setTick] = useState(0)
  const sectionId = useId()

  useEffect(() => subscribeUpdates(() => setTick(n => n + 1)), [subscribeUpdates])

  useEffect(() => {
    if (packageName === undefined) {
      setStatus(undefined)
      setBundleInfo(undefined)
      setError(undefined)
      return
    }
    const controller = new AbortController()
    const listPromise = target?.kind === 'bundle' && typeof manager?.listBundles === 'function'
      ? manager.listBundles().catch(() => ({ ok: false as const }))
      : Promise.resolve({ ok: false as const })
    void Promise.all([
      inspectBundleLocalDev(packageName, controller.signal),
      listPromise,
    ]).then(([response, listRes]) => {
      if (controller.signal.aborted) return
      if (response.ok) {
        setStatus(response.value)
        setError(undefined)
      } else {
        setError({ code: response.error, detail: response.detail })
      }
      if (listRes.ok && 'value' in listRes) {
        setBundleInfo(listRes.value.find(item => item.name === packageName))
      }
    })
    return () => controller.abort()
  }, [workspaceDir, packageName, target?.kind, manager, tick])

  if (target === undefined || packageName === undefined) return null

  const working = workingMember !== undefined

  async function runAction(request: LocalDevRequest) {
    if (working) return
    setWorkingMember(request.action === 'switch-member' ? request.memberName : null)
    setError(undefined)
    try {
      const response = await requestLocalDev<BundleLocalDevStatus>(request)
      if (response.ok) {
        setStatus(response.value)
        notifyUpdate()
      } else {
        setError({ code: response.error, detail: response.detail })
        if (packageName !== undefined) {
          const refreshed = await inspectBundleLocalDev(packageName)
          if (refreshed.ok) setStatus(refreshed.value)
        }
      }
    } finally {
      setWorkingMember(undefined)
    }
  }

  if (target.kind === 'row') {
    if (status === undefined || status.mode !== 'local') return null
    const member = matchMember(status.members, target.moduleName)
    if (member === undefined) return null
    return (
      <section className="dsh-atlas-dev-detail" data-atlas-local-dev-section={member.name}>
        <style>{CSS}</style>
        <div className="dsh-atlas-dev-detail-head">
          <h4>{t('localDevTitle')}</h4>
        </div>
        <div
          className="dsh-atlas-dev-feature"
          data-local-dev-member={member.name}
          data-local-dev-member-mode={member.mode}
        >
          <div className="dsh-atlas-dev-feature-info">
            <span className="dsh-atlas-dev-feature-title">
              {t('localSourceLabel')}: {t(member.mode === 'local' ? 'sourceLocal' : 'sourceNpm')}
            </span>
            {!member.available && (
              <span className="dsh-atlas-dev-feature-meta" title={member.issue}>
                {t('memberUnavailable')}
              </span>
            )}
          </div>
          <div className="dsh-atlas-dev-control">
            {working && <StateDot state="ongoing" size={14} />}
            <SourceSegmentedControl
              id={`${sectionId}-row`}
              value={member.mode}
              label={t('localSourceLabel')}
              disabled={working || !canSwitch}
              npmDisabled={member.mode === 'local' && !member.canSwitchToNpm}
              localDisabled={member.mode === 'npm' && !member.canSwitchToLocal}
              localTitle={member.mode === 'npm' ? member.issue : undefined}
              t={t}
              onChange={next => {
                void runAction({
                  action: 'switch-member',
                  packageName,
                  memberName: member.name,
                  mode: next,
                })
              }}
            />
          </div>
        </div>
        {working && <p className="dsh-atlas-dev-status" role="status">{t('localDevWorking')}</p>}
        {status.restartRequired && <p className="dsh-atlas-dev-status" role="status">{t('localDevRestart')}</p>}
        {error && (
          <div role="alert">
            <p className="dsh-atlas-dev-status" data-error="">{t(localDevErrorKey(error.code) as DevLabelKey)}</p>
            {error.detail && <code className="dsh-atlas-dev-status">{error.detail}</code>}
          </div>
        )}
      </section>
    )
  }

  return (
    <section className="dsh-atlas-dev-detail" data-atlas-local-dev-section={packageName}>
      <style>{CSS}</style>
      <div className="dsh-atlas-dev-detail-head">
        <h4>{t('localDevTitle')}</h4>
      </div>
      {status === undefined && error === undefined && (
        <p className="dsh-atlas-dev-status" role="status">{t('loading')}</p>
      )}
      {status !== undefined && (
        <>
          <div className="dsh-atlas-dev-feature" data-local-dev-mode={status.mode}>
            <div className="dsh-atlas-dev-feature-info">
              <span className="dsh-atlas-dev-feature-title">
                {t('localSourceLabel')}: {t(status.mode === 'local' ? 'sourceLocal' : 'sourceNpm')}
              </span>
              {status.mode === 'npm' && status.localCheckoutDir !== undefined && !status.localCheckoutAvailable && (
                <span className="dsh-atlas-dev-feature-meta" title={status.localCheckoutIssue}>
                  {t('localCheckoutUnavailable')}
                </span>
              )}
            </div>
            <div className="dsh-atlas-dev-control">
              {workingMember === null && <StateDot state="ongoing" size={14} />}
              {status.mode === 'local' && status.canSwitchToLocal && (
                <Button
                  variant="outline"
                  size="sm"
                  className="dsh-atlas-dev-promote"
                  data-atlas-dev-promote={packageName}
                  disabled={working || !canSwitch}
                  onClick={() => { void runAction({ action: 'switch', packageName, mode: 'local' }) }}
                >
                  {t('switchAllToLocal')}
                </Button>
              )}
              <SourceSegmentedControl
                id={`${sectionId}-bundle`}
                value={status.mode}
                label={t('localSourceLabel')}
                disabled={working || !canSwitch}
                npmDisabled={status.mode === 'local' && !status.canSwitchToNpm}
                localDisabled={status.mode === 'npm' && !status.canSwitchToLocal}
                localTitle={status.mode === 'npm' ? status.localCheckoutIssue : undefined}
                t={t}
                onChange={next => { void runAction({ action: 'switch', packageName, mode: next }) }}
              />
            </div>
          </div>

          {status.isAggregate && status.members.length > 0 && (
            <div className="dsh-atlas-dev-detail-members">
              <div className="dsh-atlas-dev-detail-members-head">
                <span>{t('membersSectionTitle')}</span>
                <CountPill status={status} />
              </div>
              <div className="dsh-atlas-dev-members-body" data-atlas-dev-members-body={packageName}>
                <MemberLocalDevList
                  status={status}
                  bundleInfo={bundleInfo}
                  resolveText={resolveText}
                  busy={working}
                  busyMemberName={typeof workingMember === 'string' ? workingMember : undefined}
                  canSwitch={canSwitch}
                  idPrefix={sectionId}
                  t={t}
                  onAction={req => { void runAction(req) }}
                />
              </div>
            </div>
          )}
        </>
      )}
      {working && <p className="dsh-atlas-dev-status" role="status">{t('localDevWorking')}</p>}
      {status?.restartRequired && <p className="dsh-atlas-dev-status" role="status">{t('localDevRestart')}</p>}
      {error && (
        <div role="alert">
          <p className="dsh-atlas-dev-status" data-error="">{t(localDevErrorKey(error.code) as DevLabelKey)}</p>
          {error.detail && <code className="dsh-atlas-dev-status">{error.detail}</code>}
        </div>
      )}
    </section>
  )
}
