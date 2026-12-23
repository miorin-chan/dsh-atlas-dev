# AGENTS.local

Project rules for this DSH plugin bundle.
This file supplements [AGENTS.md](AGENTS.md) and takes precedence where the two conflict.
Inside `default-workspace`, shared plugin development, UI, Atlas, and release rules live
in the workspace root's `AGENTS.local.md` and `.agents/skills/`; keep only rules specific to this bundle here.

## Scope

This bundle switches plugin bundles between npm releases and local checkouts,
and manages profile-scoped plugin collections.
Keep it independent of other Atlas bundles, so that it can switch them without replacing itself.

## Documentation and locales

- Keep `README.md` (English) and `README.zh.md` (Chinese) for users; read [DESIGN.md](DESIGN.md)
  before changing product behavior, and index implementation notes and verification records
  in [docs/README.md](docs/README.md).
- Maintain all eight locales (`en`, `zh`, `ja`, `de`, `es`, `fr`, `pt`, `ru`) together
  across `locale/*.json` and runtime labels.
- Keep the plugin page to a short `meta.description` plus one image and a guide link in `docs/DETAIL.md` (English)
  and `docs/DETAIL.zh.md` (Chinese); other locales fall back to English.
- Screenshots are defined in `scripts/shots.mts`; refresh them with `npx @miorin/dsh-plugin-shots --write`.

## Structure and boundaries

- Keep this bundle independently installable and toggleable,
  using supported DSH plugin APIs only (do not modify DSH or patch its internals).
  Keep the factory side-effect-free and release resources in `apply` via `ctx.effect` or `ctx.on`.
- Source lives under `src/` (`host/`, `client/`, `lib/`); `index.js`, `client.js`,
  `lib/`, and compiled `scripts/*.mjs` are build outputs ignored by Git.
- Use the supported `pluginManager` APIs and owner-admitted `connection.fetch` HTTP routes.
- Link a local bundle straight to its checkout, and never write into the user’s source checkout.
- Keep collection data in the profile-scoped `storageDomain` domain `atlas_dev_collections`;
  never write it into source trees, plugin `Config`, `cordis.patch.yml`, or browser storage.
- Serialize collection mutations and source transitions through the shared `OperationGate`.
  Batch operations consist of independent native calls, so report partial results
  and never claim transactional rollback.
- Render settings panels only for `view === 'page'`, without an outer card wrapper; `view === 'summary'` returns `null`.

## Build, check, and format

- Run `pnpm install --frozen-lockfile` on checkout.
  Run `npm test`, `npm run check`, and `npm pack --dry-run --json` to verify.
- Module contracts and the development commands are in [docs/README.md](docs/README.md#本地安装与开发检查).
- Format edited Markdown with `docs/scripts/reflow md <path>`, and run `prek install` once
  after cloning, because Git does not copy hooks (in the DSH sandbox,
  commit with `PREK_HOME="${TMPDIR:?}/prek-dsh" git commit -m "..."`).
