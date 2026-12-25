import type { BundleInfo, ChangeResult, InstallBundleOptions, PluginSpecInspection } from '@deepseek-ai/dsh-plugin-manager'
import { realpath } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import {
  inspectSiblingCheckout,
  readCheckedBundle,
  resolveBundleRootFromInfo,
  scanWorkspaceBundles,
  validateWorkspaceDir,
  type CheckedBundle,
} from './bundle-inspector.js'
import { HIDDEN_BUNDLES } from './collection-visibility.js'
import {
  LocalDevError,
  NPM_REGISTRY,
  PACKAGE,
  canUninstall,
  packageBasename,
  type BundleLocalDevStatus,
  type LocalDevOverview,
  type LocalDevRequest,
  type SourceMode,
  type UninstalledWorkspaceBundle,
  type UnmanageableReason,
} from './local-dev-types.js'
import {
  readDshRuntimeVersion,
  resolveRegistryInstallSpec,
  resolveRegistryList,
  type RegistryConfigLike,
} from './registry-target.js'
import { OperationGate } from './operation-gate.js'

export interface PluginManagerLike {
  listBundles(): Promise<BundleInfo[]>
  inspect(spec: string, options?: Record<string, unknown>): Promise<PluginSpecInspection>
  installBundle(spec: string, options: InstallBundleOptions): Promise<ChangeResult>
  removeBundle(name: string): Promise<ChangeResult>
  registries?(): Promise<RegistryConfigLike>
}

export interface LocalDevServiceOptions {
  readonly manager: PluginManagerLike
  readonly profileDir: string
  readonly getWorkspaceDir: () => string
  readonly installAnchor?: string
  readonly dshVersion?: string
  readonly fetchImpl?: typeof fetch
  readonly gate?: OperationGate
}

const EXACT_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/

function localPathOf(spec: string | undefined): string | undefined {
  return spec?.startsWith('link:') ? spec.slice(5) : undefined
}

function isLocalSource(bundle: BundleInfo): boolean {
  const path = localPathOf(bundle.source)
  return path !== undefined && isAbsolute(path)
}

function isRegistrySource(bundle: BundleInfo): boolean {
  return bundle.update === 'registry' && !bundle.source?.startsWith('link:')
}

function isSupportedSource(bundle: BundleInfo): boolean {
  return isLocalSource(bundle) || isRegistrySource(bundle)
}

async function sameSpec(a: string | undefined, b: string | undefined): Promise<boolean> {
  if (a === undefined || b === undefined) return false
  const pathA = localPathOf(a)
  const pathB = localPathOf(b)
  if (pathA === undefined && pathB === undefined) return a === b
  if (pathA === undefined || pathB === undefined) return false
  try {
    return await realpath(pathA) === await realpath(pathB)
  } catch {
    return pathA === pathB
  }
}

function isAccepted(result: ChangeResult): boolean {
  return result.error === undefined && (result.application === 'applied' || result.application === 'restart-required')
}

function changeDiagnostic(result: ChangeResult): string {
  return result.error?.diagnostic ?? result.warnings?.join('\n') ?? result.application
}

function packageNameOfSpecifier(specifier: string): string {
  const parts = specifier.split('/')
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]
}

function compareOverviewBundles(a: BundleLocalDevStatus, b: BundleLocalDevStatus): number {
  if (a.packageName === b.packageName) return 0
  return a.packageName < b.packageName ? -1 : 1
}

export class LocalDevService {
  private readonly gate: OperationGate

  constructor(private readonly options: LocalDevServiceOptions) {
    this.gate = options.gate ?? new OperationGate()
  }

  async handle(request: LocalDevRequest): Promise<LocalDevOverview | BundleLocalDevStatus | ChangeResult> {
    switch (request.action) {
      case 'overview':
        return this.overview()
      case 'inspect':
        return this.inspectBundle(request.packageName)
      case 'switch':
        return this.switchSource(request.packageName, request.mode)
      case 'uninstall':
        return this.uninstall(request.packageName)
    }
  }

  async overview(): Promise<LocalDevOverview> {
    const workspaceDir = this.options.getWorkspaceDir().trim()
    let realWorkspaceDir: string | undefined
    let workspaceDirIssue: string | undefined
    if (workspaceDir !== '') {
      try {
        realWorkspaceDir = await validateWorkspaceDir(workspaceDir)
      } catch (error) {
        workspaceDirIssue = error instanceof Error ? error.message : String(error)
      }
    }

    const installedBundles = await this.options.manager.listBundles()
    const installedPackageNames = new Set<string>([PACKAGE])
    const bundles: BundleLocalDevStatus[] = []
    for (const bundle of installedBundles) {
      if (bundle.installed || bundle.availability === 'installation') {
        installedPackageNames.add(bundle.name)
        for (const row of bundle.rows ?? []) {
          const memberPackage = packageNameOfSpecifier(row.moduleName)
          if (memberPackage !== '') installedPackageNames.add(memberPackage)
        }
      }
      if (!bundle.installed || bundle.official || bundle.name === PACKAGE) continue
      bundles.push(await this.computeStatus(bundle.name, bundle, realWorkspaceDir))
    }
    bundles.sort(compareOverviewBundles)

    let uninstalled: UninstalledWorkspaceBundle[] = []
    if (realWorkspaceDir !== undefined) {
      const scanned = await scanWorkspaceBundles(realWorkspaceDir)
      uninstalled = scanned
        .filter(item => {
          if (item.packageName === PACKAGE || HIDDEN_BUNDLES.has(item.packageName)) return false
          if (installedPackageNames.has(item.packageName)) return false
          if (item.pureMetaCarrier && item.dependencies.every(dep => installedPackageNames.has(dep))) return false
          return true
        })
        .map(({ packageName, meta, checkout }) => ({
          packageName,
          ...(meta !== undefined ? { meta } : {}),
          checkout,
        }))
    }

    return {
      workspaceDir,
      workspaceDirValid: realWorkspaceDir !== undefined,
      ...(workspaceDirIssue !== undefined ? { workspaceDirIssue } : {}),
      bundles,
      uninstalled,
    }
  }

  async inspectBundle(packageName: string, restartRequired = false): Promise<BundleLocalDevStatus> {
    const bundles = await this.options.manager.listBundles()
    const bundle = bundles.find(item => item.name === packageName && item.installed)
    let realWorkspaceDir: string | undefined
    const rawWorkspace = this.options.getWorkspaceDir().trim()
    if (rawWorkspace !== '') {
      realWorkspaceDir = await validateWorkspaceDir(rawWorkspace).catch(() => undefined)
    }
    return this.computeStatus(packageName, bundle, realWorkspaceDir, restartRequired)
  }

  async switchSource(packageName: string, mode: SourceMode): Promise<BundleLocalDevStatus> {
    if (packageName === PACKAGE) throw new LocalDevError('protected', `${PACKAGE} cannot replace itself`)
    if (!this.gate.tryEnter()) throw new LocalDevError('busy', 'Another local development operation is in progress')
    try {
      const bundles = await this.options.manager.listBundles()
      const bundle = bundles.find(item => item.name === packageName && item.installed)
      if (!bundle) throw new LocalDevError('not-installed', packageName)
      this.assertManageable(bundle)

      const currentMode: SourceMode = isLocalSource(bundle) ? 'local' : 'npm'

      if (currentMode === mode) return await this.inspectBundle(packageName)

      if (mode === 'local') {
        const workspaceDir = await validateWorkspaceDir(this.options.getWorkspaceDir())
        const checkout = await inspectSiblingCheckout(workspaceDir, packageName)
        return await this.commitLocalTransition(bundle, checkout)
      }

      // Switching to npm works without a workspace directory.
      const previousSpec = bundle.source!
      const previousVersion = bundle.version
      const previousEnabled = bundle.enabled

      const [dshVersion, rawRegistries] = await Promise.all([
        this.options.dshVersion !== undefined
          ? Promise.resolve(this.options.dshVersion)
          : readDshRuntimeVersion(this.options.installAnchor),
        this.options.manager.registries?.().catch(() => undefined),
      ])
      const registryTarget = await resolveRegistryInstallSpec({
        packageName,
        ...(dshVersion !== undefined ? { dshVersion } : {}),
        registries: resolveRegistryList(rawRegistries),
        ...(this.options.fetchImpl !== undefined ? { fetchImpl: this.options.fetchImpl } : {}),
      })
      if (registryTarget.incompatibleWithRuntime) {
        throw new LocalDevError(
          'switch-failed',
          `No published version of ${packageName} is compatible with DSH ${dshVersion ?? 'current'}`,
        )
      }

      try {
        const restart = await this.replaceBundle({
          packageName,
          targetSpec: registryTarget.spec,
          targetVersion: undefined,
          enabled: previousEnabled,
          isRegistry: true,
          registry: registryTarget.registry,
        })
        return await this.inspectBundle(packageName, restart)
      } catch (error) {
        await this.tryRestoreLocal(packageName, previousSpec, previousVersion, previousEnabled)
        throw error instanceof LocalDevError
          ? error
          : new LocalDevError('switch-failed', error instanceof Error ? error.message : String(error))
      }
    } finally {
      this.gate.leave()
    }
  }

  /** Recheck the live bundle under the shared gate, then hand DSH's own removal result back to the caller. */
  async uninstall(packageName: string): Promise<ChangeResult> {
    if (packageName === PACKAGE) throw new LocalDevError('protected', `${PACKAGE} cannot uninstall itself`)
    if (!this.gate.tryEnter()) throw new LocalDevError('busy', 'Another local development operation is in progress')
    try {
      const bundles = await this.options.manager.listBundles()
      const bundle = bundles.find(item => item.name === packageName && item.installed)
      if (!bundle) throw new LocalDevError('not-installed', packageName)
      if (!canUninstall(bundle)) {
        throw new LocalDevError('uninstall-unavailable', `${packageName} is enabled or cannot be removed from this profile`)
      }
      return await this.options.manager.removeBundle(packageName)
    } finally {
      this.gate.leave()
    }
  }

  private async commitLocalTransition(bundle: BundleInfo, checkout: CheckedBundle): Promise<BundleLocalDevStatus> {
    const packageName = bundle.name
    const targetSpec = `link:${checkout.root}`
    const targetVersion = checkout.version
    const previousSpec = bundle.version && EXACT_VERSION.test(bundle.version)
      ? `${packageName}@${bundle.version}`
      : packageName

    try {
      await this.preflightLocal(packageName, targetSpec, targetVersion)
      const restart = await this.replaceBundle({
        packageName,
        targetSpec,
        targetVersion,
        enabled: bundle.enabled,
        isRegistry: false,
      })
      return await this.inspectBundle(packageName, restart)
    } catch (error) {
      await this.tryRestoreRegistry(packageName, previousSpec, bundle.enabled)
      throw error instanceof LocalDevError
        ? error
        : new LocalDevError('switch-failed', error instanceof Error ? error.message : String(error))
    }
  }

  private assertManageable(bundle: BundleInfo): void {
    if (bundle.name === PACKAGE) throw new LocalDevError('protected', PACKAGE)
    if (bundle.official) throw new LocalDevError('not-manageable', `${bundle.name} is an official bundle`)
    if (bundle.availability !== 'profile' || !bundle.removable || bundle.readOnlyReason !== undefined) {
      throw new LocalDevError('not-manageable', `${bundle.name} cannot be replaced in this profile`)
    }
    if (!isSupportedSource(bundle)) {
      throw new LocalDevError('not-manageable', `${bundle.name}: unsupported source`)
    }
  }

  private async preflightLocal(packageName: string, targetSpec: string, targetVersion: string): Promise<void> {
    const inspection = await this.options.manager.inspect(targetSpec, {})
    if (inspection.status === 'accepted') {
      if (
        inspection.name !== packageName
        || inspection.version !== targetVersion
        || inspection.bundle !== true
        || inspection.kind !== 'path'
      ) {
        throw new LocalDevError('invalid-checkout', `${targetSpec} did not inspect as ${packageName}@${targetVersion}`)
      }
      return
    }
    if (inspection.problem === 'already-installed' && inspection.reason === `${packageName} is already installed`) {
      return
    }
    throw new LocalDevError('switch-failed', inspection.reason)
  }

  private async replaceBundle(params: {
    readonly packageName: string
    readonly targetSpec: string
    readonly targetVersion: string | undefined
    readonly enabled: boolean
    readonly isRegistry: boolean
    readonly registry?: string
  }): Promise<boolean> {
    const { packageName, targetSpec, targetVersion, enabled, isRegistry } = params
    let restart = false
    const current = (await this.options.manager.listBundles()).find(b => b.name === packageName && b.installed)
    if (current) {
      const removed = await this.options.manager.removeBundle(packageName)
      if (!isAccepted(removed)) throw new LocalDevError('switch-failed', changeDiagnostic(removed))
      restart ||= removed.application === 'restart-required'
    }

    const installed = isRegistry
      ? await this.options.manager.installBundle(targetSpec, {
        registry: params.registry ?? NPM_REGISTRY,
        saveExact: true,
        enabled,
      })
      : await this.options.manager.installBundle(targetSpec, {
        enabled,
        saveExact: true,
        expected: { name: packageName, version: targetVersion! },
      })
    if (!isAccepted(installed)) throw new LocalDevError('switch-failed', changeDiagnostic(installed))
    restart ||= installed.application === 'restart-required'

    const after = (await this.options.manager.listBundles()).find(b => b.name === packageName && b.installed)
    if (
      !after
      || after.enabled !== enabled
      || (isRegistry
        ? !isRegistrySource(after)
        : !(await sameSpec(after.source, targetSpec)) || after.version !== targetVersion)
    ) {
      throw new LocalDevError('switch-failed', `${packageName}: post-install state verification failed`)
    }
    return restart
  }

  private async tryRestoreRegistry(packageName: string, previousSpec: string, enabled: boolean): Promise<void> {
    try {
      const now = (await this.options.manager.listBundles()).find(b => b.name === packageName && b.installed)
      if (now) return
      const rawRegistries = await this.options.manager.registries?.().catch(() => undefined)
      const registry = resolveRegistryList(rawRegistries)[0] ?? NPM_REGISTRY
      await this.options.manager.installBundle(previousSpec, {
        registry,
        saveExact: true,
        enabled,
      })
    } catch {
      // Best-effort restore; original failure takes precedence.
    }
  }

  private async tryRestoreLocal(
    packageName: string,
    previousSpec: string,
    previousVersion: string | undefined,
    enabled: boolean,
  ): Promise<void> {
    try {
      const now = (await this.options.manager.listBundles()).find(b => b.name === packageName && b.installed)
      if (now) return
      await this.options.manager.installBundle(previousSpec, {
        enabled,
        saveExact: true,
        ...(previousVersion !== undefined ? { expected: { name: packageName, version: previousVersion } } : {}),
      })
    } catch {
      // Best-effort restore; original failure takes precedence.
    }
  }

  private async computeStatus(
    packageName: string,
    bundle: BundleInfo | undefined,
    realWorkspaceDir: string | undefined,
    restartRequired = false,
  ): Promise<BundleLocalDevStatus> {
    let unmanageableReason: UnmanageableReason | undefined
    if (packageName === PACKAGE) unmanageableReason = 'self'
    else if (!bundle || !bundle.installed) unmanageableReason = 'not-installed'
    else if (bundle.official) unmanageableReason = 'official'
    else if (bundle.readOnlyReason !== undefined || !bundle.removable || bundle.availability !== 'profile') {
      unmanageableReason = bundle.availability === 'missing' ? 'missing-files' : 'read-only'
    } else if (!isSupportedSource(bundle)) {
      unmanageableReason = 'unsupported-source'
    }

    const installedRoot = bundle?.installed && bundle.availability === 'profile'
      ? resolveBundleRootFromInfo(this.options.profileDir, bundle)
      : undefined
    if (installedRoot !== undefined) {
      try {
        await readCheckedBundle(installedRoot, packageName)
      } catch {
        unmanageableReason ??= 'missing-files'
      }
    }

    let localCheckoutDir: string | undefined
    let checkedLocal: CheckedBundle | undefined
    let localCheckoutIssue: string | undefined
    if (realWorkspaceDir !== undefined) {
      localCheckoutDir = join(realWorkspaceDir, packageBasename(packageName))
      try {
        checkedLocal = await inspectSiblingCheckout(realWorkspaceDir, packageName)
      } catch (error) {
        localCheckoutIssue = error instanceof Error ? error.message : String(error)
      }
    }

    const mode: SourceMode = bundle !== undefined && isLocalSource(bundle) ? 'local' : 'npm'
    const manageable = unmanageableReason === undefined
    const localCheckoutAvailable = checkedLocal !== undefined
    const canSwitchToLocal = manageable && localCheckoutAvailable && mode === 'npm'
    const canSwitchToNpm = manageable && mode === 'local'

    return {
      packageName,
      installed: bundle?.installed ?? false,
      enabled: bundle?.enabled ?? false,
      official: bundle?.official ?? false,
      manageable,
      ...(unmanageableReason ? { unmanageableReason } : {}),
      mode,
      ...(bundle?.source !== undefined ? { currentSource: bundle.source } : {}),
      ...(bundle?.version !== undefined ? { currentVersion: bundle.version } : {}),
      canSwitchToLocal,
      canSwitchToNpm,
      ...(localCheckoutDir !== undefined ? { localCheckoutDir } : {}),
      localCheckoutAvailable,
      ...(checkedLocal ? { localCheckoutVersion: checkedLocal.version } : {}),
      ...(localCheckoutIssue !== undefined ? { localCheckoutIssue } : {}),
      ...(restartRequired ? { restartRequired: true } : {}),
    }
  }
}
