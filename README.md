# Development Modular Improvement Plan

[简体中文](README.zh.md)

Switch installed DeepSeek Harness bundles and aggregate sub-plugins between npm
and local workspace checkouts without modifying source trees.
In **Plugins → Add plugin**, select this directory or install `@miorin/dsh-atlas-dev` in a developer profile.

Requires DeepSeek Harness `0.2.2-rc.5` or newer.
Because `@miorin/dsh-atlas-dev` stays outside every Atlas aggregate bundle, it protects only itself
and can switch `@miorin/dsh-atlas-atlas` as well as other aggregate or standalone profile bundles.

Open **Plugins → Dev** to manage sources, plugin collections and runtime diagnostics.
The arrow next to **Development Modular Improvement Plan** opens the plugin's detail page with the same controls.
Use Back to return to **Dev**. Enabling this plugin keeps your default tab unchanged.
You can also open the detail page from **Installed** or the shortcut beside the bundle list heading
on the **Modules** tab or the **Atlas Modular Improvement Plan** detail page.

Save the absolute workspace directory holding your sibling plugin checkouts (for example `/work/plugins`),
and use **npm / Local** in this panel or at the top of any manageable plugin detail page.
For local aggregate bundles, use the member list or the top of a sub-plugin detail page
to switch individual sub-plugins between local checkouts and bundled npm dependencies
via managed overlays under `<dshHome>/dsh-atlas-local-dev/overlays/<profile>/`.
In **Plugin collections → New collection**, search by name or ID.
Select a row to add or remove a bundle, or use the arrow to choose individual plugins.
Selected rows have a checkmark and a highlighted background.
The total includes all selections across searches.
A whole bundle counts as one item.
Click **N selected** to review, search or remove selected members grouped by bundle.
Use **Undo** below the search box to restore the last member you removed.
Click **N selected** again to restore your search, expanded bundles and scroll position.
Use the three-state switch to turn a saved collection on or off.
When it is partially on, drag toward either end. Turning on a row selects its bundle first.
Collections are stored in the current profile's DSH Host storage; editing or deleting one does not change plugin state.
It also observes host slot crashes, silent slot retirements, client module load or activation failures,
and single-plugin attributed long animation frames: completely invisible while healthy,
showing a bottom-right amber alert pill on hard faults and listing the affected slot
and top stack frame in this panel and plugin detail pages.
Disable `@miorin/dsh-atlas-dev` in **Plugins** to remove all local-dev controls and diagnostics cleanly.

## Screenshots

In **Development Modular Improvement Plan**, the **Mobile Modular Improvement Plan** is linked locally
while its two members use npm.
The screenshots show the Chinese UI.

![Locally linked Mobile Modular Improvement Plan with two members sourced from npm](docs/assets/screenshots/main-light.png)

[Main view in dark mode](docs/assets/screenshots/main-dark.png)

[Choosing collection members](docs/assets/screenshots/collection-light.png) ·
[Selected members only](docs/assets/screenshots/collection-selected-light.png) ·
[Mobile in dark mode](docs/assets/screenshots/collection-mobile-dark.png)

[Development and verification](docs/README.md)
