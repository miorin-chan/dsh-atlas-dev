import type { BundleLocalDevStatus, LocalDevErrorCode, LocalDevRequest } from '../lib/local-dev-types.js'
import { inspectBundleLocalDev, requestLocalDev } from './local-dev-api.js'

export type SwitchRequest = Extract<LocalDevRequest, { action: 'switch' | 'switch-member' }>
type DetailError = { readonly error: LocalDevErrorCode; readonly detail?: string }

interface DetailSnapshot {
  readonly status?: BundleLocalDevStatus
  readonly workingMember?: string | null
  readonly inspectError?: DetailError
  readonly switchError?: DetailError
  readonly restartRequired?: boolean
}

interface Entry {
  readonly listeners: Set<() => void>
  snapshot: DetailSnapshot
  inspection?: AbortController
}

const EMPTY: DetailSnapshot = {}

// The header, badge, and bottom section are separate native slots. Share one
// inspection and one write state per visible package across all three.
export function createDetailStore(onSwitched: (packageName: string) => void) {
  const entries = new Map<string, Entry>()

  function publish(entry: Entry, snapshot: DetailSnapshot) {
    entry.snapshot = snapshot
    for (const listener of entry.listeners) listener()
  }

  function release(packageName: string, entry: Entry) {
    if (entry.listeners.size > 0 || entry.snapshot.workingMember !== undefined) return
    entry.inspection?.abort()
    entries.delete(packageName)
  }

  async function inspect(packageName: string, entry: Entry) {
    if (entry.snapshot.workingMember !== undefined || entry.listeners.size === 0) return
    entry.inspection?.abort()
    const controller = new AbortController()
    entry.inspection = controller
    const result = await inspectBundleLocalDev(packageName, controller.signal)
    if (controller.signal.aborted) return
    entry.inspection = undefined
    publish(entry, result.ok
      ? { ...entry.snapshot, status: result.value, inspectError: undefined }
      : { ...entry.snapshot, status: undefined, inspectError: result })
  }

  return {
    getSnapshot(packageName: string | undefined): DetailSnapshot {
      return packageName === undefined ? EMPTY : entries.get(packageName)?.snapshot ?? EMPTY
    },
    subscribe(packageName: string | undefined, listener: () => void): () => void {
      if (packageName === undefined) return () => {}
      let entry = entries.get(packageName)
      if (entry === undefined) {
        entry = { listeners: new Set([listener]), snapshot: EMPTY }
        entries.set(packageName, entry)
        void inspect(packageName, entry)
      } else {
        entry.listeners.add(listener)
      }
      const subscribed = entry
      return () => {
        subscribed.listeners.delete(listener)
        release(packageName, subscribed)
      }
    },
    refresh(except?: string): void {
      for (const [packageName, entry] of entries) {
        if (packageName !== except) void inspect(packageName, entry)
      }
    },
    async switchSource(request: SwitchRequest): Promise<void> {
      const { packageName } = request
      const entry = entries.get(packageName)
      if (entry === undefined || entry.snapshot.workingMember !== undefined) return
      entry.inspection?.abort()
      entry.inspection = undefined
      publish(entry, {
        ...entry.snapshot,
        workingMember: request.action === 'switch-member' ? request.memberName : null,
        switchError: undefined,
      })
      const result = await requestLocalDev<BundleLocalDevStatus>(request)
      if (result.ok) {
        publish(entry, {
          status: result.value,
          restartRequired: entry.snapshot.restartRequired || result.value.restartRequired,
        })
        onSwitched(packageName)
      } else {
        publish(entry, { ...entry.snapshot, workingMember: undefined, switchError: result })
        void inspect(packageName, entry)
      }
      release(packageName, entry)
    },
  }
}

export type DetailStore = ReturnType<typeof createDetailStore>
