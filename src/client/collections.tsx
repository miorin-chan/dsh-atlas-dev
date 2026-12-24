import type { BundleInfo } from '@deepseek-ai/dsh-api-remotes/client'
import {
  Button,
  IconCheckOutlineMedium,
  IconChevronRightOutlineRegular,
  IconCloseOutlineRegular,
  IconEditOutlineRegular,
  IconEyeOutlineRegular,
  IconPlusOutlineRegular,
  IconSearchOutlineRegular,
  Input,
  Modal,
  PluginArtworkDefault,
  PluginArtworkSubagent,
  StateDot,
  Tooltip,
  type StateDotState,
} from '@deepseek-ai/dsh-client-ui-primitives'
import { KnobTriSwitch } from '@miorin/dsh-plugin-knobs-ui'
import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  assertCollectionMembers,
  COLLECTION_MEMBER_LIMIT,
  normalizeCollectionName,
  targetKey,
  type CollectionBlockReason,
  type CollectionCatalogBundle,
  type CollectionCommand,
  type CollectionMemberView,
  type CollectionOperation,
  type CollectionOperationResult,
  type CollectionsErrorCode,
  type CollectionsSnapshot,
  type CollectionState,
  type CollectionTarget,
  type CollectionView,
} from '../lib/collection-types.js'
import { HIDDEN_BUNDLES, preserveHiddenMembers } from '../lib/collection-visibility.js'
import { PACKAGE } from '../lib/local-dev-types.js'
import {
  deleteCollection,
  fetchCollectionOperation,
  fetchCollectionsSnapshot,
  saveCollection,
  toggleCollection,
} from './collections-api.js'
import { useHeldFocus } from './held-focus.js'
import type { DevLabelKey } from './labels.js'
import type { ResolveTextFn, TranslateFn } from './local-dev-detail.js'
import type { PluginSwitches } from './plugin-switches.js'

/** Display text and artwork for a collection member, resolved from the installed bundle list. */
interface TargetDisplay {
  readonly title: string
  readonly bundle?: BundleInfo
  /** The saved package name or patch row ID, independent of the interface language. */
  readonly id: string
  /** The bundle a row member belongs to; absent for whole-bundle members. */
  readonly parent?: string
  readonly icon?: string
}

type DisplayResolver = (target: CollectionTarget) => TargetDisplay

/** A command the panel sent and is still waiting to see reflected in the snapshot. */
interface PendingToggle {
  readonly collectionId: string
  readonly command: CollectionCommand
  /** The Host operation that accepted the command, once the toggle request returns. */
  readonly operationId?: string
}

export type EditorRequest =
  | { readonly mode: 'new' }
  | { readonly mode: 'edit'; readonly collection: CollectionView }

const OK_OUTCOMES = new Set<CollectionOperationResult['outcome']>(['applied', 'unchanged', 'pending'])

function collectionStateLabel(state: CollectionState, t: TranslateFn): string {
  switch (state) {
    case 'on': return t('collectionStateOn')
    case 'off': return t('collectionStateOff')
    case 'mixed': return t('collectionStateMixed')
    case 'empty': return t('collectionStateEmpty')
  }
}

function switchHint(state: CollectionState, t: TranslateFn): string {
  switch (state) {
    case 'on': return t('collectionSwitchHintOn')
    case 'off': return t('collectionSwitchHintOff')
    case 'mixed': return t('collectionSwitchHintMixed')
    case 'empty': return t('collectionStateEmpty')
  }
}

function outcomeLabel(result: CollectionOperationResult, t: TranslateFn): string {
  switch (result.outcome) {
    case 'skipped': return t('collectionOutcomeSkipped')
    case 'failed': return t('collectionOutcomeFailed')
    case 'overridden': return t('collectionOutcomeOverridden')
    case 'restart-required': return t('collectionOutcomeRestart')
    case 'not-run': return t('collectionOutcomeNotRun')
    case 'pending':
    case 'applied':
    case 'unchanged':
      return ''
  }
}

function blockReasonLabel(reason: CollectionBlockReason, t: TranslateFn): string {
  switch (reason) {
    case 'self': return t('collectionReasonSelf')
    case 'hidden': return t('collectionReasonHidden')
    case 'unavailable': return t('collectionReasonUnavailable')
    case 'management-required':
    case 'unaddressable':
      return t('collectionReasonReadOnly')
  }
}

function resultDetail(result: CollectionOperationResult, t: TranslateFn): string | undefined {
  if (result.outcome === 'skipped') {
    if (result.reason === 'prerequisite') return t('collectionReasonPrerequisite')
    if (result.reason !== undefined) return blockReasonLabel(result.reason, t)
  }
  if (result.outcome === 'overridden') return t('collectionReasonOverridden')
  if (result.outcome === 'restart-required') return t('collectionReasonRestart')
  if (result.outcome === 'failed') {
    const parts = [result.errorCode, result.detail].filter((part): part is string => part !== undefined && part !== '')
    return parts.length > 0 ? parts.join(': ') : undefined
  }
  return undefined
}

function errorLabel(code: CollectionsErrorCode, fallback: DevLabelKey): DevLabelKey {
  switch (code) {
    case 'conflict': return 'collectionConflict'
    case 'not-found': return 'collectionNotFound'
    case 'busy': return 'collectionBusy'
    case 'storage-unavailable': return 'collectionStorageUnavailable'
    case 'invalid-request': return fallback
    case 'operation-failed': return fallback
  }
}

function memberStatus(member: CollectionMemberView, t: TranslateFn): { readonly dot: StateDotState; readonly text: string; readonly title?: string } {
  switch (member.status) {
    case 'on': return { dot: 'done', text: t('collectionMemberOn') }
    case 'off': return { dot: 'idle', text: t('collectionMemberOff') }
    case 'unavailable': return { dot: 'warning', text: t('collectionMemberUnavailable'), title: t('collectionReasonUnavailable') }
    case 'blocked':
      return member.reason === 'self'
        ? { dot: 'warning', text: t('collectionMemberSelf'), title: t('collectionReasonSelf') }
        : { dot: 'warning', text: t('collectionMemberReadOnly'), title: blockReasonLabel(member.reason ?? 'unaddressable', t) }
  }
}

/** Whether a finished operation left anything the person should look at. */
function operationIssues(operation: CollectionOperation): readonly CollectionOperationResult[] {
  return operation.results.filter(result => !OK_OUTCOMES.has(result.outcome))
}

function Artwork({ src, size, member }: { readonly src?: string; readonly size: number; readonly member?: boolean }) {
  const [failed, setFailed] = useState<string>()
  if (src && src !== failed) return <img src={src} width={size} height={size} alt="" onError={() => setFailed(src)} />
  return member ? <PluginArtworkSubagent size={size} /> : <PluginArtworkDefault size={size} />
}

function TargetId({ shown }: { readonly shown: TargetDisplay }) {
  return shown.title === shown.id ? null : <bdi className="dsh-atlas-dev-target-id" dir="ltr">{shown.id}</bdi>
}

/** Keep a 2×2 grid even for a single member. Artwork supplies DSH's default for unfilled cells. */
function CollectionMosaic({ collection, display, cell }: {
  readonly collection: CollectionView
  readonly display: DisplayResolver
  readonly cell: number
}) {
  const icons: Array<string | undefined> = []
  for (const member of collection.members) {
    const icon = display(member.target).icon
    if (icon && icons.includes(icon)) continue
    icons.push(icon)
    if (icons.length === 4) break
  }
  return (
    <span className="dsh-atlas-dev-mosaic" aria-hidden="true">
      {Array.from({ length: 4 }, (_, index) => (
        <span key={index} className="dsh-atlas-dev-mosaic-cell"><Artwork src={icons[index]} size={cell} /></span>
      ))}
    </span>
  )
}

function CollectionMembers({
  collection,
  display,
  switches,
  t,
}: {
  readonly collection: CollectionView
  readonly display: DisplayResolver
  readonly switches: PluginSwitches
  readonly t: TranslateFn
}) {
  return (
    <ul className="dsh-atlas-dev-member-list">
      {collection.members.map((member) => {
        const shown = display(member.target)
        const status = memberStatus(member, t)
        const toggle = member.status === 'blocked' || member.status === 'unavailable' ? null
          : member.target.kind === 'bundle' ? switches.bundle(shown.bundle, shown.title)
          : switches.row(shown.bundle, member.target.rowId, shown.title)
        return (
          <li
            key={targetKey(member.target)}
            className="dsh-atlas-dev-member-row"
            data-atlas-dev-collection-member={targetKey(member.target)}
            data-member-status={member.status}
          >
            <div className="dsh-atlas-dev-member-main">
              <span className="dsh-atlas-dev-member-icon" aria-hidden="true">
                <Artwork src={shown.icon} size={15} member={member.target.kind === 'row'} />
              </span>
              <div className="dsh-atlas-dev-member-copy">
                <div className="dsh-atlas-dev-member-title">
                  <span>{shown.title}</span>
                  <span className="dsh-atlas-dev-member-context">
                    {shown.parent ?? t('collectionWholeBundle')}
                  </span>
                </div>
                <TargetId shown={shown} />
              </div>
              <div className="dsh-atlas-dev-member-control">
                {toggle ?? (
                  <span className="dsh-atlas-dev-member-status" data-status={member.status} title={status.title}>
                    <StateDot state={status.dot} size={10} />
                    {status.text}
                  </span>
                )}
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function OperationIssues({
  operation,
  issues,
  display,
  canRetry,
  t,
  onRetry,
  onDismiss,
}: {
  readonly operation: CollectionOperation
  readonly issues: readonly CollectionOperationResult[]
  readonly display: DisplayResolver
  readonly canRetry: boolean
  readonly t: TranslateFn
  readonly onRetry: () => void
  readonly onDismiss: () => void
}) {
  const retryable = operation.failure !== undefined
    || issues.some(result => result.outcome === 'failed' || result.outcome === 'not-run')
  return (
    <div className="dsh-atlas-dev-collection-issues" role="alert" data-atlas-dev-collection-operation={operation.id}>
      <div className="dsh-atlas-dev-collection-issues-head">
        <StateDot state={operation.failed ? 'error' : 'warning'} size={10} />
        <span className="dsh-atlas-dev-collection-issues-title">
          {t('collectionOperationIssues', { count: issues.length, total: operation.results.length })}
        </span>
        {retryable && (
          <Button
            variant="outline"
            size="sm"
            className="dsh-atlas-dev-collection-retry"
            data-atlas-dev-collection-retry=""
            disabled={!canRetry}
            onClick={onRetry}
          >
            {t('retry')}
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          className="dsh-atlas-dev-collection-dismiss"
          data-atlas-dev-collection-dismiss=""
          aria-label={t('collectionDismiss')}
          icon={<IconCloseOutlineRegular size={12} />}
          onClick={onDismiss}
        />
      </div>
      {operation.failure !== undefined && (
        <p className="dsh-atlas-dev-collection-issue-detail">{operation.failure}</p>
      )}
      {issues.length > 0 && (
        <ul className="dsh-atlas-dev-collection-issue-list">
          {issues.map((result, index) => {
            const shown = display(result.target)
            const detail = resultDetail(result, t)
            const name = result.role === 'prerequisite'
              ? t('collectionPrerequisiteItem', { name: shown.title })
              : shown.parent !== undefined ? `${shown.title} · ${shown.parent}` : shown.title
            return (
              <li
                key={`${targetKey(result.target)}:${result.role}:${index}`}
                className="dsh-atlas-dev-collection-issue"
                data-atlas-dev-collection-result={result.outcome}
              >
                <span className="dsh-atlas-dev-collection-issue-name">{name}</span>
                <span className="dsh-atlas-dev-collection-outcome" data-outcome={result.outcome}>
                  {outcomeLabel(result, t)}
                </span>
                {detail !== undefined && <span className="dsh-atlas-dev-collection-issue-detail">{detail}</span>}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** What the last command of a collection is doing, or what it left behind. */
interface CollectionProgress {
  readonly pendingTarget?: CollectionCommand
  readonly running?: CollectionOperation
  readonly issues?: { readonly operation: CollectionOperation; readonly results: readonly CollectionOperationResult[] }
  readonly error?: DevLabelKey
}

function runningLabel(running: CollectionOperation, t: TranslateFn): string {
  return t(running.command === 'on' ? 'collectionRunningOn' : 'collectionRunningOff', {
    done: running.results.filter(result => result.outcome !== 'pending').length,
    total: running.results.length,
  })
}

function CollectionSwitch({ collection, pendingTarget, disabled, t, onToggle }: {
  readonly collection: CollectionView
  readonly pendingTarget?: CollectionCommand
  readonly disabled: boolean
  readonly t: TranslateFn
  readonly onToggle: (command: CollectionCommand) => void
}) {
  const stateId = useId()
  const group = useHeldFocus<HTMLDivElement>()
  return (
    <div className="dsh-atlas-dev-control" ref={group} tabIndex={-1}>
      <Tooltip label={switchHint(collection.state, t)} side="top" portal delayMs={500} focusDelayMs={500}>
        <KnobTriSwitch
          scope={PACKAGE}
          state={collection.state === 'empty' ? 'off' : collection.state}
          label={t('collectionSwitchLabel', { name: collection.name })}
          disabled={disabled || collection.state === 'empty'}
          describedBy={stateId}
          onTarget={onToggle}
          {...(pendingTarget !== undefined ? { pendingTarget } : {})}
        />
      </Tooltip>
      <span id={stateId} className="dsh-atlas-dev-sr-only">{collectionStateLabel(collection.state, t)}</span>
    </div>
  )
}

interface CollectionsUiProps {
  readonly state: CollectionsState
  readonly canOperate: boolean
  /** Another plugin operation holds the controls. */
  readonly disabled: boolean
  readonly t: TranslateFn
}

/** The saved collections in the rail. Each one opens its own page and can be switched in place. */
export function CollectionsNav({ state, canOperate, disabled, t, selected, onSelect }: CollectionsUiProps & {
  readonly selected?: string
  readonly onSelect: (id: string) => void
}) {
  const headingId = useId()
  const { snapshot, collections, loading, loadError } = state
  const locked = disabled || state.busy || !canOperate
  return (
    <section className="dsh-atlas-dev-nav-group" aria-labelledby={headingId} data-atlas-dev-collections="">
      <div className="dsh-atlas-dev-nav-head">
        <h4 id={headingId}>{t('collectionsTitle')}</h4>
        {snapshot?.available === true && canOperate && (
          <Tooltip label={t('collectionNew')} side="top" portal delayMs={200}>
            <Button
              variant="ghost"
              size="sm"
              className="dsh-atlas-dev-nav-add"
              data-atlas-dev-collection-new=""
              aria-label={t('collectionNew')}
              icon={<IconPlusOutlineRegular size={14} />}
              disabled={locked}
              onClick={() => { state.edit({ mode: 'new' }) }}
            />
          </Tooltip>
        )}
      </div>
      {snapshot === undefined && loading && (
        <p className="dsh-atlas-dev-nav-note" role="status">{t('collectionLoading')}</p>
      )}
      {snapshot === undefined && !loading && loadError !== undefined && (
        <div role="alert" className="dsh-atlas-dev-nav-note">
          <p className="dsh-atlas-dev-status" data-error="">
            {t(loadError === 'storage-unavailable' ? 'collectionStorageUnavailable' : 'collectionLoadFailed')}
          </p>
          <Button variant="outline" size="sm" className="dsh-atlas-dev-retry" onClick={state.reload}>{t('retry')}</Button>
        </div>
      )}
      {snapshot?.available === false && <p className="dsh-atlas-dev-nav-note">{t('collectionStorageUnavailable')}</p>}
      {snapshot?.available === true && !canOperate && <p className="dsh-atlas-dev-nav-note">{t('collectionReadDenied')}</p>}
      {snapshot?.available === true && collections.length === 0 && <p className="dsh-atlas-dev-nav-note">{t('collectionsEmpty')}</p>}
      {snapshot?.available === true && collections.length > 0 && (
        <ul className="dsh-atlas-dev-nav-list" aria-labelledby={headingId}>
          {collections.map((collection) => {
            const { pendingTarget, running, issues, error } = state.progress(collection.id)
            const note = running !== undefined ? runningLabel(running, t)
              : issues !== undefined ? t('collectionOperationIssues', { count: issues.results.length, total: issues.operation.results.length })
              : error !== undefined ? t(error) : undefined
            return (
              <li
                key={collection.id}
                className="dsh-atlas-dev-nav-row"
                data-atlas-dev-collection={collection.id}
                data-atlas-dev-collection-state={collection.state}
              >
                <button
                  type="button"
                  className="dsh-atlas-dev-nav-item"
                  data-atlas-dev-collection-open={collection.id}
                  aria-current={selected === collection.id ? 'page' : undefined}
                  title={collection.name}
                  onClick={() => { onSelect(collection.id) }}
                >
                  <CollectionMosaic collection={collection} display={state.display} cell={10} />
                  <span className="dsh-atlas-dev-nav-copy">
                    <span className="dsh-atlas-dev-nav-label">{collection.name}</span>
                    {note !== undefined && (
                      <span className="dsh-atlas-dev-nav-progress" role="status" data-problem={running === undefined ? '' : undefined}>{note}</span>
                    )}
                  </span>
                </button>
                <CollectionSwitch
                  collection={collection}
                  disabled={locked}
                  t={t}
                  onToggle={(command) => { if (!locked) state.toggle(collection, command) }}
                  {...(pendingTarget !== undefined ? { pendingTarget } : {})}
                />
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** One collection with its members, its switch and whatever the last batch left undone. */
export function CollectionPage({ state, collection, switches, heading: Heading, canOperate, disabled, t }: CollectionsUiProps & {
  readonly heading: 'h2' | 'h4'
  readonly collection: CollectionView
  readonly switches: PluginSwitches
}) {
  const locked = disabled || state.busy || !canOperate
  const { pendingTarget, running, issues, error } = state.progress(collection.id)
  const total = collection.onCount + collection.offCount
  const hiddenCount = collection.members.filter(member => member.reason === 'hidden').length
  const notes: string[] = [
    ...(running !== undefined ? [runningLabel(running, t)] : [collectionStateLabel(collection.state, t)]),
    ...(collection.unavailableCount > 0 ? [t('collectionStatusUnavailable', { count: collection.unavailableCount })] : []),
    ...(collection.blockedCount > hiddenCount ? [t('collectionStatusBlocked', { count: collection.blockedCount - hiddenCount })] : []),
    ...(hiddenCount > 0 ? [t('collectionHiddenNote', { count: hiddenCount })] : []),
  ]
  const toggle = (command: CollectionCommand) => { if (!locked) state.toggle(collection, command) }
  return (
    <section data-atlas-dev-collection-page={collection.id}>
      <header className="dsh-atlas-dev-head">
        <span className="dsh-atlas-dev-head-art"><CollectionMosaic collection={collection} display={state.display} cell={17} /></span>
        <div className="dsh-atlas-dev-copy">
          <Heading className="dsh-atlas-dev-title">
            {collection.name}
            {total > 0 && (
              <span
                className="dsh-atlas-dev-count"
                data-partial={collection.state === 'mixed' ? '' : undefined}
                data-full={collection.state === 'on' ? '' : undefined}
              >
                {collection.onCount}/{total}
              </span>
            )}
          </Heading>
          <p className="dsh-atlas-dev-status" role={running !== undefined ? 'status' : undefined}>{notes.join(' · ')}</p>
          {error !== undefined && <p className="dsh-atlas-dev-status" data-error="" role="alert">{t(error)}</p>}
        </div>
        <div className="dsh-atlas-dev-head-actions">
          {pendingTarget !== undefined && <StateDot state="ongoing" size={14} />}
          <Button
            variant="outline"
            size="sm"
            data-atlas-dev-collection-edit={collection.id}
            aria-label={t('collectionEditLabel', { name: collection.name })}
            icon={<IconEditOutlineRegular size={13} />}
            disabled={locked}
            onClick={() => { state.edit({ mode: 'edit', collection }) }}
          >
            {t('collectionEditTitle')}
          </Button>
          <CollectionSwitch
            collection={collection}
            disabled={locked}
            t={t}
            onToggle={toggle}
            {...(pendingTarget !== undefined ? { pendingTarget } : {})}
          />
        </div>
      </header>
      {issues !== undefined && (
        <OperationIssues
          operation={issues.operation}
          issues={issues.results}
          display={state.display}
          canRetry={!locked}
          t={t}
          onRetry={() => { toggle(issues.operation.command) }}
          onDismiss={() => { state.dismiss(issues.operation.id) }}
        />
      )}
      <div data-atlas-dev-collection-members={collection.id}>
        <CollectionMembers collection={collection} display={state.display} switches={switches} t={t} />
      </div>
    </section>
  )
}

interface PickerPackage {
  readonly bundle: CollectionCatalogBundle
  readonly shown: TargetDisplay
  readonly whole: boolean
  readonly rows: readonly { readonly shown: TargetDisplay; readonly chosen: boolean }[]
  /** Every selectable row, independent of the search filter. */
  readonly rowCount: number
  readonly chosenRowCount: number
  readonly expandable: boolean
  readonly matchedRows: boolean
}

interface SelectionFilter {
  readonly search: string
  readonly folded: ReadonlySet<string>
}

interface MemberRemoval {
  readonly target: CollectionTarget
  readonly previous: ReadonlyMap<string, CollectionTarget>
  readonly view: SelectionFilter
  readonly scrollTop: number
}

/** Keep membership, live enablement and disclosure on separate buttons. */
function PickerChoice({
  shown, pressed, disabled, hint, context, badge, onClick,
}: {
  readonly shown: TargetDisplay
  readonly pressed: boolean | 'mixed'
  readonly disabled: boolean
  readonly hint?: string
  readonly context?: string
  readonly badge?: string
  readonly onClick: () => void
}) {
  const member = shown.parent !== undefined
  return (
    <button
      type="button"
      className="dsh-atlas-dev-picker-choice"
      aria-pressed={pressed}
      disabled={disabled}
      title={hint}
      onClick={onClick}
    >
      <span className="dsh-atlas-dev-picker-mark" aria-hidden="true">
        {pressed === true && <IconCheckOutlineMedium size={18} />}
      </span>
      <span className={member ? 'dsh-atlas-dev-member-icon' : 'dsh-atlas-dev-icon'} aria-hidden="true">
        <Artwork src={shown.icon} size={member ? 18 : 24} member={member} />
      </span>
      <span className="dsh-atlas-dev-picker-copy">
        <span className="dsh-atlas-dev-picker-title">
          <span>{shown.title}</span>
          {context && <span className="dsh-atlas-dev-picker-meta">{context}</span>}
          {badge && <span className="dsh-atlas-dev-count" data-partial="">{badge}</span>}
        </span>
        <TargetId shown={shown} />
      </span>
    </button>
  )
}

function CollectionEditor({
  request,
  catalog,
  display,
  bundleTitle,
  switches,
  inventoryRetry,
  disabled,
  canOperate,
  saving,
  setSaving,
  t,
  onClose,
  onSaved,
}: {
  readonly request: EditorRequest
  readonly catalog: readonly CollectionCatalogBundle[]
  readonly display: DisplayResolver
  readonly bundleTitle: (packageName: string) => string
  readonly switches: PluginSwitches
  readonly inventoryRetry: ReactNode
  readonly disabled: boolean
  readonly canOperate: boolean
  readonly saving: boolean
  readonly setSaving: (saving: boolean) => void
  readonly t: TranslateFn
  readonly onClose: () => void
  readonly onSaved: (snapshot: CollectionsSnapshot) => void
}) {
  const nameId = useId()
  const listId = useId()
  const listRef = useRef<HTMLDivElement>(null)
  const filterRef = useRef<HTMLButtonElement>(null)
  const undoRef = useRef<HTMLButtonElement>(null)
  const focusAfterRemoval = useRef<HTMLButtonElement | 'undo' | null>(null)
  const scrollAfterRemoval = useRef(0)
  const scrollAfterUndo = useRef<number | null>(null)
  const catalogScrollTop = useRef(0)
  const editing = request.mode === 'edit' ? request.collection : undefined
  const savedMembers = editing?.members.map(member => member.target) ?? []
  const editableMembers = savedMembers.filter(target => !HIDDEN_BUNDLES.has(target.packageName))
  const hiddenCount = savedMembers.length - editableMembers.length
  const [name, setName] = useState(editing?.name ?? '')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<SelectionFilter>()
  const [removal, setRemoval] = useState<MemberRemoval>()
  const [selected, setSelected] = useState<ReadonlyMap<string, CollectionTarget>>(
    () => new Map(editableMembers.map(target => [targetKey(target), target])),
  )
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set(
    editableMembers.flatMap(target => target.kind === 'row' ? [target.packageName] : []),
  ))
  const [foldedMatches, setFoldedMatches] = useState<ReadonlySet<string>>(() => new Set())
  const [error, setError] = useState<DevLabelKey>()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const locked = saving || !canOperate
  const writeDisabled = disabled || locked
  const selectedOnly = filter !== undefined
  const excess = selected.size + hiddenCount - COLLECTION_MEMBER_LIMIT
  const searchLabel = t(selectedOnly ? 'collectionSearchSelected' : 'collectionSearch')
  const countLabel = t('collectionSelectedCount', { count: selected.size })
  const removed = removal && display(removal.target)

  // The original search and disclosure sets stay intact while reviewing the selection.
  function toggleFilter(): void {
    if (!selectedOnly) catalogScrollTop.current = listRef.current?.scrollTop ?? 0
    setRemoval(undefined)
    setFilter(selectedOnly ? undefined : { search: '', folded: new Set() })
  }

  // Restore after the full list has its height back, before the browser paints it.
  useLayoutEffect(() => {
    if (listRef.current) listRef.current.scrollTop = selectedOnly ? 0 : catalogScrollTop.current
  }, [selectedOnly])

  // A removed row can take its whole group with it. Measure the shortened list after focus moves.
  useLayoutEffect(() => {
    if (removal) {
      const button = focusAfterRemoval.current === 'undo' ? undoRef.current : focusAfterRemoval.current
      focusAfterRemoval.current = null
      button?.focus({ preventScroll: true })
      if (button?.matches(':focus-visible')) button.scrollIntoView({ block: 'nearest' })
      scrollAfterRemoval.current = listRef.current?.scrollTop ?? 0
    } else if (scrollAfterUndo.current !== null) {
      if (listRef.current) listRef.current.scrollTop = scrollAfterUndo.current
      scrollAfterUndo.current = null
      filterRef.current?.focus({ preventScroll: true })
    }
  }, [removal])

  const selectable = catalog.filter(bundle => bundle.blocked === undefined && !HIDDEN_BUNDLES.has(bundle.packageName))
  const availableKeys = new Set(selectable.flatMap(bundle => [
    targetKey({ kind: 'bundle', packageName: bundle.packageName }),
    ...bundle.rows
      .filter(row => row.blocked === undefined)
      .map(row => targetKey({ kind: 'row', packageName: bundle.packageName, rowId: row.rowId })),
  ]))
  const catalogByPackage = new Map(catalog.map(bundle => [bundle.packageName, bundle]))
  const query = (filter?.search ?? search).trim().toLowerCase()
  const matches = (text: string) => text.toLowerCase().includes(query)
  const stale = [...selected.entries()].filter(([key, target]) => {
    if (availableKeys.has(key)) return false
    if (!selectedOnly || !query) return true
    const shown = display(target)
    return [shown.title, shown.id, shown.parent ?? '', target.packageName].some(matches)
  })
  const prerequisites = [...new Set(
    [...selected.values()]
      .filter((target): target is Extract<CollectionTarget, { kind: 'row' }> => target.kind === 'row')
      .filter(target => catalogByPackage.get(target.packageName)?.enabled === false)
      .map(target => target.packageName),
  )]

  const packages: PickerPackage[] = selectable.flatMap((bundle) => {
    const { packageName } = bundle
    const shown = display({ kind: 'bundle', packageName })
    const whole = selected.has(targetKey({ kind: 'bundle', packageName }))
    const packageMatches = query === '' || matches(shown.title) || matches(packageName)
    const rows = bundle.rows.filter(row => row.blocked === undefined).map(({ rowId, moduleName }) => {
      const target = { kind: 'row', packageName, rowId } as const
      return { shown: display(target), moduleName, chosen: selected.has(targetKey(target)) }
    })
    const chosenRows = rows.filter(row => row.chosen)
    if (selectedOnly && !whole && chosenRows.length === 0) return []
    const candidates = selectedOnly ? chosenRows : rows
    const visibleRows = packageMatches ? candidates : candidates.filter(row =>
      matches(row.shown.title) || matches(row.moduleName) || matches(row.shown.id))
    if (!packageMatches && visibleRows.length === 0) return []
    const chosenRowCount = chosenRows.length
    // Avoid repeating the root of a standalone plugin. A distinct child or a saved row is always reachable.
    const singleRoot = bundle.rows.length === 1 && rows[0]?.moduleName === packageName
    const expandable = rows.length > 0 && (!singleRoot || !packageMatches || chosenRowCount > 0)
    return [{
      bundle, shown, whole, rows: visibleRows, rowCount: rows.length, chosenRowCount, expandable, matchedRows: !packageMatches,
    }]
  })

  function rememberRemoval(target: CollectionTarget, view: SelectionFilter): void {
    const list = listRef.current
    if (list && list.contains(list.ownerDocument.activeElement)) {
      const choices = Array.from(list.querySelectorAll<HTMLButtonElement>('button[aria-pressed="true"]:enabled'))
      const index = choices.findIndex(button => button === list.ownerDocument.activeElement)
      if (index >= 0) focusAfterRemoval.current = choices[index + 1] ?? choices[index - 1] ?? 'undo'
    }
    // Draft edits always use a new map, so this also preserves the original member order.
    setRemoval({ target, previous: selected, view, scrollTop: list?.scrollTop ?? 0 })
  }

  function toggleMember(target: CollectionTarget): void {
    if (locked) return
    const key = targetKey(target)
    const next = new Map(selected)
    if (next.delete(key)) {
      if (filter) rememberRemoval(target, filter)
    } else {
      if (filter) return
      if (target.kind === 'bundle') {
        for (const [rowKey, row] of next) {
          if (row.kind === 'row' && row.packageName === target.packageName) next.delete(rowKey)
        }
      } else if (next.has(targetKey({ kind: 'bundle', packageName: target.packageName }))) return
      next.set(key, target)
    }
    setSelected(next)
    setError(undefined)
  }

  function undoRemoval(): void {
    if (locked || !filter || !removal) return
    // Recover the lost offset at the end of a list, but respect later scrolling, searching or folding.
    const top = listRef.current?.scrollTop ?? 0
    scrollAfterUndo.current = filter === removal.view && top === scrollAfterRemoval.current ? removal.scrollTop : top
    setSelected(removal.previous)
    setRemoval(undefined)
    setError(undefined)
  }

  function toggleOpened(packageName: string, matchedRows: boolean): void {
    function toggle(previous: ReadonlySet<string>) {
      const next = new Set(previous)
      if (next.has(packageName)) next.delete(packageName)
      else next.add(packageName)
      return next
    }
    if (filter) setFilter({ ...filter, folded: toggle(filter.folded) })
    else if (matchedRows) setFoldedMatches(toggle)
    else setOpened(toggle)
  }

  async function save(): Promise<void> {
    if (writeDisabled || excess > 0) return
    if (name.trim() === '') {
      setError('collectionNameRequired')
      return
    }
    const members = preserveHiddenMembers([...selected.values()], savedMembers)
    if (members.length === 0) {
      setError('collectionMembersRequired')
      return
    }
    let normalized: string
    try {
      normalized = normalizeCollectionName(name)
      assertCollectionMembers(members)
    } catch {
      setError('collectionSaveFailed')
      return
    }
    setSaving(true)
    setError(undefined)
    try {
      const response = await saveCollection({
        ...(editing !== undefined ? { id: editing.id, expectedRevision: editing.revision } : {}),
        name: normalized,
        members,
      })
      if (!response.ok) {
        setError(errorLabel(response.error, 'collectionSaveFailed'))
        return
      }
      onSaved(response.value)
    } finally {
      setSaving(false)
    }
  }

  async function remove(): Promise<void> {
    if (editing === undefined || writeDisabled) return
    setSaving(true)
    setError(undefined)
    try {
      const response = await deleteCollection(editing.id, editing.revision)
      if (!response.ok) {
        setConfirmDelete(false)
        setError(errorLabel(response.error, 'collectionDeleteFailed'))
        return
      }
      setConfirmDelete(false)
      onSaved(response.value)
    } finally {
      setSaving(false)
    }
  }

  const footer = (
    <div className="dsh-atlas-dev-editor-footer">
      {editing !== undefined && (
        <Button
          variant="outline"
          className="dsh-atlas-dev-danger dsh-atlas-dev-editor-delete"
          data-atlas-dev-collection-delete=""
          disabled={writeDisabled}
          onClick={() => { setConfirmDelete(true) }}
        >
          {t('collectionDelete')}
        </Button>
      )}
      <Button variant="outline" data-atlas-dev-collection-cancel="" disabled={saving} onClick={onClose}>
        {t('collectionCancel')}
      </Button>
      <Button
        variant="primary"
        data-atlas-dev-collection-save=""
        disabled={writeDisabled || excess > 0}
        aria-busy={saving || undefined}
        onClick={() => { void save() }}
      >
        {t('collectionSave')}
      </Button>
    </div>
  )

  return (
    <>
      <Modal
        open
        onClose={() => { if (!saving) onClose() }}
        title={editing === undefined ? t('collectionNew') : t('collectionEditTitle')}
        closeLabel={t('collectionClose')}
        className="dsh-atlas-dev-editor"
        contentClassName="dsh-atlas-dev-editor-content"
        footer={footer}
      >
        <div className="dsh-atlas-dev-editor-body" data-atlas-dev-collection-editor={request.mode}>
          <div className="dsh-atlas-dev-editor-field">
            <label className="dsh-atlas-dev-editor-label" htmlFor={nameId}>{t('collectionName')}</label>
            <Input
              id={nameId}
              type="text"
              className="dsh-atlas-dev-editor-input"
              value={name}
              placeholder={t('collectionNamePlaceholder')}
              maxLength={80}
              autoComplete="off"
              spellCheck={false}
              disabled={locked}
              data-modal-autofocus={editing === undefined || undefined}
              onChange={(event) => {
                setName(event.currentTarget.value)
                setError(undefined)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) void save()
              }}
            />
          </div>

          <div className="dsh-atlas-dev-editor-field">
            <div className="dsh-atlas-dev-editor-label-row">
              <span className="dsh-atlas-dev-editor-label" id={`${listId}-label`}>{t('collectionMembers')}</span>
              <Tooltip label={t(selectedOnly ? 'collectionReturnToList' : 'collectionShowSelected')} side="top" portal delayMs={250}>
                <Button
                  ref={filterRef}
                  variant="outline"
                  size="sm"
                  className="dsh-atlas-dev-editor-count"
                  data-atlas-dev-collection-filter=""
                  aria-label={`${countLabel} · ${t('collectionShowSelected')}`}
                  aria-pressed={selectedOnly}
                  aria-controls={listId}
                  aria-describedby={hiddenCount ? `${listId}-hidden` : undefined}
                  disabled={locked}
                  icon={selectedOnly
                    ? <IconCheckOutlineMedium size={15} aria-hidden />
                    : <IconEyeOutlineRegular size={15} aria-hidden />}
                  onClick={toggleFilter}
                >
                  <span role="status" data-atlas-dev-collection-selected={selected.size}>{countLabel}</span>
                </Button>
              </Tooltip>
            </div>
            {hiddenCount > 0 && (
              <p className="dsh-atlas-dev-editor-hint" id={`${listId}-hidden`}>{t('collectionHiddenNote', { count: hiddenCount })}</p>
            )}
            <Input
              type="search"
              className="dsh-atlas-dev-editor-input"
              icon={<IconSearchOutlineRegular size={14} />}
              value={filter?.search ?? search}
              placeholder={searchLabel}
              aria-label={searchLabel}
              autoComplete="off"
              spellCheck={false}
              disabled={locked}
              onChange={(event) => {
                const value = event.currentTarget.value
                if (filter) setFilter({ search: value, folded: new Set() })
                else {
                  setSearch(value)
                  setFoldedMatches(new Set())
                }
                listRef.current?.scrollTo({ top: 0 })
              }}
            />
            <div className="dsh-atlas-dev-editor-guidance">
              <p className="dsh-atlas-dev-editor-hint" aria-hidden={!!removal}>
                {t(selectedOnly ? 'collectionSelectionHint' : 'collectionPickerHint')}
              </p>
              <div className="dsh-atlas-dev-editor-removal">
                <span id={`${listId}-removed`} role="status" title={removed?.id}>
                  {removed && t('collectionRemoved', { name: removed.title })}
                </span>
                {removal && (
                  <Button
                    ref={undoRef}
                    variant="outline"
                    size="sm"
                    data-atlas-dev-collection-undo={targetKey(removal.target)}
                    aria-describedby={`${listId}-removed`}
                    disabled={locked}
                    onClick={undoRemoval}
                  >
                    {t('collectionUndo')}
                  </Button>
                )}
              </div>
            </div>
          </div>
          {inventoryRetry}
          <div className="dsh-atlas-dev-editor-list" id={listId} ref={listRef}>
            {packages.length === 0 && stale.length === 0 && (
              <p className="dsh-atlas-dev-editor-empty">
                {t(selectedOnly && selected.size === 0
                  ? hiddenCount ? 'collectionNoEditableSelection' : 'collectionNoSelection'
                  : 'collectionNoMatches')}
              </p>
            )}
            {packages.length > 0 && (
              <ul className="dsh-atlas-dev-picker" aria-labelledby={`${listId}-label`}>
                {packages.map((entry) => {
                  const { bundle, shown, rows, expandable, chosenRowCount, whole } = entry
                  const { packageName } = bundle
                  const toggle = switches.bundle(shown.bundle, shown.title)
                  const badge = whole && expandable ? t('collectionWholeBundle')
                    : chosenRowCount > 0 ? `${chosenRowCount}/${entry.rowCount}` : undefined
                  const showArrow = expandable && !(selectedOnly && whole)
                  const isOpen = showArrow && (filter ? !filter.folded.has(packageName)
                    : entry.matchedRows ? !foldedMatches.has(packageName) : opened.has(packageName))
                  return (
                    <li
                      key={packageName}
                      className="dsh-atlas-dev-picker-package"
                      data-atlas-dev-collection-package={packageName}
                      data-open={isOpen ? '' : undefined}
                    >
                      <div className="dsh-atlas-dev-picker-row">
                        <PickerChoice
                          shown={shown}
                          pressed={chosenRowCount > 0 ? 'mixed' : whole}
                          disabled={locked || (selectedOnly && !whole)}
                          context={!bundle.enabled && toggle == null ? t('collectionBundleDisabled') : undefined}
                          badge={badge}
                          onClick={() => { toggleMember({ kind: 'bundle', packageName }) }}
                        />
                        {toggle}
                        {showArrow && (
                          <button
                            type="button"
                            className="dsh-atlas-dev-picker-expand"
                            aria-expanded={isOpen}
                            aria-label={t('collectionShowRows', { name: shown.title })}
                            data-atlas-dev-collection-rows={packageName}
                            onClick={() => { toggleOpened(packageName, entry.matchedRows) }}
                          >
                            <IconChevronRightOutlineRegular size={16} className="dsh-atlas-dev-chevron" aria-hidden />
                          </button>
                        )}
                      </div>
                      {isOpen && whole && (
                        <p className="dsh-atlas-dev-editor-hint dsh-atlas-dev-picker-included">{t('collectionWholeHint')}</p>
                      )}
                      {isOpen && (
                        <ul className="dsh-atlas-dev-picker-rows">
                          {rows.map(({ shown: row, chosen }) => (
                            <li key={row.id} className="dsh-atlas-dev-picker-row" data-atlas-dev-collection-row={`${packageName}#${row.id}`}>
                              <PickerChoice
                                shown={row}
                                pressed={whole || chosen}
                                disabled={locked || whole}
                                hint={whole ? t('collectionRowInBundle') : undefined}
                                onClick={() => { toggleMember({ kind: 'row', packageName, rowId: row.id }) }}
                              />
                              {switches.row(row.bundle, row.id, row.title)}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
            {stale.length > 0 && (
              <div className="dsh-atlas-dev-editor-field" data-atlas-dev-collection-stale-list="">
                <span className="dsh-atlas-dev-editor-label">{t('collectionUnavailableMembers')}</span>
                <ul className="dsh-atlas-dev-picker">
                  {stale.map(([key, target]) => {
                    const shown = display(target)
                    return (
                      <li key={key} className="dsh-atlas-dev-picker-row" data-atlas-dev-collection-stale={key}>
                        <PickerChoice
                          shown={shown}
                          context={shown.parent}
                          pressed
                          disabled={locked}
                          onClick={() => { toggleMember(target) }}
                        />
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </div>

          {prerequisites.length > 0 && (
            <p className="dsh-atlas-dev-editor-hint" data-atlas-dev-collection-prerequisites="">
              {t('collectionPrerequisiteNote', { names: prerequisites.map(bundleTitle).join(', ') })}
            </p>
          )}
          {excess > 0 ? (
            <p className="dsh-atlas-dev-editor-error" role="alert">
              {t('collectionOverLimit', { limit: COLLECTION_MEMBER_LIMIT, count: excess })}
            </p>
          ) : error !== undefined && (
            <p className="dsh-atlas-dev-editor-error" role="alert">{t(error)}</p>
          )}
        </div>
      </Modal>
      {editing !== undefined && (
        <Modal
          open={confirmDelete}
          onClose={() => { if (!saving) setConfirmDelete(false) }}
          title={t('collectionDeleteTitle', { name: editing.name })}
          closeLabel={t('collectionClose')}
          description={t('collectionDeleteDescription')}
          footer={(
            <>
              <Button variant="outline" disabled={saving} onClick={() => { setConfirmDelete(false) }}>
                {t('collectionCancel')}
              </Button>
              <Button
                variant="primary"
                className="dsh-atlas-dev-danger-fill"
                data-atlas-dev-collection-delete-confirm=""
                disabled={writeDisabled}
                onClick={() => { void remove() }}
              >
                {t('collectionDelete')}
              </Button>
            </>
          )}
        />
      )}
    </>
  )
}

export interface CollectionsState {
  readonly snapshot?: CollectionsSnapshot
  readonly collections: readonly CollectionView[]
  readonly loading: boolean
  readonly loadError?: CollectionsErrorCode
  /** A read, a save or a batch is under way. Nothing else may write meanwhile. */
  readonly busy: boolean
  readonly display: DisplayResolver
  readonly progress: (id: string) => CollectionProgress
  readonly toggle: (collection: CollectionView, command: CollectionCommand) => void
  readonly dismiss: (operationId: string) => void
  readonly reload: () => void
  readonly edit: (request: EditorRequest) => void
  /** The open editor. It lives above the pages, so it survives a change of page. */
  readonly editor: (props: {
    readonly switches: PluginSwitches
    readonly inventoryRetry: ReactNode
    readonly canOperate: boolean
    readonly disabled: boolean
  }) => ReactNode
}

export function useCollections({ t, resolveText, bundleMeta, refreshToken, onChanged, onCreated }: {
  readonly t: TranslateFn
  readonly resolveText: ResolveTextFn
  readonly bundleMeta: ReadonlyMap<string, BundleInfo>
  readonly refreshToken: number
  readonly onChanged: () => void
  readonly onCreated: (id: string) => void
}): CollectionsState {
  const [snapshot, setSnapshot] = useState<CollectionsSnapshot>()
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<CollectionsErrorCode>()
  const [requesting, setRequesting] = useState<PendingToggle>()
  const [actionError, setActionError] = useState<{ readonly collectionId: string; readonly label: DevLabelKey }>()
  const [editor, setEditor] = useState<EditorRequest>()
  const [saving, setSaving] = useState(false)
  const [dismissedOperationId, setDismissedOperationId] = useState<string>()
  // Operations this panel watched run; an earlier finished operation from another visit stays quiet.
  const watchedOperations = useRef(new Set<string>())
  const lastFinishedOperationId = useRef<string | undefined>(undefined)

  const refreshSnapshot = useCallback(async (signal?: AbortSignal): Promise<void> => {
    const response = await fetchCollectionsSnapshot(signal)
    if (signal?.aborted) return
    if (response.ok) {
      setSnapshot(response.value)
      setLoadError(undefined)
    } else {
      setLoadError(response.error)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    void refreshSnapshot(controller.signal)
    return () => { controller.abort() }
  }, [refreshToken, refreshSnapshot])

  // Keep the Host's audit results intact. The row already explains hidden members, so progress and
  // alerts only cover the targets the user asked to switch.
  const operation = useMemo(() => {
    const current = snapshot?.operation
    return current && { ...current, results: current.results.filter(result => result.reason !== 'hidden') }
  }, [snapshot?.operation])
  const operationRunning = operation?.state === 'running'
  const busy = loading || saving || requesting !== undefined || operationRunning

  useEffect(() => {
    if (operation?.state === 'running') watchedOperations.current.add(operation.id)
  }, [operation?.id, operation?.state])

  useEffect(() => {
    if (!operationRunning || operation === undefined) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const poll = async (): Promise<void> => {
      const response = await fetchCollectionOperation()
      if (cancelled) return
      if (!response.ok) {
        timer = setTimeout(() => { void poll() }, 500)
        return
      }
      const current = response.value
      if (current === null) {
        // The Host no longer reports the operation, for example after a bundle change reloaded it:
        // the fresh snapshot is the outcome.
        void refreshSnapshot()
        return
      }
      setSnapshot(previous => previous === undefined ? previous : { ...previous, operation: current })
      if (current.state === 'running') {
        timer = setTimeout(() => { void poll() }, 250)
      }
    }
    timer = setTimeout(() => { void poll() }, 150)
    return () => {
      cancelled = true
      if (timer !== undefined) clearTimeout(timer)
    }
  }, [operationRunning, operation?.id, refreshSnapshot])

  // A snapshot without the accepted operation already reflects its outcome, so the thumb can rest.
  useEffect(() => {
    if (requesting?.operationId === undefined) return
    if (operation?.id === requesting.operationId) return
    setRequesting(undefined)
  }, [operation?.id, requesting])

  useEffect(() => {
    if (operation === undefined || operation.state !== 'done') return
    if (lastFinishedOperationId.current === operation.id) return
    lastFinishedOperationId.current = operation.id
    void refreshSnapshot().then(() => {
      setRequesting(undefined)
      onChanged()
    })
  }, [operation, refreshSnapshot, onChanged])

  const bundleTitle = (packageName: string): string => {
    const info = bundleMeta.get(packageName)
    return (info?.meta?.title && resolveText(info.meta.title)) || packageName
  }

  const display: DisplayResolver = (target) => {
    const info = bundleMeta.get(target.packageName)
    const bundleIcon = typeof info?.meta?.icon === 'string' && info.meta.icon !== '' ? info.meta.icon : undefined
    if (target.kind === 'bundle') {
      return { title: bundleTitle(target.packageName), id: target.packageName, icon: bundleIcon, bundle: info }
    }
    const row = info?.rows?.find(candidate => candidate.rowId === target.rowId)
    const rowIcon = typeof row?.meta?.icon === 'string' && row.meta.icon !== '' ? row.meta.icon : undefined
    const icon = rowIcon ?? bundleIcon
    return {
      title: (row?.meta?.title && resolveText(row.meta.title)) || row?.moduleName || target.rowId,
      bundle: info,
      id: target.rowId,
      parent: bundleTitle(target.packageName),
      ...(icon !== undefined ? { icon } : {}),
    }
  }

  async function toggle(collection: CollectionView, command: CollectionCommand): Promise<void> {
    if (busy || collection.state === 'empty') return
    setRequesting({ collectionId: collection.id, command })
    setActionError(undefined)
    const response = await toggleCollection(collection.id, command)
    if (!response.ok) {
      setRequesting(undefined)
      setActionError({ collectionId: collection.id, label: errorLabel(response.error, 'collectionToggleFailed') })
      return
    }
    watchedOperations.current.add(response.value.id)
    setDismissedOperationId(undefined)
    setSnapshot(previous => previous === undefined ? previous : { ...previous, operation: response.value })
    setRequesting({ collectionId: collection.id, command, operationId: response.value.id })
  }

  const watched = operation !== undefined && watchedOperations.current.has(operation.id) ? operation : undefined
  const finishedIssues = watched?.state === 'done' && watched.id !== dismissedOperationId ? operationIssues(watched) : []

  function progress(id: string): CollectionProgress {
    const running = operation?.state === 'running' && operation.collectionId === id ? operation : undefined
    const pendingTarget = running?.command ?? (requesting?.collectionId === id ? requesting.command : undefined)
    const unfinished = watched?.collectionId === id && watched.state === 'done' && watched.id !== dismissedOperationId
      && (finishedIssues.length > 0 || watched.failure !== undefined)
    return {
      ...(pendingTarget !== undefined ? { pendingTarget } : {}),
      ...(running !== undefined ? { running } : {}),
      ...(unfinished ? { issues: { operation: watched, results: finishedIssues } } : {}),
      ...(actionError?.collectionId === id ? { error: actionError.label } : {}),
    }
  }

  return {
    ...(snapshot !== undefined ? { snapshot } : {}),
    ...(loadError !== undefined ? { loadError } : {}),
    collections: snapshot?.collections ?? [],
    loading,
    busy,
    display,
    progress,
    toggle: (collection, command) => { void toggle(collection, command) },
    dismiss: setDismissedOperationId,
    reload: () => { void refreshSnapshot() },
    edit: setEditor,
    editor: ({ switches, inventoryRetry, canOperate, disabled }) => editor !== undefined && snapshot !== undefined && (
      <CollectionEditor
        key={editor.mode === 'edit' ? editor.collection.id : 'new'}
        request={editor}
        catalog={snapshot.catalog}
        display={display}
        bundleTitle={bundleTitle}
        switches={switches}
        inventoryRetry={inventoryRetry}
        disabled={disabled || busy}
        canOperate={canOperate}
        saving={saving}
        setSaving={setSaving}
        t={t}
        onClose={() => { setEditor(undefined) }}
        onSaved={(next) => {
          setSnapshot(next)
          setEditor(undefined)
          const created = editor.mode === 'new'
            && next.collections.find(({ id }) => !snapshot.collections.some(known => known.id === id))
          if (created) onCreated(created.id)
        }}
      />
    ),
  }
}
