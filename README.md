# Development Modular Improvement Plan

[简体中文](README.zh.md)

Switch installed DeepSeek Harness bundles and aggregate sub-plugins between npm
and local workspace checkouts without modifying source trees.
In **Plugins → Add plugin**, select this directory or install `@miorin/dsh-atlas-dev` in a developer profile.

Requires DeepSeek Harness `0.2.2-rc.5` or newer.
Because `@miorin/dsh-atlas-dev` stays outside every Atlas aggregate bundle, it protects only itself
and can switch `@miorin/dsh-atlas-atlas` as well as other aggregate or standalone profile bundles.

Open **Plugins → Development Modular Improvement Plan**,
save the absolute workspace directory holding your sibling plugin checkouts (for example `/work/plugins`),
and use **Switch to local repo** or **Switch to npm** either in this panel or
at the bottom of any manageable plugin detail page.
For local aggregate bundles, use the member list or a sub-plugin detail page
to switch individual sub-plugins between local checkouts and bundled npm dependencies
via profile-private overlays under `<profileDir>/dsh-atlas-local-dev/overlays/`.
Disable `@miorin/dsh-atlas-dev` in **Plugins** to remove all local-dev controls cleanly.

[Development and verification](docs/README.md)
