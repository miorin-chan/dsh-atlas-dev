# Agent Guidelines

Bundle-specific rules for `@miorin/dsh-atlas-dev`, supplementing the enclosing workspace `AGENTS.md`,
`AGENTS.local.md`, `plugins/AGENTS.md`, and `.agents/skills/`.

## Scope

This bundle switches plugin bundles between npm releases and local checkouts,
and manages profile-scoped plugin collections.
Keep it independent of other Atlas bundles, so that it can switch them without replacing itself.

## Documentation and locales

- Read [DESIGN.md](DESIGN.md) before changing product behavior, and index implementation notes
  and verification records in [docs/README.md](docs/README.md).
- Screenshots are defined in `scripts/shots.mts`; refresh them with `npx @miorin/dsh-plugin-shots --write`.

## Structure and boundaries

- Use the supported `pluginManager` APIs and owner-admitted `connection.fetch` HTTP routes.
- Link a local bundle straight to its checkout, and never write into the user’s source checkout.
- Keep collection data in the profile-scoped `storageDomain` domain `atlas_dev_collections`;
  never write it into source trees, plugin `Config`, `cordis.patch.yml`, or browser storage.
- Serialize collection mutations and source transitions through the shared `OperationGate`.
  Batch operations consist of independent native calls, so report partial results
  and never claim transactional rollback.
- Render settings panels only for `view === 'page'`, without an outer card wrapper; `view === 'summary'` returns `null`.

## Build, check, and format

- Module contracts and the development commands are in [docs/README.md](docs/README.md#本地安装与开发检查).
