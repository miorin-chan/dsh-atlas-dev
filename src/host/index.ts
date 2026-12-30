import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-connection'
import type {} from '@deepseek-ai/dsh-plugin-manager'
import type {} from '@deepseek-ai/dsh-settings'
import type {} from '@deepseek-ai/dsh-storage-domain'
// Bundled from @deepseek-ai/schemastery 3.19.0, src/index.ts (object, string).
import Schema from '@deepseek-ai/schemastery'
import { jsonResponse, readJsonObjectBody, registerFetchRoutes, type JsonBodyFailure } from '@miorin/dsh-http-bridge/host'
import { disableAutoSettingsForm } from '@miorin/dsh-plugin-knobs-ui/host'
import { openCollectionStore } from '../lib/collection-store.js'
import { CollectionService } from '../lib/collection-service.js'
import {
  COLLECTIONS_ROUTE,
  CollectionError,
  parseCollectionsRequest,
  type CollectionsRequest,
} from '../lib/collection-types.js'
import { LocalDevService } from '../lib/local-dev-service.js'
import { LOCAL_DEV_ROUTE, LocalDevError, parseLocalDevRequest } from '../lib/local-dev-types.js'
import { OperationGate } from '../lib/operation-gate.js'

// @deepseek-ai/dsh-app-boot@0.2.2-rc.5 exposes ctx.profileContext.dir and installAnchor on Host profiles.
declare module '@deepseek-ai/cordis' {
  interface Events {
    'app-boot/config-reload'(): void
  }
  interface Context {
    profileContext: {
      readonly dir: string
      readonly installAnchor?: string
    }
  }
}

export const Config = Schema.object({
  localWorkspaceDir: Schema.string().default('').volatile(),
})

type Configuration = ReturnType<typeof Config>

const COLLECTIONS_BODY_LIMIT = 256 * 1024

function formatInvalidRequest(failure: JsonBodyFailure): Response {
  return jsonResponse({
    ok: false,
    error: 'invalid-request',
    ...(failure.status === 400 ? { detail: failure.message } : {}),
  }, failure.status)
}

type PluginContext = Pick<Context, 'fiber' | 'inject' | 'logger'>
type RouteContext = Pick<Context, 'connection' | 'pluginManager' | 'profileContext' | 'effect'>

function warn(ctx: Pick<Context, 'logger'>, message: string): void {
  const logger = ctx.logger
  const line = `[dsh-atlas-dev] ${message}`
  if (typeof logger?.warn === 'function') logger.warn(line)
  else console.warn(line)
}

export function apply(ctx: PluginContext, config: Configuration): void {
  disableAutoSettingsForm(ctx)

  const gate = new OperationGate()
  let collections: CollectionService | undefined
  let collectionsReady: Promise<void> = Promise.resolve()

  ctx.inject(['pluginManager', 'storageDomain'], (scope: Pick<Context, 'pluginManager' | 'storageDomain' | 'effect'>) => {
    let disposed = false
    let close: (() => Promise<void>) | undefined
    const opening = openCollectionStore(scope.storageDomain).then((opened) => {
      if (disposed) {
        void opened.close().catch(() => {})
        return
      }
      collections = new CollectionService({
        manager: scope.pluginManager,
        store: opened.store,
        gate,
      })
      close = opened.close
    }).catch((error: unknown) => {
      warn(ctx, `collection storage unavailable: ${error instanceof Error ? error.message : String(error)}`)
    })
    collectionsReady = opening
    scope.effect(() => async () => {
      disposed = true
      await opening
      collections = undefined
      const closing = close
      close = undefined
      if (closing !== undefined) {
        try {
          await closing()
        } catch (error) {
          warn(ctx, `collection storage close failed: ${error instanceof Error ? error.message : String(error)}`)
        }
      }
    }, 'dsh-atlas-dev: collection storage')
  })

  ctx.inject(['connection', 'pluginManager', 'profileContext'], (scope: RouteContext) => {
    const service = new LocalDevService({
      manager: scope.pluginManager,
      profileDir: scope.profileContext.dir,
      ...(scope.profileContext.installAnchor !== undefined ? { installAnchor: scope.profileContext.installAnchor } : {}),
      getWorkspaceDir: () => config.localWorkspaceDir.get(),
      gate,
    })

    registerFetchRoutes(scope, [
      {
        path: LOCAL_DEV_ROUTE,
        methods: ['POST'],
        requestBody: 'buffered',
        async handle(request) {
          const body = await readJsonObjectBody(request, {
            maxBytes: 8192,
            formatError: formatInvalidRequest,
          })
          if (!body.ok) return body.response
          try {
            const parsed = parseLocalDevRequest(body.value)
            const value = await service.handle(parsed)
            return jsonResponse({ ok: true, value })
          } catch (error) {
            if (error instanceof LocalDevError) {
              const status = error.code === 'invalid-request' ? 400
                : error.code === 'forbidden' ? 403
                : 409
              return jsonResponse({ ok: false, error: error.code, detail: error.detail }, status)
            }
            return jsonResponse({
              ok: false,
              error: 'switch-failed',
              detail: error instanceof Error ? error.message : String(error),
            }, 500)
          }
        },
      },
      {
        path: COLLECTIONS_ROUTE,
        methods: ['POST'],
        requestBody: 'buffered',
        async handle(request) {
          const body = await readJsonObjectBody(request, {
            maxBytes: COLLECTIONS_BODY_LIMIT,
            formatError: formatInvalidRequest,
          })
          if (!body.ok) return body.response
          let parsed: CollectionsRequest
          try {
            parsed = parseCollectionsRequest(body.value)
          } catch (error) {
            if (error instanceof CollectionError) {
              return jsonResponse({ ok: false, error: error.code, detail: error.detail }, 400)
            }
            return jsonResponse({ ok: false, error: 'invalid-request' }, 400)
          }

          if (parsed.action === 'snapshot') {
            await collectionsReady
            if (collections === undefined) {
              return jsonResponse({
                ok: true,
                value: { available: false, collections: [], catalog: [] },
              })
            }
            try {
              return jsonResponse({ ok: true, value: await collections.snapshot() })
            } catch (error) {
              return jsonResponse({
                ok: false,
                error: 'operation-failed',
                detail: error instanceof Error ? error.message : String(error),
              }, 500)
            }
          }

          try {
            await collectionsReady
            const service = collections
            if (service === undefined) {
              return jsonResponse({ ok: false, error: 'storage-unavailable' }, 503)
            }
            switch (parsed.action) {
              case 'operation':
                return jsonResponse({ ok: true, value: (await service.currentOperation()) ?? null })
              case 'save':
                return jsonResponse({ ok: true, value: await service.saveCollection(parsed) })
              case 'delete':
                return jsonResponse({ ok: true, value: await service.deleteCollection(parsed.id, parsed.expectedRevision) })
              case 'toggle':
                return jsonResponse({ ok: true, value: await service.startToggle(parsed.id, parsed.command) })
            }
          } catch (error) {
            if (error instanceof CollectionError) {
              const status = error.code === 'invalid-request' ? 400
                : error.code === 'not-found' ? 404
                  : error.code === 'conflict' || error.code === 'busy' ? 409
                    : error.code === 'storage-unavailable' ? 503
                      : 500
              return jsonResponse({ ok: false, error: error.code, detail: error.detail }, status)
            }
            return jsonResponse({
              ok: false,
              error: 'operation-failed',
              detail: error instanceof Error ? error.message : String(error),
            }, 500)
          }
        },
      },
    ], { description: 'dsh-atlas-dev: browser operations' })
  })
}
