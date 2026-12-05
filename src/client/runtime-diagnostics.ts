/**
 * Runtime slot crash/abdication, client module import-error, and passive
 * `long-animation-frame` diagnostics store for `@miorin/dsh-atlas-dev`.
 *
 * Uses only official public DSH Client APIs (`ctx.slots.onEntryError`,
 * `ctx.slots.snapshot`, optional `ctx.get('modules')`, and standard browser
 * `PerformanceObserver`) and degrades cleanly when any optional hook is absent.
 */

import type { Context } from '@deepseek-ai/cordis'
import type { ClientRemote } from '@deepseek-ai/dsh-api-remotes/client'
import type { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { LiveCompositionNode, LiveSlotNode, LiveSlotOccupant, StoredEntry, StoredFactory } from '@deepseek-ai/dsh-client-ui-slots'

export type SlotFaultKind = 'slot-retired' | 'slot-crash' | 'module-error' | 'long-frame'

export interface SlotFaultRecord {
  readonly id: string
  readonly kind: SlotFaultKind
  readonly packageName?: string
  readonly slotKey?: string
  readonly message: string
  readonly stackLine?: string
  readonly count: number
  readonly maxDurationMs?: number
  readonly updatedAt: number
}

export interface RuntimeDiagnosticsSnapshot {
  readonly records: readonly SlotFaultRecord[]
  readonly hardFaultCount: number
  readonly warningCount: number
  readonly faultRevision: number
  readonly overlayDismissedAtRevision: number
  readonly showOverlayPill: boolean
}

export interface RuntimeDiagnosticsStore {
  getSnapshot(): RuntimeDiagnosticsSnapshot
  subscribe(listener: () => void): () => void
  forTarget(packageName: string, memberName?: string): readonly SlotFaultRecord[]
  dismissOverlay(): void
  clearRecords(): void
  refresh(): void
  dispose(): void
}

interface ClientModulesLike {
  readonly manifest?: {
    readonly plugins?: ReadonlyArray<{ readonly id: string }>
  }
  importError?(id: string): Error | undefined
}

interface LongAnimationFrameScript {
  readonly sourceURL?: string
  readonly invoker?: string
}

interface LongAnimationFrameEntry {
  readonly duration: number
  readonly blockingDuration?: number
  readonly startTime: number
  readonly scripts?: readonly LongAnimationFrameScript[]
}

export type DiagnosticsContext = Pick<Context, 'on'> & Partial<Pick<Context, 'get'>> & {
  readonly slots: Pick<SlotRegistry, 'register' | 'inject'> & Partial<Pick<SlotRegistry, 'onEntryError' | 'snapshot'>>
  readonly remote?: Pick<ClientRemote, '$on'>
}

const MAX_RECORDS = 50
const LONG_FRAME_BLOCKING_MS = 100
const LONG_FRAME_WINDOW_MS = 15_000
const LONG_FRAME_MIN_HITS = 3

/** Extract npm package name (`@scope/pkg` or `pkg`) from a registrant or slot id/key string. */
export function normalizePackageName(value: string | undefined): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  // Strip `:sub-id` suffixes used by slot ids like `@miorin/dsh-atlas-dev:diagnostics`
  const colon = trimmed.indexOf(':')
  const base = colon > 0 ? trimmed.slice(0, colon) : trimmed
  if (base.startsWith('@')) {
    const parts = base.split('/')
    return parts.length >= 2 && parts[0].length > 1 && parts[1].length > 0
      ? `${parts[0]}/${parts[1]}`
      : base
  }
  const slash = base.indexOf('/')
  return slash === -1 ? base : base.slice(0, slash)
}

function isLikelyPackageName(value: string | undefined): boolean {
  if (typeof value !== 'string') return false
  if (/^@[^/\s]+\/[^/\s:]+/.test(value)) return true
  return /^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/.test(value)
}

/**
 * Resolve the most informative plugin identifier from a slot registration or snapshot
 * occupant. In production DSH web bundles, `fiber.name` (`registrant`) may be a minified
 * wrapper symbol such as `"WC"`, so prefer package-shaped `registrant`, then `options.id` /
 * `options.key`, then unambiguous script URLs from the error stack.
 */
export function resolveRegistrationIdentity(
  registrant: string | undefined,
  id: string | undefined,
  key: string | undefined,
  stackLine?: string,
): string | undefined {
  const fromRegistrant = normalizePackageName(registrant)
  if (isLikelyPackageName(fromRegistrant)) return fromRegistrant
  const fromId = normalizePackageName(id)
  if (isLikelyPackageName(fromId)) return fromId
  const fromKey = normalizePackageName(key)
  if (isLikelyPackageName(fromKey)) return fromKey
  const fromStack = extractPluginFromScriptUrl(stackLine)
  if (fromStack !== undefined) return fromStack
  return fromId ?? fromKey ?? fromRegistrant
}

/**
 * Attribute a browser script URL to a single DSH plugin package when unambiguous.
 * Multi-plugin combo URLs (`??a/client.js,b/client.js`) return `undefined` to avoid
 * blaming an unrelated neighbor in the same startup combo.
 */
export function extractPluginFromScriptUrl(sourceUrl: string | undefined): string | undefined {
  if (typeof sourceUrl !== 'string' || sourceUrl === '') return undefined
  const comboMatch = /\/plugins\/\?\?([^&?#]+)/.exec(sourceUrl)
  if (comboMatch !== null) {
    const items = comboMatch[1].split(',').filter(Boolean)
    if (items.length !== 1) return undefined
    const single = /^((?:@[^/]+\/)?[^/]+)\/client(?:\.[^/]+)?\.js$/.exec(items[0])
    return single ? normalizePackageName(single[1]) : undefined
  }
  const directMatch = /\/plugins\/((?:@[^/?#]+\/)?[^/?#]+)\/client(?:\.[^/?#]+)?\.js(?:[?#]|$)/.exec(sourceUrl)
  return directMatch ? normalizePackageName(directMatch[1]) : undefined
}

/** Extract the first meaningful stack frame line from an Error value. */
export function formatFirstStackLine(error: unknown): string | undefined {
  if (!(error instanceof Error) || typeof error.stack !== 'string') return undefined
  const lines = error.stack
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
  return lines.find(line => line.startsWith('at ')) ?? lines[1]
}

function cellKeyOf(slot: LiveSlotNode, occ: LiveSlotOccupant, index: number): string {
  if (slot.kind === 'single') return 'single'
  if (slot.kind === 'keyed') return `key:${occ.key ?? ''}`
  if (slot.kind === 'list') return `id:${occ.id ?? ''}`
  if (slot.kind === 'hoc') return `hoc:${JSON.stringify([occ.key ?? null, occ.id ?? null])}`
  return `chain:${index}`
}

export interface SnapshotAbdication {
  readonly slotKey: string
  readonly packageName?: string
  readonly cell: string
}

/**
 * Find occupants retired by crash in a `ctx.slots.snapshot()` tree.
 * Shadowed lower-precedence entries (behind an earlier `active: true` occupant in the
 * same cell) are NOT abdicated and are ignored.
 */
export function findAbdicatedOccupants(nodes: readonly LiveCompositionNode[]): SnapshotAbdication[] {
  const found: SnapshotAbdication[] = []
  const walkSlot = (slot: LiveSlotNode) => {
    const winnerSeen = new Set<string>()
    slot.occupants.forEach((occ, index) => {
      const cell = cellKeyOf(slot, occ, index)
      if (occ.active) {
        winnerSeen.add(cell)
      } else if (!winnerSeen.has(cell)) {
        found.push({
          slotKey: slot.name,
          packageName: resolveRegistrationIdentity(occ.registrant, occ.id, occ.key),
          cell,
        })
      }
    })
    for (const child of slot.children) walkSlot(child)
  }

  for (const node of nodes) {
    if (node.type === 'factory') {
      for (const child of node.children) walkSlot(child)
    } else {
      walkSlot(node)
    }
  }
  return found
}

function isHardFault(kind: SlotFaultKind): boolean {
  return kind === 'slot-retired' || kind === 'slot-crash' || kind === 'module-error'
}

function matchesTarget(record: SlotFaultRecord, packageName: string, memberName?: string): boolean {
  if (record.packageName === undefined) return false
  if (memberName !== undefined) {
    return record.packageName === memberName
  }
  return record.packageName === packageName
}

export function createRuntimeDiagnosticsStore(
  ctx: DiagnosticsContext,
  options: { readonly now?: () => number } = {},
): RuntimeDiagnosticsStore {
  const now = options.now ?? (() => Date.now())
  const listeners = new Set<() => void>()
  const records = new Map<string, SlotFaultRecord>()
  const longFrameHits = new Map<string, Array<{ readonly at: number; readonly durationMs: number }>>()
  let faultRevision = 0
  let overlayDismissedAtRevision = 0
  let disposed = false
  let reconcileScheduled = false

  const buildSnapshot = (): RuntimeDiagnosticsSnapshot => {
    const sorted = [...records.values()].sort((a, b) => {
      const aHard = isHardFault(a.kind) ? 0 : 1
      const bHard = isHardFault(b.kind) ? 0 : 1
      if (aHard !== bHard) return aHard - bHard
      return b.updatedAt - a.updatedAt || a.id.localeCompare(b.id)
    })
    const hardFaultCount = sorted.filter(r => isHardFault(r.kind)).length
    const warningCount = sorted.length - hardFaultCount
    return {
      records: sorted,
      hardFaultCount,
      warningCount,
      faultRevision,
      overlayDismissedAtRevision,
      showOverlayPill: hardFaultCount > 0 && overlayDismissedAtRevision < faultRevision,
    }
  }

  let snapshot: RuntimeDiagnosticsSnapshot = buildSnapshot()

  const emit = () => {
    if (disposed) return
    snapshot = buildSnapshot()
    for (const listener of listeners) listener()
  }

  const pruneOverflow = () => {
    while (records.size > MAX_RECORDS) {
      const oldestKey = records.keys().next().value
      if (oldestKey === undefined) break
      records.delete(oldestKey)
    }
  }

  const upsertRecord = (
    id: string,
    next: Omit<SlotFaultRecord, 'id' | 'count' | 'updatedAt'>,
    incrementCount: boolean,
  ): boolean => {
    const prev = records.get(id)
    const timestamp = now()
    if (prev === undefined) {
      records.set(id, { ...next, id, count: 1, updatedAt: timestamp })
      pruneOverflow()
      if (isHardFault(next.kind)) faultRevision += 1
      return true
    }
    const nextCount = incrementCount ? prev.count + 1 : prev.count
    const nextMax = next.maxDurationMs !== undefined
      ? Math.max(prev.maxDurationMs ?? 0, next.maxDurationMs)
      : prev.maxDurationMs
    const changed =
      prev.count !== nextCount
      || prev.message !== next.message
      || prev.stackLine !== next.stackLine
      || prev.maxDurationMs !== nextMax
    if (!changed) return false
    records.set(id, {
      ...prev,
      ...next,
      id,
      count: nextCount,
      ...(nextMax !== undefined ? { maxDurationMs: nextMax } : {}),
      updatedAt: timestamp,
    })
    return true
  }

  const reconcileSnapshotAndModules = () => {
    if (disposed) return
    let changed = false

    // 1. Reconcile abdicated slots from `ctx.slots.snapshot()`
    if (typeof ctx.slots.snapshot === 'function') {
      let nodes: readonly LiveCompositionNode[] = []
      try {
        nodes = ctx.slots.snapshot()
      } catch {
        nodes = []
      }
      const abdicated = findAbdicatedOccupants(nodes)
      const activeAbdicationKeys = new Set<string>()
      for (const item of abdicated) {
        const slotPkgKey = `${item.slotKey}::${item.packageName ?? ''}`
        activeAbdicationKeys.add(slotPkgKey)
        // Skip adding a generic snapshot record if onEntryError already captured a detailed error
        const hasDetailed = [...records.values()].some(
          r => r.kind === 'slot-retired' && r.slotKey === item.slotKey && (r.packageName ?? '') === (item.packageName ?? ''),
        )
        if (!hasDetailed) {
          const id = `snapshot-retired::${slotPkgKey}::${item.cell}`
          if (upsertRecord(id, {
            kind: 'slot-retired',
            packageName: item.packageName,
            slotKey: item.slotKey,
            message: `Retired from "${item.slotKey}"`,
          }, false)) {
            changed = true
          }
        }
      }

      // Drop stale retired records once the slot entry has been removed/reloaded
      for (const [id, rec] of [...records.entries()]) {
        if (rec.kind !== 'slot-retired' || rec.slotKey === undefined) continue
        const slotPkgKey = `${rec.slotKey}::${rec.packageName ?? ''}`
        if (!activeAbdicationKeys.has(slotPkgKey)) {
          records.delete(id)
          changed = true
        }
      }
    }

    // 2. Reconcile client module load/materialization errors from optional `ctx.get('modules')`
    const modules = typeof ctx.get === 'function' ? ctx.get('modules') as ClientModulesLike | undefined : undefined
    if (modules && typeof modules.importError === 'function' && Array.isArray(modules.manifest?.plugins)) {
      const liveModuleErrorIds = new Set<string>()
      for (const row of modules.manifest.plugins) {
        let err: Error | undefined
        try {
          err = modules.importError(row.id)
        } catch {
          err = undefined
        }
        if (!err) continue
        const packageName = normalizePackageName(row.id)
        const id = `module-error::${row.id}`
        liveModuleErrorIds.add(id)
        const message = err instanceof Error ? err.message : String(err)
        if (upsertRecord(id, {
          kind: 'module-error',
          packageName,
          message,
          stackLine: formatFirstStackLine(err),
        }, false)) {
          changed = true
        }
      }
      for (const [id, rec] of [...records.entries()]) {
        if (rec.kind === 'module-error' && !liveModuleErrorIds.has(id)) {
          records.delete(id)
          changed = true
        }
      }
    }

    if (changed) emit()
  }

  const scheduleReconcile = () => {
    if (disposed || reconcileScheduled) return
    reconcileScheduled = true
    queueMicrotask(() => {
      reconcileScheduled = false
      reconcileSnapshotAndModules()
    })
  }

  const onEntryError = (
    slotKey: string,
    registration: StoredEntry | StoredFactory,
    error: unknown,
    info: { abdicated: boolean },
  ) => {
    if (disposed) return
    const opts = registration && 'options' in registration ? registration.options : undefined
    const message = error instanceof Error ? error.message : String(error)
    const stackLine = formatFirstStackLine(error)
    const packageName = resolveRegistrationIdentity(
      registration?.registrant,
      opts?.id,
      opts?.key,
      stackLine,
    )
    const kind: SlotFaultKind = info?.abdicated ? 'slot-retired' : 'slot-crash'
    // Remove generic snapshot placeholder if detailed error arrived for the same slot+package
    for (const [existingId, rec] of [...records.entries()]) {
      if (
        existingId.startsWith('snapshot-retired::')
        && rec.slotKey === slotKey
        && (rec.packageName ?? '') === (packageName ?? '')
      ) {
        records.delete(existingId)
      }
    }
    const id = `${kind}::${packageName ?? ''}::${slotKey}::${message}`
    if (upsertRecord(id, { kind, packageName, slotKey, message, stackLine }, true)) {
      emit()
    }
  }

  const disposeEntryError = typeof ctx.slots.onEntryError === 'function'
    ? ctx.slots.onEntryError(onEntryError)
    : () => {}

  const disposeSlotsChanged = ctx.on('slots/changed' as never, scheduleReconcile as never)
  const disposePluginChanged = typeof ctx.remote?.$on === 'function'
    ? ctx.remote.$on('plugin-manager/changed', scheduleReconcile)
    : () => {}

  let perfObserver: PerformanceObserver | undefined
  try {
    const PerfObs = globalThis.PerformanceObserver as (typeof PerformanceObserver & {
      supportedEntryTypes?: readonly string[]
    }) | undefined
    if (typeof PerfObs === 'function' && Array.isArray(PerfObs.supportedEntryTypes)
      && PerfObs.supportedEntryTypes.includes('long-animation-frame')) {
      perfObserver = new PerfObs(list => {
        if (disposed) return
        const currentTime = now()
        let changed = false
        for (const rawEntry of list.getEntries()) {
          const entry = rawEntry as unknown as LongAnimationFrameEntry
          const blocking = typeof entry.blockingDuration === 'number'
            ? entry.blockingDuration
            : Math.max(0, (entry.duration ?? 0) - 50)
          if (blocking < LONG_FRAME_BLOCKING_MS) continue
          const attributed = new Set<string>()
          for (const script of entry.scripts ?? []) {
            const pkg = extractPluginFromScriptUrl(script.sourceURL)
            if (pkg !== undefined) attributed.add(pkg)
          }
          for (const pkg of attributed) {
            const hits = (longFrameHits.get(pkg) ?? []).filter(h => currentTime - h.at <= LONG_FRAME_WINDOW_MS)
            hits.push({ at: currentTime, durationMs: Math.round(blocking) })
            longFrameHits.set(pkg, hits)
            if (hits.length >= LONG_FRAME_MIN_HITS) {
              const maxDurationMs = Math.max(...hits.map(h => h.durationMs))
              const id = `long-frame::${pkg}`
              if (upsertRecord(id, {
                kind: 'long-frame',
                packageName: pkg,
                message: `${hits.length} blocking frames (max ${maxDurationMs} ms)`,
                maxDurationMs,
              }, false)) {
                // Keep exact window hit count
                const existing = records.get(id)
                if (existing) {
                  records.set(id, { ...existing, count: hits.length, maxDurationMs })
                }
                changed = true
              }
            }
          }
        }
        if (changed) emit()
      })
      perfObserver.observe({ type: 'long-animation-frame', buffered: true })
    }
  } catch {
    perfObserver = undefined
  }

  // Initial synchronous reconcile catches pre-mount boot abdications and module import errors
  reconcileSnapshotAndModules()

  return {
    getSnapshot() {
      return snapshot
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    forTarget(packageName, memberName) {
      return snapshot.records.filter(rec => matchesTarget(rec, packageName, memberName))
    },
    dismissOverlay() {
      if (disposed || overlayDismissedAtRevision === faultRevision) return
      overlayDismissedAtRevision = faultRevision
      emit()
    },
    clearRecords() {
      if (disposed) return
      records.clear()
      longFrameHits.clear()
      overlayDismissedAtRevision = faultRevision
      reconcileSnapshotAndModules()
      emit()
    },
    refresh() {
      reconcileSnapshotAndModules()
    },
    dispose() {
      if (disposed) return
      disposed = true
      perfObserver?.disconnect()
      perfObserver = undefined
      disposePluginChanged()
      disposeSlotsChanged()
      disposeEntryError()
      listeners.clear()
      records.clear()
      longFrameHits.clear()
    },
  }
}
