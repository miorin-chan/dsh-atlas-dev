import type { BundleInfo } from '@deepseek-ai/dsh-api-remotes/client'
import { Button, Input, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import {
  assertCollectionMembers,
  normalizeCollectionName,
  targetKey,
  type CollectionBlockReason,
  type CollectionCommand,
  type CollectionOperationResult,
  type CollectionsErrorCode,
  type CollectionsSnapshot,
  type CollectionState,
  type CollectionTarget,
  type CollectionView,
} from '../lib/collection-types.js'
import type { DevLabelKey } from './labels.js'
import type { ResolveTextFn, TranslateFn } from './local-dev-detail.js'
import {
  deleteCollection,
  fetchCollectionOperation,
  fetchCollectionsSnapshot,
  saveCollection,
  toggleCollection,
} from './collections-api.js'

interface EditorDraft {
  readonly mode: 'new' | 'edit'
  readonly id?: string
  readonly expectedRevision?: number
  readonly name: string
  readonly search: string
  readonly selected: ReadonlyMap<string, CollectionTarget>
}

interface PluginsCollectionsProps {
  readonly t: TranslateFn
  readonly resolveText: ResolveTextFn
  readonly bundleMeta: ReadonlyMap<string, BundleInfo>
  readonly canOperate: boolean
  readonly disabled: boolean
  readonly refreshToken: number
  readonly onBusyChange: (busy: boolean) => void
  readonly onChanged: () => void
}

function collectionStateLabel(state: CollectionState, t: TranslateFn): string {
  switch (state) {
    case 'on': return t('collectionStateOn')
    case 'off': return t('collectionStateOff')
    case 'mixed': return t('collectionStateMixed')
    case 'empty': return t('collectionStateEmpty')
  }
}

function resultOutcomeLabel(result: CollectionOperationResult, t: TranslateFn): string {
  switch (result.outcome) {
    case 'pending': return t('collectionOutcomePending')
    case 'applied': return t('collectionOutcomeApplied')
    case 'unchanged': return t('collectionOutcomeUnchanged')
    case 'skipped': return t('collectionOutcomeSkipped')
    case 'failed': return t('collectionOutcomeFailed')
    case 'overridden': return t('collectionOutcomeOverridden')
    case 'restart-required': return t('collectionOutcomeRestart')
    case 'not-run': return t('collectionOutcomeNotRun')
  }
}

function blockReasonLabel(reason: CollectionBlockReason, t: TranslateFn): string {
  switch (reason) {
    case 'self': return t('collectionReasonSelf')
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

function CollectionSwitch({
  name,
  state,
  disabled,
  onTarget,
  t,
}: {
  readonly name: string
  readonly state: CollectionState
  readonly disabled: boolean
  readonly onTarget: (target: CollectionCommand) => void
  readonly t: TranslateFn
}) {
  const [dragPosition, setDragPosition] = useState<number>()
  const [heldTarget, setHeldTarget] = useState<CollectionCommand>()
  const dragRef = useRef<{
    readonly pointerId: number
    readonly startX: number
    readonly left: number
    readonly width: number
  } | undefined>(undefined)
  const wasDisabledRef = useRef(disabled)
  const basePosition = state === 'on' ? 1 : state === 'off' ? 0 : state === 'mixed' ? 0.5 : 0
  const heldPosition = heldTarget === 'on' ? 1 : heldTarget === 'off' ? 0 : basePosition
  const position = dragPosition ?? heldPosition
  const inert = disabled || state === 'empty'

  useEffect(() => {
    if (heldTarget === undefined) {
      wasDisabledRef.current = disabled
      return
    }
    if (state === heldTarget || (wasDisabledRef.current && !disabled)) {
      setHeldTarget(undefined)
    }
    wasDisabledRef.current = disabled
  }, [disabled, heldTarget, state])

  function resetDrag(): void {
    dragRef.current = undefined
    setDragPosition(undefined)
  }

  function onPointerDown(event: ReactPointerEvent<HTMLSpanElement>): void {
    if (inert || event.button !== 0) return
    const rect = event.currentTarget.getBoundingClientRect()
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      left: rect.left ?? 0,
      width: rect.width,
    }
    event.currentTarget.setPointerCapture?.(event.pointerId)
    setDragPosition(basePosition)
  }

  function onPointerMove(event: ReactPointerEvent<HTMLSpanElement>): void {
    const drag = dragRef.current
    if (drag === undefined) return
    const delta = event.clientX - drag.startX
    const usable = Math.max(1, drag.width - 22)
    setDragPosition(Math.min(1, Math.max(0, basePosition + delta / usable)))
  }

  function onPointerUp(event: ReactPointerEvent<HTMLSpanElement>): void {
    const drag = dragRef.current
    if (drag === undefined) return
    const delta = event.clientX - drag.startX
    const release = () => {
      if (event.currentTarget.hasPointerCapture?.(drag.pointerId)) {
        event.currentTarget.releasePointerCapture?.(drag.pointerId)
      }
    }
    release()
    resetDrag()
    let target: CollectionCommand
    if (Math.abs(delta) >= Math.max(6, drag.width * 0.1)) {
      target = delta > 0 ? 'on' : 'off'
    } else {
      target = drag.startX < drag.left + drag.width / 2 ? 'off' : 'on'
    }
    if (state !== target) {
      setHeldTarget(target)
      onTarget(target)
    }
  }

  function choose(target: CollectionCommand, detail: number): void {
    // Pointer activation is resolved by the wrapper's pointer handlers above;
    // a pointer click's `detail` is nonzero, keyboard and assistive activation is zero.
    if (detail > 0) return
    if (inert || state === target) return
    setHeldTarget(target)
    onTarget(target)
  }

  const style = { '--dsh-atlas-dev-switch-pos': String(position) } as CSSProperties

  return (
    <span
      className="dsh-atlas-dev-triswitch"
      role="group"
      aria-label={t('collectionSwitchLabel', { name })}
      data-state={state}
      data-dragging={dragPosition !== undefined ? '' : undefined}
      data-atlas-dev-collection-switch={state}
      style={style}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={resetDrag}
    >
      <span className="dsh-atlas-dev-triswitch-track" aria-hidden="true">
        <span className="dsh-atlas-dev-triswitch-stop" />
        <span className="dsh-atlas-dev-triswitch-stop" />
        <span className="dsh-atlas-dev-triswitch-stop" />
        <span className="dsh-atlas-dev-triswitch-thumb" />
      </span>
      <button
        type="button"
        className="dsh-atlas-dev-triswitch-target dsh-atlas-dev-triswitch-off"
        aria-label={t('collectionTurnOff')}
        aria-disabled={inert || state === 'off'}
        disabled={inert}
        title={t('collectionSwitchHint')}
        data-atlas-dev-collection-target="off"
        onClick={event => { choose('off', event?.detail ?? 0) }}
      />
      <button
        type="button"
        className="dsh-atlas-dev-triswitch-target dsh-atlas-dev-triswitch-on"
        aria-label={t('collectionTurnOn')}
        aria-disabled={inert || state === 'on'}
        disabled={inert}
        title={t('collectionSwitchHint')}
        data-atlas-dev-collection-target="on"
        onClick={event => { choose('on', event?.detail ?? 0) }}
      />
      <span className="dsh-atlas-dev-sr-only">{collectionStateLabel(state, t)}</span>
    </span>
  )
}

export function PluginsCollections({
  t,
  resolveText,
  bundleMeta,
  canOperate,
  disabled,
  refreshToken,
  onBusyChange,
  onChanged,
}: PluginsCollectionsProps) {
  const headingId = useId()
  const nameId = useId()
  const [snapshot, setSnapshot] = useState<CollectionsSnapshot>()
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<CollectionsErrorCode>()
  const [localBusy, setLocalBusy] = useState(false)
  const [actionError, setActionError] = useState<DevLabelKey>()
  const [editor, setEditor] = useState<EditorDraft>()
  const [editorError, setEditorError] = useState<DevLabelKey>()
  const [deleteConfirm, setDeleteConfirm] = useState(false)
  const [dismissedOperationId, setDismissedOperationId] = useState<string>()
  const lastFinishedOperationId = useRef<string | undefined>(undefined)

  const refreshSnapshot = useCallback(async (signal?: AbortSignal): Promise<void> => {
    const response = await fetchCollectionsSnapshot(signal)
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
    void refreshSnapshot(controller.signal)
    return () => { controller.abort() }
  }, [refreshToken, refreshSnapshot])

  const operation = snapshot?.operation
  const operationRunning = operation?.state === 'running'
  const busy = localBusy || operationRunning === true

  useEffect(() => {
    onBusyChange(busy)
  }, [busy, onBusyChange])

  useEffect(() => {
    if (operationRunning !== true || operation === undefined) return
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
        setSnapshot(previous => previous === undefined ? previous : { ...previous, operation: undefined })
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

  useEffect(() => {
    if (operation === undefined || operation.state !== 'done') return
    if (lastFinishedOperationId.current === operation.id) return
    lastFinishedOperationId.current = operation.id
    void refreshSnapshot().then(() => { onChanged() })
  }, [operation, refreshSnapshot, onChanged])

  const bundleTitleOf = (packageName: string): string => {
    const info = bundleMeta.get(packageName)
    return info?.meta?.title ? resolveText(info.meta.title) : packageName
  }

  const rowTitleOf = (packageName: string, rowId: string): string => {
    const row = bundleMeta.get(packageName)?.rows?.find(candidate => candidate.rowId === rowId)
    if (row?.meta?.title) return resolveText(row.meta.title)
    return row?.moduleName ?? rowId
  }

  const targetLabel = (target: CollectionTarget): string => {
    const bundleTitle = bundleTitleOf(target.packageName)
    if (target.kind === 'bundle') return bundleTitle
    return `${bundleTitle} · ${rowTitleOf(target.packageName, target.rowId)}`
  }

  const catalog = snapshot?.catalog ?? []
  const selectableBundles = catalog.filter(bundle => bundle.blocked === undefined)
  const availableKeys = new Set<string>()
  for (const bundle of selectableBundles) {
    availableKeys.add(targetKey({ kind: 'bundle', packageName: bundle.packageName }))
    for (const row of bundle.rows) {
      if (row.blocked === undefined) {
        availableKeys.add(targetKey({ kind: 'row', packageName: bundle.packageName, rowId: row.rowId }))
      }
    }
  }
  const catalogByPackage = new Map(catalog.map(bundle => [bundle.packageName, bundle]))

  async function handleToggle(collection: CollectionView, command: CollectionCommand): Promise<void> {
    if (disabled || !canOperate || busy || collection.state === 'empty') return
    setLocalBusy(true)
    setActionError(undefined)
    try {
      const response = await toggleCollection(collection.id, command)
      if (!response.ok) {
        setActionError(errorLabel(response.error, 'collectionToggleFailed'))
        return
      }
      setDismissedOperationId(undefined)
      setSnapshot(previous => previous === undefined ? previous : { ...previous, operation: response.value })
    } finally {
      setLocalBusy(false)
    }
  }

  function openNew(): void {
    if (disabled || !canOperate || busy) return
    setEditorError(undefined)
    setDeleteConfirm(false)
    setEditor({ mode: 'new', name: '', search: '', selected: new Map() })
  }

  function openEdit(collection: CollectionView): void {
    if (disabled || !canOperate || busy) return
    setEditorError(undefined)
    setDeleteConfirm(false)
    setEditor({
      mode: 'edit',
      id: collection.id,
      expectedRevision: collection.revision,
      name: collection.name,
      search: '',
      selected: new Map(collection.members.map(member => [targetKey(member.target), member.target])),
    })
  }

  function closeEditor(): void {
    setEditor(undefined)
    setEditorError(undefined)
    setDeleteConfirm(false)
  }

  function updateSelection(update: (next: Map<string, CollectionTarget>) => void): void {
    setEditor(previous => {
      if (previous === undefined) return previous
      const next = new Map(previous.selected)
      update(next)
      return { ...previous, selected: next }
    })
    setEditorError(undefined)
  }

  function setBundleSelected(packageName: string, checked: boolean): void {
    updateSelection(next => {
      const key = targetKey({ kind: 'bundle', packageName })
      if (checked) {
        for (const [selectedKey, target] of [...next]) {
          if (target.kind === 'row' && target.packageName === packageName) next.delete(selectedKey)
        }
        next.set(key, { kind: 'bundle', packageName })
      } else {
        next.delete(key)
      }
    })
  }

  function setRowSelected(packageName: string, rowId: string, checked: boolean): void {
    updateSelection(next => {
      const rowKey = targetKey({ kind: 'row', packageName, rowId })
      if (checked) {
        next.delete(targetKey({ kind: 'bundle', packageName }))
        next.set(rowKey, { kind: 'row', packageName, rowId })
      } else {
        next.delete(rowKey)
      }
    })
  }

  function removeSelected(key: string): void {
    updateSelection(next => { next.delete(key) })
  }

  async function handleSave(): Promise<void> {
    if (editor === undefined || disabled || !canOperate || localBusy) return
    if (editor.name.trim() === '') {
      setEditorError('collectionNameRequired')
      return
    }
    if (editor.selected.size === 0) {
      setEditorError('collectionMembersRequired')
      return
    }
    const members = [...editor.selected.values()]
    try {
      const name = normalizeCollectionName(editor.name)
      assertCollectionMembers(members)
      setLocalBusy(true)
      setEditorError(undefined)
      try {
        const response = await saveCollection({
          ...(editor.id !== undefined ? { id: editor.id } : {}),
          name,
          members,
          ...(editor.expectedRevision !== undefined ? { expectedRevision: editor.expectedRevision } : {}),
        })
        if (!response.ok) {
          setEditorError(errorLabel(response.error, 'collectionSaveFailed'))
          return
        }
        setSnapshot(response.value)
        closeEditor()
      } finally {
        setLocalBusy(false)
      }
    } catch {
      setEditorError('collectionSaveFailed')
    }
  }

  async function handleDelete(): Promise<void> {
    if (editor?.mode !== 'edit' || editor.id === undefined || editor.expectedRevision === undefined) return
    if (disabled || !canOperate || localBusy) return
    setLocalBusy(true)
    setEditorError(undefined)
    try {
      const response = await deleteCollection(editor.id, editor.expectedRevision)
      if (!response.ok) {
        setEditorError(errorLabel(response.error, 'collectionDeleteFailed'))
        return
      }
      setSnapshot(response.value)
      closeEditor()
    } finally {
      setLocalBusy(false)
    }
  }

  const selectedEntries = editor === undefined ? [] : [...editor.selected.entries()]
  const staleSelected = selectedEntries.filter(([key]) => !availableKeys.has(key))
  const prerequisiteNames = [...new Set(
    selectedEntries
      .map(([, target]) => target)
      .filter((target): target is Extract<CollectionTarget, { kind: 'row' }> => target.kind === 'row')
      .filter(target => catalogByPackage.get(target.packageName)?.enabled === false)
      .map(target => target.packageName),
  )]

  const search = editor?.search.trim().toLowerCase() ?? ''
  const visiblePackages = selectableBundles.flatMap((bundle) => {
    const title = bundleTitleOf(bundle.packageName)
    const rows = bundle.rows.filter(row => row.blocked === undefined)
    const packageMatches = search === ''
      || title.toLowerCase().includes(search)
      || bundle.packageName.toLowerCase().includes(search)
    const visibleRows = packageMatches
      ? rows
      : rows.filter((row) => {
        const rowTitle = rowTitleOf(bundle.packageName, row.rowId).toLowerCase()
        return rowTitle.includes(search)
          || row.moduleName.toLowerCase().includes(search)
          || row.rowId.toLowerCase().includes(search)
      })
    if (!packageMatches && visibleRows.length === 0) return []
    return [{ bundle, title, rows: visibleRows }]
  })

  const controlsDisabled = disabled || busy || !canOperate
  const showOperation = operation !== undefined && operation.id !== dismissedOperationId

  return (
    <section
      className="dsh-atlas-dev-collections"
      aria-labelledby={headingId}
      data-atlas-dev-collections=""
    >
      <div className="dsh-atlas-dev-heading-row">
        <h4 className="dsh-atlas-dev-heading" id={headingId}>{t('collectionsTitle')}</h4>
        {snapshot?.available === true && canOperate && (
          <Button
            variant="outline"
            size="sm"
            className="dsh-atlas-dev-collection-new"
            data-atlas-dev-collection-new=""
            disabled={controlsDisabled || editor !== undefined}
            onClick={openNew}
          >
            {t('collectionNew')}
          </Button>
        )}
      </div>
      {!canOperate && snapshot?.available === true && (
        <p className="dsh-atlas-dev-status">{t('collectionReadDenied')}</p>
      )}
      {snapshot?.available === false && (
        <p className="dsh-atlas-dev-status">{t('collectionStorageUnavailable')}</p>
      )}
      {snapshot === undefined && loading && (
        <p className="dsh-atlas-dev-status">{t('collectionLoading')}</p>
      )}
      {snapshot === undefined && !loading && loadError !== undefined && (
        <div role="alert">
          <p className="dsh-atlas-dev-status" data-error="">
            {loadError === 'storage-unavailable' ? t('collectionStorageUnavailable') : t('collectionLoadFailed')}
          </p>
          <Button variant="outline" size="sm" onClick={() => { void refreshSnapshot() }}>
            {t('retry')}
          </Button>
        </div>
      )}
      {snapshot?.available === true && (
        <>
          {actionError !== undefined && (
            <p className="dsh-atlas-dev-status" data-error="" role="alert">{t(actionError)}</p>
          )}
          {showOperation && operation !== undefined && (
            <section
              className="dsh-atlas-dev-collection-operation"
              data-atlas-dev-collection-operation={operation.state}
              aria-label={t(operation.command === 'on' ? 'collectionOperationOn' : 'collectionOperationOff', { name: operation.collectionName })}
            >
              <div className="dsh-atlas-dev-collection-operation-head">
                <span className="dsh-atlas-dev-collection-operation-title">
                  {t(operation.command === 'on' ? 'collectionOperationOn' : 'collectionOperationOff', { name: operation.collectionName })}
                </span>
                <span className="dsh-atlas-dev-collection-outcome" data-outcome={operation.state === 'running' ? 'pending' : operation.failed ? 'failed' : 'applied'}>
                  {operation.state === 'running'
                    ? t('collectionOperationRunning')
                    : operation.failed
                      ? t('collectionOperationProblems')
                      : t('collectionOperationDone')}
                </span>
                {operation.state === 'done' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    data-atlas-dev-collection-dismiss=""
                    onClick={() => { setDismissedOperationId(operation.id) }}
                  >
                    {t('collectionDismiss')}
                  </Button>
                )}
              </div>
              {operation.failure !== undefined && (
                <p className="dsh-atlas-dev-status" data-error="" role="alert">{operation.failure}</p>
              )}
              <ul className="dsh-atlas-dev-collection-results">
                {operation.results.map((result, index) => {
                  const detail = resultDetail(result, t)
                  return (
                    <li
                      key={`${targetKey(result.target)}:${result.role}:${index}`}
                      className="dsh-atlas-dev-collection-result"
                      data-atlas-dev-collection-result={result.outcome}
                      data-role={result.role}
                    >
                      <span className="dsh-atlas-dev-collection-result-target">
                        {result.role === 'prerequisite'
                          ? t('collectionPrerequisiteItem', { name: targetLabel(result.target) })
                          : targetLabel(result.target)}
                      </span>
                      <span className="dsh-atlas-dev-collection-outcome" data-outcome={result.outcome}>
                        {resultOutcomeLabel(result, t)}
                      </span>
                      {detail !== undefined && (
                        <span className="dsh-atlas-dev-collection-result-detail">{detail}</span>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
          {snapshot.collections.length === 0 && editor === undefined && (
            <p className="dsh-atlas-dev-status">{t('collectionsEmpty')}</p>
          )}
          {snapshot.collections.some(collection => collection.state === 'mixed') && editor === undefined && (
            <p className="dsh-atlas-dev-status">{t('collectionDragHint')}</p>
          )}
          {snapshot.collections.length > 0 && (
            <ul className="dsh-atlas-dev-collections-list">
              {snapshot.collections.map(collection => {
                const totalValid = collection.onCount + collection.offCount
                return (
                  <li
                    key={collection.id}
                    className="dsh-atlas-dev-collection-row"
                    data-atlas-dev-collection={collection.id}
                    data-atlas-dev-collection-state={collection.state}
                  >
                    <div className="dsh-atlas-dev-collection-row-main">
                      <div className="dsh-atlas-dev-collection-copy">
                        <div className="dsh-atlas-dev-label">
                          <span>{collection.name}</span>
                          <span
                            className="dsh-atlas-dev-count"
                            data-partial={collection.state === 'mixed' ? '' : undefined}
                          >
                            {collection.onCount}/{totalValid}
                          </span>
                          {collection.unavailableCount > 0 && (
                            <Tag tone="warning" className="dsh-atlas-dev-tag">
                              {t('collectionStatusUnavailable', { count: collection.unavailableCount })}
                            </Tag>
                          )}
                          {collection.blockedCount > 0 && (
                            <Tag tone="warning" className="dsh-atlas-dev-tag">
                              {t('collectionStatusBlocked', { count: collection.blockedCount })}
                            </Tag>
                          )}
                        </div>
                        <p className="dsh-atlas-dev-status">
                          {collectionStateLabel(collection.state, t)}
                        </p>
                      </div>
                      <div className="dsh-atlas-dev-control">
                        <CollectionSwitch
                          name={collection.name}
                          state={collection.state}
                          disabled={controlsDisabled || editor !== undefined}
                          t={t}
                          onTarget={(command) => { void handleToggle(collection, command) }}
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          className="dsh-atlas-dev-collection-edit"
                          data-atlas-dev-collection-edit={collection.id}
                          disabled={controlsDisabled || editor !== undefined}
                          onClick={() => { openEdit(collection) }}
                        >
                          {t('collectionEdit')}
                        </Button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          {editor !== undefined && (
            <section
              className="dsh-atlas-dev-collection-editor"
              data-atlas-dev-collection-editor={editor.mode}
              aria-label={editor.mode === 'new' ? t('collectionNew') : t('collectionEdit')}
            >
              <div className="dsh-atlas-dev-collection-field">
                <label className="dsh-atlas-dev-field-label" htmlFor={nameId}>{t('collectionName')}</label>
                <Input
                  type="text"
                  id={nameId}
                  className="dsh-atlas-dev-collection-name"
                  value={editor.name}
                  placeholder={t('collectionNamePlaceholder')}
                  maxLength={80}
                  disabled={disabled || localBusy}
                  onChange={(event) => {
                    const name = event.currentTarget.value
                    setEditor(previous => previous === undefined ? previous : { ...previous, name })
                    setEditorError(undefined)
                  }}
                />
              </div>
              <div className="dsh-atlas-dev-collection-field">
                <h5 className="dsh-atlas-dev-collection-editor-title">{t('collectionMembers')}</h5>
                <Input
                  type="search"
                  className="dsh-atlas-dev-collection-search"
                  value={editor.search}
                  placeholder={t('collectionSearch')}
                  aria-label={t('collectionSearch')}
                  disabled={disabled || localBusy}
                  onChange={(event) => {
                    const nextSearch = event.currentTarget.value
                    setEditor(previous => previous === undefined ? previous : { ...previous, search: nextSearch })
                  }}
                />
                {visiblePackages.length === 0 ? (
                  <p className="dsh-atlas-dev-status">{t('collectionNoMatches')}</p>
                ) : (
                  <ul className="dsh-atlas-dev-collection-packages">
                    {visiblePackages.map(({ bundle, title, rows }) => {
                      const bundleKey = targetKey({ kind: 'bundle', packageName: bundle.packageName })
                      const bundleSelected = editor.selected.has(bundleKey)
                      return (
                        <li
                          key={bundle.packageName}
                          className="dsh-atlas-dev-collection-package"
                          data-atlas-dev-collection-package={bundle.packageName}
                        >
                          <div className="dsh-atlas-dev-collection-package-head">
                            <span className="dsh-atlas-dev-collection-package-title">{title}</span>
                            <label className="dsh-atlas-dev-collection-check">
                              <input
                                type="checkbox"
                                data-atlas-dev-collection-bundle={bundle.packageName}
                                checked={bundleSelected}
                                disabled={disabled || localBusy}
                                onChange={(event) => { setBundleSelected(bundle.packageName, event.currentTarget.checked) }}
                              />
                              <span>{t('collectionWholeBundle')}</span>
                            </label>
                          </div>
                          {!bundleSelected && rows.length > 0 && (
                            <ul className="dsh-atlas-dev-collection-rows">
                              {rows.map((row) => {
                                const rowKey = targetKey({ kind: 'row', packageName: bundle.packageName, rowId: row.rowId })
                                return (
                                  <li key={row.rowId}>
                                    <label className="dsh-atlas-dev-collection-check">
                                      <input
                                        type="checkbox"
                                        data-atlas-dev-collection-row={`${bundle.packageName}#${row.rowId}`}
                                        checked={editor.selected.has(rowKey)}
                                        disabled={disabled || localBusy}
                                        onChange={(event) => {
                                          setRowSelected(bundle.packageName, row.rowId, event.currentTarget.checked)
                                        }}
                                      />
                                      <span>{rowTitleOf(bundle.packageName, row.rowId)}</span>
                                    </label>
                                  </li>
                                )
                              })}
                            </ul>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
                {staleSelected.length > 0 && (
                  <div className="dsh-atlas-dev-collection-stale">
                    <h6 className="dsh-atlas-dev-collection-editor-subtitle">{t('collectionUnavailableMembers')}</h6>
                    <ul className="dsh-atlas-dev-collection-rows">
                      {staleSelected.map(([key, target]) => (
                        <li key={key}>
                          <label className="dsh-atlas-dev-collection-check">
                            <input
                              type="checkbox"
                              data-atlas-dev-collection-stale={key}
                              checked
                              disabled={disabled || localBusy}
                              onChange={() => { removeSelected(key) }}
                            />
                            <span>{targetLabel(target)}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
              {prerequisiteNames.length > 0 && (
                <p className="dsh-atlas-dev-status" data-atlas-dev-collection-prerequisites="">
                  {t('collectionPrerequisiteNote', { names: prerequisiteNames.map(bundleTitleOf).join(', ') })}
                </p>
              )}
              {editorError !== undefined && (
                <p className="dsh-atlas-dev-status" data-error="" role="alert">{t(editorError)}</p>
              )}
              <div className="dsh-atlas-dev-collection-editor-actions">
                <Button
                  variant="outline"
                  size="sm"
                  className="dsh-atlas-dev-collection-save"
                  data-atlas-dev-collection-save=""
                  disabled={disabled || localBusy || !canOperate}
                  onClick={() => { void handleSave() }}
                >
                  {t('collectionSave')}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  data-atlas-dev-collection-cancel=""
                  disabled={disabled || localBusy}
                  onClick={closeEditor}
                >
                  {t('collectionCancel')}
                </Button>
                {editor.mode === 'edit' && !deleteConfirm && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="dsh-atlas-dev-collection-delete"
                    data-atlas-dev-collection-delete=""
                    disabled={disabled || localBusy || !canOperate}
                    onClick={() => { setDeleteConfirm(true) }}
                  >
                    {t('collectionDelete')}
                  </Button>
                )}
              </div>
              {deleteConfirm && editor.mode === 'edit' && (
                <div className="dsh-atlas-dev-collection-delete-confirm" role="group">
                  <p className="dsh-atlas-dev-status" role="alert">
                    {t('collectionDeleteConfirm', { name: editor.name.trim() })}
                  </p>
                  <div className="dsh-atlas-dev-collection-editor-actions">
                    <Button
                      variant="outline"
                      size="sm"
                      data-atlas-dev-collection-delete-confirm=""
                      disabled={disabled || localBusy || !canOperate}
                      onClick={() => { void handleDelete() }}
                    >
                      {t('collectionDelete')}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={disabled || localBusy}
                      onClick={() => { setDeleteConfirm(false) }}
                    >
                      {t('collectionCancel')}
                    </Button>
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </section>
  )
}
