# AGENTS.local

Project rules for this DSH plugin bundle.
This file supplements [AGENTS.md](AGENTS.md); read that file first.
Adjust or extend this file for the project.
Where the two conflict, this file wins.

## Scope

This bundle provides local-development source switching between npm releases and local workspace checkouts
for DSH plugins and aggregate bundles, plus profile-scoped named plugin collections with three-state batch enablement.
It must remain independent of all Atlas aggregate bundles so it can switch them (including `@miorin/dsh-atlas-atlas`)
without circular self-replacement.

## Project documentation

- `README.md` is for users: installation, usage, and limits.
  Provide `README.zh.md` as its Chinese version.
- [DESIGN.md](DESIGN.md) is the product design entry point.
  Read it before changing product behavior.
  It explains the user problem, intended experience, scope, and observable success criteria.
- Keep implementation contracts, proposals, and verification records separate from the product design
  in [docs/README.md](docs/README.md) (verification records say what was actually tested).
- `CHANGELOG.md` records changes by version.
  Keep progress, schedules, and debugging notes in task records.
  Before closing a task, update the product design with approved decisions and link back to it.
- [src/lib/local-dev-service.ts](src/lib/local-dev-service.ts)
  and [src/lib/overlay-builder.ts](src/lib/overlay-builder.ts) implement stateless local/npm switching
  and per-member overlay assembly under `<profileDir>/dsh-atlas-local-dev/overlays/`.
- [src/lib/collection-types.ts](src/lib/collection-types.ts), [src/lib/collection-store.ts](src/lib/collection-store.ts)
  and [src/lib/collection-service.ts](src/lib/collection-service.ts) implement collection validation,
  the profile-scoped `storageDomain` records, and sequential batch enablement through `pluginManager`.
  [src/client/collections.tsx](src/client/collections.tsx) renders the collection panel and its editor dialog;
  [src/client/collection-switch.tsx](src/client/collection-switch.tsx) holds the three-state switch and its gestures.
- Keep the plugin detail page short.
  Set `meta.title` and `meta.description` in `locale/*.json` for the DSH interface language.
  Use `meta.detail` in each locale (`docs/DETAIL.<lang>.md`) to explain first-run setup.

## Language

- For the main README, prefer English and provide a Chinese version.
- Prefer Chinese for designs and documentation.
- Keep user-facing text translatable through the project's localization mechanism,
  and maintain all eight locales (`en`, `zh`, `ja`, `de`, `es`, `fr`, `pt`, `ru`) together.
- Use English for code identifiers and keep established technical terms in English when helpful
  for precision or searchability.

## Structure

- Use TypeScript for plugin source with the workspace TypeScript base (`scripts/build.mts`, `scripts/sync-types.mts`).
- Put Host, Client, and private Host module sources under `src/host/`, `src/client/`, and `src/lib/`.
- Keep Plugin Manager metadata in `locale/*.json` and runtime translations in `LABELS` in `src/client/labels.ts`.
- Node.js 22.18 or newer runs `.test.mts` files directly against the compiled `lib/` and `client.js` artifacts.
- `docs/scripts/reflow` is the standalone documentation formatter and requires Python 3.11 or newer.

## Reusing native DSH UI

- Prefer `@deepseek-ai/dsh-client-ui-primitives` components (`Button`, `Input`, `Tag`,
  `Tooltip`, `StateDot`) and theme CSS variables (`--dsw-*`) from `plugins.bundle.config` settings guidelines.
- Render settings panels only for `view === 'page'` (`view === 'summary'` returns `null`),
  without an outer card wrapper.

## Implementation

- Keep DSH source and installed files intact; use supported plugin manager APIs (`pluginManager.listBundles`,
  `listPlugins`, `setPluginEnabled`, `setBundleEnabled`, `inspect`, `installBundle`,
  `removeBundle`) and owner-admitted `connection.fetch` HTTP routes.
- Keep collection data in the profile-scoped `storageDomain` domain `atlas_dev_collections`;
  never write it into source trees, plugin `Config`, `cordis.patch.yml` or browser storage.
- Serialize collection mutations and source transitions through the shared `OperationGate`;
  batch collection operations are made of independent native calls, so report partial results
  and never claim transactional rollback.
- Never write synthetic overlays into the user's source checkout;
  synthesize overlays only inside `<profileDir>/dsh-atlas-local-dev/overlays/`.
- Always pass `PREK_HOME="${TMPDIR:?}/prek-dsh"` when committing inside the sandbox.

## Verification

- Follow the commands in [docs/README.md](docs/README.md#本地安装与开发检查).
- From the workspace root, run `node tools/new-dsh-plugin/cli.mts --check plugins/dsh-atlas-dev`.
- Verify unit tests (`test/overlay-builder.test.mts`, `test/local-dev-service.test.mts`,
  `test/collection-service.test.mts`, `test/collection-host.test.mts`) and client tests (`test/client.test.mts`).
- Feature screenshots are defined in `scripts/shots.mts` and captured
  with [`@miorin/dsh-plugin-shots`](https://github.com/miorin-chan/dsh-plugin-shots) (`npx @miorin/dsh-plugin-shots`,
  or `--write` to update `docs/assets/screenshots/` in place).
