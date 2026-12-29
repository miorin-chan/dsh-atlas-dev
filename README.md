# Development Modular Improvement Plan

[简体中文](README.zh.md)

Switch installed DeepSeek Harness bundles between npm and local workspace checkouts without modifying source trees.
In **Plugins → Add plugin**, select this directory or install `@miorin/dsh-atlas-dev` in a developer profile.

**Dev** is a standalone development and recovery tool.
Install and update it separately from Atlas.
If Atlas fails to load or you remove the entire suite, you can still use **Dev** to diagnose problems.
You can switch sources for eligible third-party bundles, including Atlas bundles.
**Dev** protects itself from replacement.

Open **Plugins → Dev** to manage sources, plugin collections and runtime diagnostics.
Enabling this plugin keeps your default tab unchanged.
Open another bundle's details and use Back to return to **Dev**.
The same controls remain available on the plugin's detail page.

The left column holds search, filters, collections and the workspace directory.
The right column shows what you select.

Open **Workspace plugins directory** and save the absolute path holding your sibling plugin checkouts
(for example `/work/plugins`).
Then use **npm / Local** in this panel or at the top of any manageable plugin detail page.
A bundle has one source, even when it contains several components.

Use the search box to find installed bundles by name, feature, package or ID.
The name or ID of a component also finds the bundle that contains it.
Choose **Enabled**, **Disabled**, **Not installed**, **Local** or **npm** to narrow the results.
**Not installed** scans the workspace plugins directory for DSH bundles not yet in the current profile,
leaving **All** strictly for installed bundles.
Click **Install** on a row in the **Dev** tab to run the native DSH install dialog with the local directory link.
Press **Esc** in the search box to clear the text.
Choose **All** with an empty query to restore the full list.

Use the switch beside a bundle in the installed list, or beside a member on the page
of a collection, to turn it on or off.
Enable the bundle first to switch one of its plugins.
These switches work with both npm and local sources.
To uninstall a bundle, turn it off, then click the red trash button to the left of **npm / Local** and confirm.
Local source files are kept. A bundle with several components can only be uninstalled as a whole.

Click **+** beside **Plugin collections** to create one.
The editor has its own search by name or ID.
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

**Dev** lists the installed bundles on the right, with filters and collections on the left.
All bundles in the picture use local source.
The screenshots show the Chinese UI.

<picture> <source media="(prefers-color-scheme: dark)" srcset="docs/assets/screenshots/main-dark.png"> <img width="800"
alt="The Dev page: search, filters and two collections on the left, nine local bundles with source controls and switches on the right"
src="docs/assets/screenshots/main-light.png"> </picture>

[Selecting and switching collection members](docs/assets/screenshots/collection-switches.png)
· [Selected members only](docs/assets/screenshots/collection-switches-selected.png) ·
[Mobile in dark mode](docs/assets/screenshots/collection-switches-mobile-dark.png)

[Development and verification](docs/README.md)
