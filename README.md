# Development Modular Improvement Plan

[简体中文](README.zh.md)

Switch installed DeepSeek Harness bundles and aggregate sub-plugins between npm
and local workspace checkouts without modifying source trees.
In **Plugins → Add plugin**, select this directory or install `@miorin/dsh-atlas-dev` in a developer profile.

Requires DeepSeek Harness `0.2.2-rc.5` or newer.
Because `@miorin/dsh-atlas-dev` stays outside every Atlas aggregate bundle, it protects only itself
and can switch `@miorin/dsh-atlas-atlas` as well as other aggregate or standalone profile bundles.

Open **Plugins → Dev** to manage sources, plugin collections and runtime diagnostics.
Enabling this plugin keeps your default tab unchanged.
Open another bundle's details and use Back to return to **Dev**.
The same controls remain available on the plugin's detail page.
Open it from **Installed** or the shortcut beside the bundle list heading on the **Modules** tab
or the **Atlas Modular Improvement Plan** detail page.

Save the absolute workspace directory holding your sibling plugin checkouts (for example `/work/plugins`),
and use **npm / Local** in this panel or at the top of any manageable plugin detail page.
For local aggregate bundles, use the member list or the top of a sub-plugin detail page
to switch individual sub-plugins between local checkouts and bundled npm dependencies via managed overlays
under `<dshHome>/dsh-atlas-local-dev/overlays/<profile>/`.

On hosts with hot reload, Atlas Dev maintains links for nested local members and removes them when disabled.
After rebuilding a member, use Plugin Manager to reapply its enabled state so the Host checks for changes.
The Client may update first. Refreshing the page alone does not reload Host code.

Use the search box below the workspace path to find installed bundles and sub-plugins by name, feature, package or ID.
Choose **Enabled** or **Disabled** to narrow the results.
Bundles expand to show matching sub-plugins. Press **Esc** in the search box to clear the text.
Choose **All** with an empty query to restore the previous list and show the batch rebuild button again
if any snapshots are stale.

Use the switch beside a bundle or plugin in the installed list or an expanded collection to turn it on or off.
Enable the bundle first to switch one of its plugins.
These switches work with both npm and local sources.
To uninstall a bundle, turn it off, then click the red trash button to the left of **npm / Local** and confirm.
Local source files are kept. An aggregate bundle can only be uninstalled as a whole.

At the bottom of the panel, **Plugin collections → New collection** has its own search by name or ID.
Click a name to add or remove a member. Use the arrow to see individual plugins.
The editor excludes bundles hidden by DSH and their components.
Existing collections keep those members read-only and skip them when switching on or off.
The switches in the editor change plugin state immediately and leave your selection intact.
Canceling the edit discards the draft and keeps those switch changes.
Selected rows have a checkmark and a highlighted background.
The count includes all editable selections across searches.
The editor lists the number of hidden members separately.
A whole bundle counts as one item.
Click **N selected** to review, search or remove selected members grouped by bundle.
Use **Undo** below the search box to restore the last member you removed.
Click **N selected** again to restore your search, expanded bundles and scroll position.
Use the three-state switch to turn a saved collection on or off.
When it is partially on, drag toward either end. Turning on a row selects its bundle first.
Collections are stored in the current profile's DSH Host storage.
Saving or deleting one leaves plugin state unchanged.

It also observes host slot crashes, silent slot retirements, client module load or activation failures,
and single-plugin attributed long animation frames: completely invisible while healthy,
showing a bottom-right amber alert pill on hard faults and listing the affected slot
and top stack frame in this panel and plugin detail pages.
Disable `@miorin/dsh-atlas-dev` in **Plugins** to remove all local-dev controls and diagnostics cleanly.

## Screenshots

In **Development Modular Improvement Plan**, the **Mobile Modular Improvement Plan** is linked locally
while its three members use npm.
The screenshots show the Chinese UI.

<picture> <source media="(prefers-color-scheme: dark)" srcset="docs/assets/screenshots/main-dark.png">
<img width="798" alt="Locally linked Mobile Modular Improvement Plan with three members sourced from npm"
src="docs/assets/screenshots/main-light.png"> </picture>

[Selecting and switching collection members](docs/assets/screenshots/collection-switches.png)
· [Selected members only](docs/assets/screenshots/collection-switches-selected.png) ·
[Mobile in dark mode](docs/assets/screenshots/collection-switches-mobile-dark.png)

[Development and verification](docs/README.md)
