/**
 * Declarative runtime diagnostics store for `@miorin/dsh-atlas-dev`.
 *
 * Architecture:
 *   1. Raw collectors (inert until `start()` is invoked inside `ctx.effect`):
 *      - `ctx.slots.onEntryError` (crash evidence keyed by SlotCore's unique occupant key)
 *      - `ctx.slots.snapshot()` + `ctx.on('slots/changed')` (live retired cells)
 *      - `ctx.get('modules')`: `importError(id)` + `entries.state` failures & live HMR subscription
 *      - passive `PerformanceObserver` (`long-animation-frame`, single-plugin URLs only)
 *   2. Authoritative `PluginCatalog` attribution (maps minified `registrant`, `locale`,
 *      `options.id`/`key`, and aggregate members to verified canonical packages & openable bundles).
 *   3. Pure projection with explicit acknowledgement watermarks (`dismissedOverlaySeq` and
 *      `acknowledgedSeqById`) so clearing a fault never destroys crash evidence, never bumps
 *      `seq`, never re-opens a dismissed pill, and automatically resurfaces on recurrence.
 */

import type { Context } from '@deepseek-ai/cordis'
import type { BundleInfo } from '@deepseek-ai/dsh-api-remotes/client'
import type { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { LiveCompositionNode, LiveSlotNode, LiveSlotOccupant, StoredEntry, StoredFactory } from '@deepseek-ai/dsh-client-ui-slots'
import type { BundleLocalDevStatus } from '../lib/local-dev-types.js'
import {
  createPluginCatalog,
  extractPluginFromScriptUrl,
  matchesFaultTarget,
  resolveFaultAttribution,
  type FaultTargetQuery,
  type PluginCatalog,
  type RawFaultClues,
} from './plugin-catalog.js'

export type { FaultTargetQuery, PluginCatalog, RawFaultClues } from './plugin-catalog.js'
export { extractPluginFromScriptUrl } from './plugin-catalog.js'

export type SlotFaultKind = 'slot-retired' | 'slot-crash' | 'module-error' | 'long-frame'

export interface SlotFaultRecord {
  readonly id: string
  readonly seq: number
  readonly kind: SlotFaultKind
  readonly packageName?: string
  readonly bundleName?: string
  readonly displaySubject?: string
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
  readonly latestHardFaultSeq: number
  readonly dismissedOverlaySeq: number
  readonly showOverlayPill: boolean
}

export interface CatalogUpdate {
  readonly bundles?: readonly BundleInfo[]
  readonly overviewBundles?: readonly BundleLocalDevStatus[]
  readonly bundleStatus?: BundleLocalDevStatus
}

export interface RuntimeDiagnosticsStore {
  /** Attach runtime listeners and observers; returns an idempotent disposer for `ctx.effect`. */
  start(): () => void
  getSnapshot(): RuntimeDiagnosticsSnapshot
  subscribe(listener: () => void): () => void
  forTarget(target: FaultTargetQuery): readonly SlotFaultRecord[]
  dismissOverlay(): void
  acknowledgeAll(): void
  acknowledgeTarget(target: FaultTargetQuery): void
  updateCatalog(update: CatalogUpdate): void
  refresh(): void
}

interface ClientEntriesStateSnapshot {
  readonly syncing?: boolean
  readonly failures?: ReadonlyArray<{ readonly id: string; readonly message: string }>
}

interface ClientModulesLike {
  readonly manifest?: {
    readonly plugins?: ReadonlyArray<{ readonly id: string }>
  }
  readonly entries?: {
    readonly state?: {
      getSnapshot?(): ClientEntriesStateSnapshot | undefined
      subscribe?(listener: () => void): () => void
    }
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
}

interface CrashEvidence {
  readonly slotKey: string
  readonly clues: RawFaultClues
  readonly message: string
  readonly stackLine?: string
  readonly count: number
  readonly seq: number
  readonly updatedAt: number
}

interface ModuleFaultMeta {
  readonly message: string
  readonly stackLine?: string
  readonly seq: number
  readonly updatedAt: number
}

export interface SnapshotAbdication {
  readonly slotKey: string
  readonly occupantKey: string
  readonly registrant?: string
  readonly key?: string
  readonly id?: string
  readonly priority: number
  readonly cell: string
}

const MAX_TRANSIENT_CRASHES = 50
const LONG_FRAME_BLOCKING_MS = 100
const LONG_FRAME_WINDOW_MS = 15_000
const LONG_FRAME_MIN_HITS = 3

/**
 * Exact primary key for an abdicating `SlotCore` occupant (`single` / `keyed` / `list`).
 * Guaranteed unique per registration in `@deepseek-ai/dsh-client-ui-slots` regardless of
 * whether `registrant` was minified to a short symbol in production builds.
 */
export function slotOccupantKey(
  slotKey: string,
  key: string | undefined,
  id: string | undefined,
  priority: number | undefined,
): string {
  return `${slotKey}\u0000${key ?? ''}\u0000${id ?? ''}\u0000${priority ?? 0}`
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
        const priority = occ.priority ?? 0
        found.push({
          slotKey: slot.name,
          occupantKey: slotOccupantKey(slot.name, occ.key, occ.id, priority),
          ...(occ.registrant !== undefined ? { registrant: occ.registrant } : {}),
          ...(occ.key !== undefined ? { key: occ.key } : {}),
          ...(occ.id !== undefined ? { id: occ.id } : {}),
          priority,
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

function sameSnapshot(a: RuntimeDiagnosticsSnapshot, b: RuntimeDiagnosticsSnapshot): boolean {
  if (
    a.hardFaultCount !== b.hardFaultCount
    || a.warningCount !== b.warningCount
    || a.latestHardFaultSeq !== b.latestHardFaultSeq
    || a.dismissedOverlaySeq !== b.dismissedOverlaySeq
    || a.showOverlayPill !== b.showOverlayPill
    || a.records.length !== b.records.length
  ) {
    return false
  }
  for (let i = 0; i < a.records.length; i += 1) {
    const left = a.records[i]
    const right = b.records[i]
    if (
      left.id !== right.id
      || left.seq !== right.seq
      || left.kind !== right.kind
      || left.packageName !== right.packageName
      || left.bundleName !== right.bundleName
      || left.displaySubject !== right.displaySubject
      || left.slotKey !== right.slotKey
      || left.message !== right.message
      || left.stackLine !== right.stackLine
      || left.count !== right.count
      || left.maxDurationMs !== right.maxDurationMs
    ) {
      return false
    }
  }
  return true
}

function readModules(ctx: DiagnosticsContext): ClientModulesLike | undefined {
  if (typeof ctx.get !== 'function') return undefined
  try {
    return ctx.get('modules') as ClientModulesLike | undefined
  } catch {
    return undefined
  }
}

export function createRuntimeDiagnosticsStore(
  ctx: DiagnosticsContext,
  options: { readonly now?: () => number } = {},
): RuntimeDiagnosticsStore {
  const now = options.now ?? (() => Date.now())
  const listeners = new Set<() => void>()

  // Authoritative catalog inputs (updated independently of fault events)
  let catalogBundles: readonly BundleInfo[] = []
  const catalogStatuses = new Map<string, BundleLocalDevStatus>()
  let lastModuleIdSignature = ''
  let catalog: PluginCatalog = createPluginCatalog()

  // Orthogonal ground-truth observation stores (never degraded by UI Clear)
  let seqCounter = 0
  const retiredEvidence = new Map<string, CrashEvidence>()
  const snapshotRetiredMeta = new Map<string, { readonly seq: number; readonly updatedAt: number }>()
  const transientCrashes = new Map<string, CrashEvidence>()
  const moduleFaultMeta = new Map<string, ModuleFaultMeta>()
  const longFrameHits = new Map<string, Array<{ readonly at: number; readonly durationMs: number }>>()
  const longFrameMeta = new Map<string, { readonly seq: number; readonly updatedAt: number }>()

  // Explicit UI acknowledgement watermarks
  let dismissedOverlaySeq = 0
  const acknowledgedSeqById = new Map<string, number>()

  let started = false
  let disposed = false
  let refreshScheduled = false

  let snapshot: RuntimeDiagnosticsSnapshot = {
    records: [],
    hardFaultCount: 0,
    warningCount: 0,
    latestHardFaultSeq: 0,
    dismissedOverlaySeq: 0,
    showOverlayPill: false,
  }

  const nextSeq = (): number => {
    seqCounter += 1
    return seqCounter
  }

  const rebuildCatalog = (modules: ClientModulesLike | undefined, force = false) => {
    const moduleIds = Array.isArray(modules?.manifest?.plugins)
      ? modules.manifest.plugins.map(row => row.id)
      : []
    const sig = moduleIds.join('\u0000')
    if (!force && sig === lastModuleIdSignature) return
    lastModuleIdSignature = sig
    catalog = createPluginCatalog({
      moduleIds,
      bundles: catalogBundles,
      statuses: catalogStatuses,
    })
  }

  const pruneTransientOverflow = () => {
    while (transientCrashes.size > MAX_TRANSIENT_CRASHES) {
      const oldestKey = transientCrashes.keys().next().value
      if (oldestKey === undefined) break
      transientCrashes.delete(oldestKey)
      acknowledgedSeqById.delete(`slot-crash::${oldestKey}`)
    }
  }

  const recompute = () => {
    if (disposed) return
    const currentTime = now()
    const modules = readModules(ctx)
    rebuildCatalog(modules)

    // 1. Live retired slots from `ctx.slots.snapshot()`, enriched 1-to-1 by `retiredEvidence`
    const projected: SlotFaultRecord[] = []
    let snapshotAvailable = false
    let abdicated: SnapshotAbdication[] = []
    if (typeof ctx.slots.snapshot === 'function') {
      try {
        abdicated = findAbdicatedOccupants(ctx.slots.snapshot())
        snapshotAvailable = true
      } catch {
        abdicated = []
      }
    }

    const liveRetiredKeys = new Set(abdicated.map(item => item.occupantKey))
    if (snapshotAvailable) {
      for (const occKey of [...retiredEvidence.keys()]) {
        if (!liveRetiredKeys.has(occKey)) {
          retiredEvidence.delete(occKey)
          acknowledgedSeqById.delete(`slot-retired::${occKey}`)
        }
      }
      for (const occKey of [...snapshotRetiredMeta.keys()]) {
        if (!liveRetiredKeys.has(occKey)) {
          snapshotRetiredMeta.delete(occKey)
          acknowledgedSeqById.delete(`slot-retired::${occKey}`)
        }
      }
    }

    const emittedRetiredKeys = new Set<string>()
    for (const item of abdicated) {
      emittedRetiredKeys.add(item.occupantKey)
      const id = `slot-retired::${item.occupantKey}`
      const ev = retiredEvidence.get(item.occupantKey)
      if (ev !== undefined) {
        const mergedClues: RawFaultClues = {
          registrant: ev.clues.registrant ?? item.registrant,
          locale: ev.clues.locale,
          entryKey: ev.clues.entryKey ?? item.key,
          entryId: ev.clues.entryId ?? item.id,
          scriptUrl: ev.clues.scriptUrl,
        }
        const attr = resolveFaultAttribution(mergedClues, catalog)
        projected.push({
          id,
          seq: ev.seq,
          kind: 'slot-retired',
          ...attr,
          slotKey: item.slotKey,
          message: ev.message,
          ...(ev.stackLine !== undefined ? { stackLine: ev.stackLine } : {}),
          count: ev.count,
          updatedAt: ev.updatedAt,
        })
      } else {
        let meta = snapshotRetiredMeta.get(item.occupantKey)
        if (meta === undefined) {
          meta = { seq: nextSeq(), updatedAt: currentTime }
          snapshotRetiredMeta.set(item.occupantKey, meta)
        }
        const attr = resolveFaultAttribution({
          registrant: item.registrant,
          entryKey: item.key,
          entryId: item.id,
        }, catalog)
        projected.push({
          id,
          seq: meta.seq,
          kind: 'slot-retired',
          ...attr,
          slotKey: item.slotKey,
          message: `Retired from "${item.slotKey}"`,
          count: 1,
          updatedAt: meta.updatedAt,
        })
      }
    }

    // Include retired crash evidence when `ctx.slots.snapshot()` is unavailable in minimal hosts
    if (!snapshotAvailable) {
      for (const [occKey, ev] of retiredEvidence) {
        if (emittedRetiredKeys.has(occKey)) continue
        const attr = resolveFaultAttribution(ev.clues, catalog)
        projected.push({
          id: `slot-retired::${occKey}`,
          seq: ev.seq,
          kind: 'slot-retired',
          ...attr,
          slotKey: ev.slotKey,
          message: ev.message,
          ...(ev.stackLine !== undefined ? { stackLine: ev.stackLine } : {}),
          count: ev.count,
          updatedAt: ev.updatedAt,
        })
      }
    }

    // 2. Transient crashes (`abdicated: false` on `factory:<name>`, `hoc`, `chain`)
    for (const [key, ev] of transientCrashes) {
      const attr = resolveFaultAttribution(ev.clues, catalog)
      projected.push({
        id: `slot-crash::${key}`,
        seq: ev.seq,
        kind: 'slot-crash',
        ...attr,
        slotKey: ev.slotKey,
        message: ev.message,
        ...(ev.stackLine !== undefined ? { stackLine: ev.stackLine } : {}),
        count: ev.count,
        updatedAt: ev.updatedAt,
      })
    }

    // 3. Live client module errors (`importError(id)` + `entries.state.getSnapshot().failures`)
    if (modules !== undefined) {
      const liveModuleErrors = new Map<string, { readonly message: string; readonly stackLine?: string }>()
      if (typeof modules.importError === 'function' && Array.isArray(modules.manifest?.plugins)) {
        for (const row of modules.manifest.plugins) {
          let err: Error | undefined
          try {
            err = modules.importError(row.id)
          } catch {
            err = undefined
          }
          if (!err) continue
          liveModuleErrors.set(row.id, {
            message: err instanceof Error ? err.message : String(err),
            stackLine: formatFirstStackLine(err),
          })
        }
      }
      let entryFailures: ReadonlyArray<{ readonly id: string; readonly message: string }> = []
      try {
        const entrySnap = modules.entries?.state?.getSnapshot?.()
        if (Array.isArray(entrySnap?.failures)) entryFailures = entrySnap.failures
      } catch {
        entryFailures = []
      }
      for (const failure of entryFailures) {
        if (typeof failure?.id !== 'string' || failure.id === '' || typeof failure.message !== 'string') continue
        if (!liveModuleErrors.has(failure.id)) {
          liveModuleErrors.set(failure.id, { message: failure.message })
        }
      }

      for (const modId of [...moduleFaultMeta.keys()]) {
        if (!liveModuleErrors.has(modId)) {
          moduleFaultMeta.delete(modId)
          acknowledgedSeqById.delete(`module-error::${modId}`)
        }
      }

      for (const [modId, info] of liveModuleErrors) {
        let meta = moduleFaultMeta.get(modId)
        if (meta === undefined || meta.message !== info.message || meta.stackLine !== info.stackLine) {
          meta = {
            message: info.message,
            ...(info.stackLine !== undefined ? { stackLine: info.stackLine } : {}),
            seq: nextSeq(),
            updatedAt: currentTime,
          }
          moduleFaultMeta.set(modId, meta)
        }
        const attr = resolveFaultAttribution({ moduleId: modId }, catalog)
        projected.push({
          id: `module-error::${modId}`,
          seq: meta.seq,
          kind: 'module-error',
          ...attr,
          message: meta.message,
          ...(meta.stackLine !== undefined ? { stackLine: meta.stackLine } : {}),
          count: 1,
          updatedAt: meta.updatedAt,
        })
      }
    }

    // 4. Sliding-window `long-animation-frame` warnings (unambiguous single-plugin scripts only)
    for (const [pkg, rawHits] of [...longFrameHits.entries()]) {
      const freshHits = rawHits.filter(hit => currentTime - hit.at <= LONG_FRAME_WINDOW_MS)
      if (freshHits.length === 0) {
        longFrameHits.delete(pkg)
        longFrameMeta.delete(pkg)
        acknowledgedSeqById.delete(`long-frame::${pkg}`)
        continue
      }
      longFrameHits.set(pkg, freshHits)
      if (freshHits.length < LONG_FRAME_MIN_HITS) continue
      const maxDurationMs = Math.max(...freshHits.map(hit => hit.durationMs))
      let meta = longFrameMeta.get(pkg)
      if (meta === undefined) {
        meta = { seq: nextSeq(), updatedAt: currentTime }
        longFrameMeta.set(pkg, meta)
      }
      const attr = resolveFaultAttribution({ moduleId: pkg }, catalog)
      projected.push({
        id: `long-frame::${pkg}`,
        seq: meta.seq,
        kind: 'long-frame',
        ...attr,
        message: `${freshHits.length} blocking frames (max ${maxDurationMs} ms)`,
        count: freshHits.length,
        maxDurationMs,
        updatedAt: meta.updatedAt,
      })
    }

    // 5. Filter by user acknowledgement watermarks and sort newest-first
    const visible = projected
      .filter(record => record.seq > (acknowledgedSeqById.get(record.id) ?? 0))
      .sort((a, b) => b.seq - a.seq)

    let hardFaultCount = 0
    let warningCount = 0
    let latestHardFaultSeq = 0
    for (const record of visible) {
      if (isHardFault(record.kind)) {
        hardFaultCount += 1
        if (record.seq > latestHardFaultSeq) latestHardFaultSeq = record.seq
      } else {
        warningCount += 1
      }
    }

    const nextSnapshot: RuntimeDiagnosticsSnapshot = {
      records: visible,
      hardFaultCount,
      warningCount,
      latestHardFaultSeq,
      dismissedOverlaySeq,
      showOverlayPill: hardFaultCount > 0 && latestHardFaultSeq > dismissedOverlaySeq,
    }

    if (sameSnapshot(snapshot, nextSnapshot)) return
    snapshot = nextSnapshot
    for (const listener of [...listeners]) {
      try {
        listener()
      } catch {
        // Diagnostics observer must never break host subscribers.
      }
    }
  }

  const scheduleRefresh = () => {
    if (disposed || refreshScheduled) return
    refreshScheduled = true
    queueMicrotask(() => {
      refreshScheduled = false
      recompute()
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
    const locale = registration && 'locale' in registration && typeof registration.locale === 'string'
      ? registration.locale
      : undefined
    const message = error instanceof Error ? error.message : String(error)
    const stackLine = formatFirstStackLine(error)
    const clues: RawFaultClues = {
      ...(typeof registration?.registrant === 'string' ? { registrant: registration.registrant } : {}),
      ...(locale !== undefined ? { locale } : {}),
      ...(typeof opts?.key === 'string' ? { entryKey: opts.key } : {}),
      ...(typeof opts?.id === 'string' ? { entryId: opts.id } : {}),
      ...(stackLine !== undefined ? { scriptUrl: stackLine } : {}),
    }

    const timestamp = now()
    if (info?.abdicated) {
      const occKey = slotOccupantKey(slotKey, opts?.key, opts?.id, opts?.priority)
      const prev = retiredEvidence.get(occKey)
      retiredEvidence.set(occKey, {
        slotKey,
        clues,
        message,
        ...(stackLine !== undefined ? { stackLine } : {}),
        count: (prev?.count ?? 0) + 1,
        seq: nextSeq(),
        updatedAt: timestamp,
      })
      snapshotRetiredMeta.delete(occKey)
    } else {
      const transientKey = `${slotKey}\u0000${opts?.key ?? ''}\u0000${opts?.id ?? ''}\u0000${locale ?? ''}\u0000${message}`
      const prev = transientCrashes.get(transientKey)
      transientCrashes.set(transientKey, {
        slotKey,
        clues,
        message,
        ...(stackLine !== undefined ? { stackLine } : {}),
        count: (prev?.count ?? 0) + 1,
        seq: nextSeq(),
        updatedAt: timestamp,
      })
      pruneTransientOverflow()
    }
    recompute()
  }

  return {
    start() {
      if (started || disposed) return () => {}
      started = true

      const disposeEntryError = typeof ctx.slots.onEntryError === 'function'
        ? ctx.slots.onEntryError(onEntryError)
        : () => {}
      const disposeSlotsChanged = ctx.on('slots/changed' as never, scheduleRefresh as never)

      const modules = readModules(ctx)
      const disposeEntriesState = typeof modules?.entries?.state?.subscribe === 'function'
        ? modules.entries.state.subscribe(scheduleRefresh)
        : () => {}

      let perfObserver: PerformanceObserver | undefined
      try {
        const PerfObs = globalThis.PerformanceObserver as (typeof PerformanceObserver & {
          supportedEntryTypes?: readonly string[]
        }) | undefined
        if (
          typeof PerfObs === 'function'
          && Array.isArray(PerfObs.supportedEntryTypes)
          && PerfObs.supportedEntryTypes.includes('long-animation-frame')
        ) {
          perfObserver = new PerfObs(list => {
            if (disposed) return
            const currentTime = now()
            let touched = false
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
                const fresh = (longFrameHits.get(pkg) ?? []).filter(h => currentTime - h.at <= LONG_FRAME_WINDOW_MS)
                fresh.push({ at: currentTime, durationMs: Math.round(blocking) })
                longFrameHits.set(pkg, fresh)
                if (fresh.length >= LONG_FRAME_MIN_HITS) {
                  longFrameMeta.set(pkg, { seq: nextSeq(), updatedAt: currentTime })
                  touched = true
                }
              }
            }
            if (touched) recompute()
          })
          perfObserver.observe({ type: 'long-animation-frame', buffered: true })
        }
      } catch {
        perfObserver = undefined
      }

      recompute()

      let stopped = false
      return () => {
        if (stopped) return
        stopped = true
        disposed = true
        perfObserver?.disconnect()
        perfObserver = undefined
        disposeEntriesState()
        disposeSlotsChanged()
        disposeEntryError()
        listeners.clear()
        retiredEvidence.clear()
        snapshotRetiredMeta.clear()
        transientCrashes.clear()
        moduleFaultMeta.clear()
        longFrameHits.clear()
        longFrameMeta.clear()
        acknowledgedSeqById.clear()
      }
    },
    getSnapshot() {
      return snapshot
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    forTarget(target) {
      return snapshot.records.filter(record => matchesFaultTarget(record, target, catalog))
    },
    dismissOverlay() {
      if (disposed) return
      if (dismissedOverlaySeq >= snapshot.latestHardFaultSeq) return
      dismissedOverlaySeq = snapshot.latestHardFaultSeq
      recompute()
    },
    acknowledgeAll() {
      if (disposed) return
      for (const record of snapshot.records) {
        acknowledgedSeqById.set(record.id, record.seq)
      }
      longFrameHits.clear()
      longFrameMeta.clear()
      if (snapshot.latestHardFaultSeq > dismissedOverlaySeq) {
        dismissedOverlaySeq = snapshot.latestHardFaultSeq
      }
      recompute()
    },
    acknowledgeTarget(target) {
      if (disposed) return
      for (const record of snapshot.records) {
        if (!matchesFaultTarget(record, target, catalog)) continue
        acknowledgedSeqById.set(record.id, record.seq)
        if (record.kind === 'long-frame' && record.packageName !== undefined) {
          longFrameHits.delete(record.packageName)
          longFrameMeta.delete(record.packageName)
        }
      }
      recompute()
    },
    updateCatalog(update) {
      if (disposed) return
      let changed = false
      if (update.bundles !== undefined) {
        catalogBundles = update.bundles
        changed = true
      }
      if (update.overviewBundles !== undefined) {
        catalogStatuses.clear()
        for (const item of update.overviewBundles) {
          catalogStatuses.set(item.packageName, item)
        }
        changed = true
      }
      if (update.bundleStatus !== undefined) {
        catalogStatuses.set(update.bundleStatus.packageName, update.bundleStatus)
        changed = true
      }
      if (!changed) return
      rebuildCatalog(readModules(ctx), true)
      recompute()
    },
    refresh() {
      recompute()
    },
  }
}
