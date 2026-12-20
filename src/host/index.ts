import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-connection'
import type {} from '@deepseek-ai/dsh-plugin-manager'
import type {} from '@deepseek-ai/dsh-settings'
import type {} from '@deepseek-ai/dsh-storage-domain'
// Bundled from @deepseek-ai/schemastery 3.19.0, src/index.ts (object, string).
import Schema from '@deepseek-ai/schemastery'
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
import { trackMemberLinks } from '../lib/member-hmr.js'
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

const reply = (value: unknown, status = 200) => Response.json(value, {
  status,
  headers: { 'Cache-Control': 'no-store' },
})

const COLLECTIONS_BODY_LIMIT = 256 * 1024

function warn(ctx: Context, message: string): void {
  const logger = (ctx as unknown as { logger?: { warn?: (text: string) => void } }).logger
  const line = `[dsh-atlas-dev] ${message}`
  if (typeof logger?.warn === 'function') logger.warn(line)
  else console.warn(line)
}

export function apply(ctx: Context, config: Configuration): void {
  ctx.inject(['profileContext', 'hmr'], scope => {
    scope.effect(() => {
      const links = trackMemberLinks(scope.profileContext.dir, () => config.localWorkspaceDir.get(), message => warn(ctx, message))
      scope.on('app-boot/config-reload', links.refresh)
      scope.on('plugin-manager/changed', links.refresh)
      return links.dispose
    }, 'dsh-atlas-dev: local member Host reload')
  })

  ctx.inject(['settings'], scope => {
    scope.effect(() => scope.settings.configure({ auto: false }, ctx.fiber))
  })

  const gate = new OperationGate()
  let collections: CollectionService | undefined
  let collectionsReady: Promise<void> = Promise.resolve()

  ctx.inject(['pluginManager', 'storageDomain'], scope => {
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

  ctx.inject(['connection', 'pluginManager', 'profileContext'], scope => {
    const service = new LocalDevService({
      manager: scope.pluginManager,
      profileDir: scope.profileContext.dir,
      ...(scope.profileContext.installAnchor !== undefined ? { installAnchor: scope.profileContext.installAnchor } : {}),
      getWorkspaceDir: () => config.localWorkspaceDir.get(),
      gate,
    })

    scope.effect(() => scope.connection.fetch.register({
      path: LOCAL_DEV_ROUTE,
      methods: ['POST'],
      requestBody: 'buffered',
      async fetch(request) {
        if (request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() !== 'application/json') {
          return reply({ ok: false, error: 'invalid-request' }, 415)
        }
        const body = await request.text()
        if (Buffer.byteLength(body) > 8192) {
          return reply({ ok: false, error: 'invalid-request' }, 413)
        }
        try {
          let raw: unknown
          try {
            raw = JSON.parse(body)
          } catch {
            throw new LocalDevError('invalid-request', 'Invalid JSON body')
          }
          const parsed = parseLocalDevRequest(raw)
          const value = await service.handle(parsed)
          return reply({ ok: true, value })
        } catch (error) {
          if (error instanceof LocalDevError) {
            const status = error.code === 'invalid-request' ? 400
              : error.code === 'forbidden' ? 403
              : 409
            return reply({ ok: false, error: error.code, detail: error.detail }, status)
          }
          return reply({
            ok: false,
            error: 'switch-failed',
            detail: error instanceof Error ? error.message : String(error),
          }, 500)
        }
      },
    }), `${LOCAL_DEV_ROUTE}: browser operation`)

    scope.effect(() => scope.connection.fetch.register({
      path: COLLECTIONS_ROUTE,
      methods: ['POST'],
      requestBody: 'buffered',
      async fetch(request) {
        if (request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() !== 'application/json') {
          return reply({ ok: false, error: 'invalid-request' }, 415)
        }
        const body = await request.text()
        if (Buffer.byteLength(body) > COLLECTIONS_BODY_LIMIT) {
          return reply({ ok: false, error: 'invalid-request' }, 413)
        }
        let parsed: CollectionsRequest
        try {
          let raw: unknown
          try {
            raw = JSON.parse(body)
          } catch {
            throw new CollectionError('invalid-request', 'Invalid JSON body')
          }
          parsed = parseCollectionsRequest(raw)
        } catch (error) {
          if (error instanceof CollectionError) {
            return reply({ ok: false, error: error.code, detail: error.detail }, 400)
          }
          return reply({ ok: false, error: 'invalid-request' }, 400)
        }

        if (parsed.action === 'snapshot') {
          await collectionsReady
          if (collections === undefined) {
            return reply({
              ok: true,
              value: { available: false, collections: [], catalog: [] },
            })
          }
          try {
            return reply({ ok: true, value: await collections.snapshot() })
          } catch (error) {
            return reply({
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
            return reply({ ok: false, error: 'storage-unavailable' }, 503)
          }
          switch (parsed.action) {
            case 'operation':
              return reply({ ok: true, value: (await service.currentOperation()) ?? null })
            case 'save':
              return reply({ ok: true, value: await service.saveCollection(parsed) })
            case 'delete':
              return reply({ ok: true, value: await service.deleteCollection(parsed.id, parsed.expectedRevision) })
            case 'toggle':
              return reply({ ok: true, value: await service.startToggle(parsed.id, parsed.command) })
          }
        } catch (error) {
          if (error instanceof CollectionError) {
            const status = error.code === 'invalid-request' ? 400
              : error.code === 'not-found' ? 404
                : error.code === 'conflict' || error.code === 'busy' ? 409
                  : error.code === 'storage-unavailable' ? 503
                    : 500
            return reply({ ok: false, error: error.code, detail: error.detail }, status)
          }
          return reply({
            ok: false,
            error: 'operation-failed',
            detail: error instanceof Error ? error.message : String(error),
          }, 500)
        }
      },
    }), `${COLLECTIONS_ROUTE}: browser operation`)
  })
}
