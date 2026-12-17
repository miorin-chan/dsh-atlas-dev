// Inward chevron icon mirrors IconChevronsUpDownOutlineMedium from @deepseek-ai/dsh-client-ui-primitives@0.2.2-rc.5.
// Bundle row and sub-plugin outline patterns align with dsh-atlas-atlas and dsh-aggregate. See THIRD-PARTY-NOTICES.md.
const TAG_CSS = `
.dsh-atlas-dev-tag.dsh-atlas-dev-tag {
  height: 18px;
  padding: 0 6px;
  font-size: 11px;
  line-height: 1;
}
`

const BADGE_WRAPPER_CSS = `
.dsh-atlas-dev-tags {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
}
`

export const BADGE_CSS = `${BADGE_WRAPPER_CSS}${TAG_CSS}`

export const ACTION_CSS = `
.dsh-atlas-dev-control {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: none;
}
.dsh-atlas-dev-promote.dsh-atlas-dev-promote {
  height: 28px;
  white-space: nowrap;
}
.dsh-atlas-dev-promote:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
`

const SHARED_DETAIL_AND_PANEL_CSS = `
.dsh-atlas-dev-count {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border-radius: 999px;
  font-size: 11px;
  line-height: 18px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--dsw-alias-label-secondary);
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 6%, transparent);
}
.dsh-atlas-dev-count[data-partial] {
  color: var(--dsw-alias-state-business-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 10%, transparent);
}
.dsh-atlas-dev-source-sm.dsh-atlas-dev-source-sm > button[role='tab'] {
  height: 24px;
  padding: 0 10px;
  font-size: 12px;
  line-height: 18px;
}
.dsh-atlas-dev-promote.dsh-atlas-dev-promote {
  height: 28px;
  white-space: nowrap;
}
.dsh-atlas-dev-promote:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.dsh-atlas-dev-members-body {
  margin: 6px 0 4px 17px;
  padding: 2px 0 2px 18px;
  border-left: 1.5px solid var(--dsw-alias-border-l2);
  min-width: 0;
}
.dsh-atlas-dev-member-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
}
.dsh-atlas-dev-member-row {
  padding: 7px 0;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
}
.dsh-atlas-dev-member-row:first-child {
  padding-top: 3px;
}
.dsh-atlas-dev-member-row:last-child {
  padding-bottom: 3px;
  border-bottom: 0;
}
.dsh-atlas-dev-member-main {
  display: grid;
  grid-template-columns: 26px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px 10px;
}
.dsh-atlas-dev-member-icon {
  box-sizing: border-box;
  display: grid;
  place-items: center;
  align-self: center;
  width: 26px;
  height: 26px;
  border: 0.5px solid var(--dsw-alias-border-l3);
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
}
.dsh-atlas-dev-member-icon > img,
.dsh-atlas-dev-member-icon > svg {
  width: 15px;
  height: 15px;
  object-fit: contain;
  border-radius: 3px;
}
.dsh-atlas-dev-member-copy {
  min-width: 0;
}
.dsh-atlas-dev-member-title {
  font-size: 13px;
  line-height: 19px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dsh-atlas-dev-member-control {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
}
.dsh-atlas-dev-status {
  font-size: 12px;
  line-height: 17px;
  color: var(--dsw-alias-label-tertiary);
  overflow-wrap: anywhere;
  margin: 3px 0 0;
}
.dsh-atlas-dev-status[data-error] {
  color: var(--dsw-alias-state-error-primary);
}
.dsh-atlas-dev-status[data-stale] {
  color: var(--dsw-alias-state-warning-primary);
}
.dsh-atlas-dev-member-hint {
  margin-top: 6px;
}
${TAG_CSS}
.dsh-atlas-dev-diag {
  display: grid;
  gap: 8px;
  padding: 10px 12px;
  margin-bottom: 14px;
  border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-warning-primary) 38%, var(--dsw-alias-border-l2));
  border-radius: 10px;
  background: color-mix(in srgb, var(--dsw-alias-state-warning-primary) 6%, transparent);
}
.dsh-atlas-dev-diag-inline {
  margin-bottom: 0;
  padding: 8px 10px;
}
.dsh-atlas-dev-diag-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}
.dsh-atlas-dev-diag-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  font-size: 13.5px;
  line-height: 20px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dsh-atlas-dev-diag-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 8px;
}
.dsh-atlas-dev-diag-item {
  display: grid;
  gap: 3px;
  padding-top: 8px;
  border-top: 0.5px solid var(--dsw-alias-border-l1);
}
.dsh-atlas-dev-diag-item:first-child {
  padding-top: 0;
  border-top: 0;
}
.dsh-atlas-dev-diag-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
  line-height: 17px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-atlas-dev-diag-pkg {
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dsh-atlas-dev-diag-slot {
  font-family: monospace;
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
.dsh-atlas-dev-diag-msg {
  margin: 0;
  font-size: 12px;
  line-height: 17px;
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dsh-atlas-dev-diag-stack {
  display: block;
  font-family: monospace;
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-tertiary);
  overflow-wrap: anywhere;
}
`

const MEMBERS_CONTAINER_CSS = `
@container (max-width: 520px) {
  .dsh-atlas-dev-member-main {
    grid-template-columns: 26px minmax(0, 1fr);
    row-gap: 6px;
  }
  .dsh-atlas-dev-member-control {
    grid-column: 2 / -1;
    justify-self: start;
  }
  .dsh-atlas-dev-members-body {
    margin-left: 8px;
    padding-left: 12px;
  }
}
`

const DETAIL_ONLY_CSS = `
.dsh-atlas-dev-detail {
  container-type: inline-size;
  min-width: 0;
  display: grid;
  gap: 10px;
  padding-top: 12px;
  border-top: 0.5px solid var(--dsw-alias-border-l2);
  font-size: 13px;
  line-height: 18px;
}
.dsh-atlas-dev-detail-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
}
.dsh-atlas-dev-detail-head > h4 {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-atlas-dev-detail-members {
  display: grid;
  gap: 6px;
}
.dsh-atlas-dev-detail-members-head {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary);
}
.dsh-atlas-dev-detail-members > .dsh-atlas-dev-members-body {
  margin: 2px 0 0 6px;
  padding: 2px 0 2px 14px;
}
`

const PANEL_BASE_CSS = `
.dsh-atlas-dev-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}
.dsh-atlas-dev-panel {
  container-type: inline-size;
  min-width: 0;
}
.dsh-atlas-dev-workspace {
  padding: 2px 0 14px;
  margin-bottom: 14px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
}
.dsh-atlas-dev-field-label {
  display: block;
  font-size: 13.5px;
  line-height: 20px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-atlas-dev-path-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
  margin-top: 8px;
}
.dsh-atlas-dev-path-input {
  flex: 1 1 14rem;
  min-width: 0;
  height: 32px;
}
.dsh-atlas-dev-path-input input {
  font-family: monospace;
}
.dsh-atlas-dev-path-input:has(input[aria-invalid='true']) {
  --dsw-alias-border-l2: var(--dsw-alias-state-error-primary);
  --dsw-alias-border-l3: var(--dsw-alias-state-error-primary);
}
.dsh-atlas-dev-save.dsh-atlas-dev-save {
  height: 32px;
}
.dsh-atlas-dev-heading-row {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 6px;
  flex-wrap: wrap;
  margin: 0 0 6px;
}
.dsh-atlas-dev-heading {
  margin: 0;
  font-size: 15px;
  line-height: 22px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--dsw-alias-label-primary);
}
.dsh-atlas-dev-rebuild-all.dsh-atlas-dev-rebuild-all {
  margin-left: auto;
  height: 28px;
  white-space: nowrap;
}
.dsh-atlas-dev-expand-all {
  display: inline-grid;
  place-items: center;
  width: 24px;
  height: 24px;
  min-width: 24px;
  min-height: 24px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  transition: color 120ms ease, background-color 120ms ease;
}
.dsh-atlas-dev-expand-all:active {
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-interactive-bg-active);
}
.dsh-atlas-dev-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
}
.dsh-atlas-dev-row {
  display: grid;
  gap: 0;
  padding: 10px 0;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
}
.dsh-atlas-dev-row:last-child {
  border-bottom: 0;
}
.dsh-atlas-dev-row-main {
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
}
.dsh-atlas-dev-icon {
  box-sizing: border-box;
  display: grid;
  place-items: center;
  align-self: center;
  width: 36px;
  height: 36px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 9px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 3%, transparent);
  color: var(--dsw-alias-label-secondary);
  transition: opacity 120ms ease, border-color 120ms ease, background-color 120ms ease;
}
.dsh-atlas-dev-icon > img,
.dsh-atlas-dev-icon > svg {
  width: 24px;
  height: 24px;
  object-fit: contain;
}
.dsh-atlas-dev-icon-btn {
  padding: 0;
  cursor: pointer;
  font: inherit;
}
.dsh-atlas-dev-copy {
  min-width: 0;
  transition: opacity 120ms ease;
}
.dsh-atlas-dev-row[data-bundle-state='off'] .dsh-atlas-dev-icon,
.dsh-atlas-dev-row[data-bundle-state='off'] .dsh-atlas-dev-copy {
  opacity: 0.56;
}
.dsh-atlas-dev-label {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  line-height: 20px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dsh-atlas-dev-expand-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  padding: 2px 6px;
  margin-inline: -6px 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.dsh-atlas-dev-chevron {
  flex-shrink: 0;
  color: var(--dsw-alias-label-secondary);
  transition: transform 140ms ease;
}
[aria-expanded='true'] > .dsh-atlas-dev-chevron {
  transform: rotate(90deg);
}
.dsh-atlas-dev-open {
  flex-shrink: 0;
  box-sizing: border-box;
  width: 24px;
  height: 24px;
  min-width: 24px;
  min-height: 24px;
  display: inline-grid;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  opacity: 0.55;
  cursor: pointer;
  transition: opacity 120ms ease, color 120ms ease, background-color 120ms ease;
}
.dsh-atlas-dev-open:focus-visible {
  opacity: 1;
}
.dsh-atlas-dev-retry {
  margin-top: 8px;
}
`

const PANEL_RESPONSIVE_CSS = `
.dsh-atlas-dev-expand-toggle:focus-visible,
.dsh-atlas-dev-open:focus-visible,
.dsh-atlas-dev-expand-all:focus-visible,
.dsh-atlas-dev-save:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
@media (hover: hover) {
  .dsh-atlas-dev-expand-all:hover {
    color: var(--dsw-alias-label-primary);
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dsh-atlas-dev-icon-btn:hover {
    border-color: var(--dsw-alias-border-l1);
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dsh-atlas-dev-row[data-bundle-state='off']:hover .dsh-atlas-dev-icon,
  .dsh-atlas-dev-row[data-bundle-state='off']:hover .dsh-atlas-dev-copy {
    opacity: 1;
  }
  .dsh-atlas-dev-expand-toggle:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dsh-atlas-dev-row:hover .dsh-atlas-dev-open {
    opacity: 0.9;
  }
  .dsh-atlas-dev-open:hover {
    opacity: 1;
    color: var(--dsw-alias-state-business-primary);
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
@container (max-width: 520px) {
  .dsh-atlas-dev-path-row {
    align-items: stretch;
  }
  .dsh-atlas-dev-row-main {
    grid-template-columns: 36px minmax(0, 1fr);
    row-gap: 8px;
  }
  .dsh-atlas-dev-control {
    grid-column: 2 / -1;
    justify-self: start;
    flex-wrap: wrap;
  }
}
@media (pointer: coarse) {
  .dsh-atlas-dev-path-input input {
    font-size: 16px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-atlas-dev-expand-all,
  .dsh-atlas-dev-icon,
  .dsh-atlas-dev-copy,
  .dsh-atlas-dev-chevron,
  .dsh-atlas-dev-open {
    transition: none;
  }
}
`

const COLLECTIONS_CSS = `
.dsh-atlas-dev-collections {
  padding: 2px 0 14px;
  margin-bottom: 14px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
}
.dsh-atlas-dev-collection-new.dsh-atlas-dev-collection-new {
  margin-left: auto;
  height: 28px;
}
.dsh-atlas-dev-collections-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
}
.dsh-atlas-dev-collection-row {
  padding: 9px 0;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
}
.dsh-atlas-dev-collection-row:last-child {
  border-bottom: 0;
}
.dsh-atlas-dev-collection-row-main {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px 12px;
}
.dsh-atlas-dev-collection-copy {
  min-width: 0;
}
.dsh-atlas-dev-collection-edit.dsh-atlas-dev-collection-edit {
  height: 26px;
  padding: 0 8px;
}
.dsh-atlas-dev-triswitch {
  position: relative;
  box-sizing: border-box;
  display: inline-block;
  flex: none;
  width: 66px;
  height: 26px;
  border-radius: 999px;
  cursor: pointer;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
.dsh-atlas-dev-triswitch-track {
  position: absolute;
  inset: 0;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 11px;
  border-radius: 999px;
  background: var(--dsw-alias-border-l3);
  pointer-events: none;
  transition: background-color 140ms ease;
}
.dsh-atlas-dev-triswitch[data-state='mixed'] .dsh-atlas-dev-triswitch-track {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 36%, var(--dsw-alias-border-l3));
}
.dsh-atlas-dev-triswitch[data-state='on'] .dsh-atlas-dev-triswitch-track {
  background: var(--dsw-alias-brand-primary);
}
.dsh-atlas-dev-triswitch-stop {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--dsw-alias-label-primary-foreground) 48%, transparent);
}
.dsh-atlas-dev-triswitch-thumb {
  position: absolute;
  top: 3px;
  left: calc(3px + (100% - 22px) * var(--dsh-atlas-dev-switch-pos, 0));
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--dsw-alias-switch-thumb);
  box-shadow: 0 1px 2px color-mix(in srgb, var(--dsw-alias-label-primary) 24%, transparent);
  transition: left 140ms ease, background-color 140ms ease;
}
.dsh-atlas-dev-triswitch[data-state='mixed'] .dsh-atlas-dev-triswitch-thumb,
.dsh-atlas-dev-triswitch[data-state='on'] .dsh-atlas-dev-triswitch-thumb {
  background: var(--dsw-alias-label-primary-foreground);
}
.dsh-atlas-dev-triswitch[data-dragging] .dsh-atlas-dev-triswitch-thumb {
  transition: background-color 140ms ease;
}
.dsh-atlas-dev-triswitch-target {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 1;
  width: 50%;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: transparent;
  cursor: pointer;
  appearance: none;
  -webkit-appearance: none;
}
.dsh-atlas-dev-triswitch-off {
  left: 0;
}
.dsh-atlas-dev-triswitch-on {
  right: 0;
}
.dsh-atlas-dev-triswitch-target:focus-visible {
  outline: none;
}
.dsh-atlas-dev-triswitch:has(.dsh-atlas-dev-triswitch-target:focus-visible) {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.dsh-atlas-dev-triswitch:has(.dsh-atlas-dev-triswitch-target:disabled) {
  cursor: default;
  opacity: 0.5;
}
.dsh-atlas-dev-collection-operation {
  display: grid;
  gap: 6px;
  margin: 2px 0 10px;
  padding: 8px 10px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 9px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 2.5%, transparent);
}
.dsh-atlas-dev-collection-operation-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
}
.dsh-atlas-dev-collection-operation-title {
  font-size: 13px;
  line-height: 19px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dsh-atlas-dev-collection-operation-head > button {
  margin-left: auto;
  height: 24px;
  padding: 0 6px;
}
.dsh-atlas-dev-collection-results {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 4px;
  max-height: 176px;
  overflow: auto;
}
.dsh-atlas-dev-collection-result {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: baseline;
  gap: 2px 8px;
  font-size: 12px;
  line-height: 17px;
}
.dsh-atlas-dev-collection-result-target {
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dsh-atlas-dev-collection-result-detail {
  grid-column: 1 / -1;
  color: var(--dsw-alias-label-tertiary);
  overflow-wrap: anywhere;
}
.dsh-atlas-dev-collection-outcome {
  flex: none;
  font-size: 12px;
  line-height: 17px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary);
  white-space: nowrap;
}
.dsh-atlas-dev-collection-outcome[data-outcome='applied'],
.dsh-atlas-dev-collection-outcome[data-outcome='unchanged'] {
  color: var(--dsw-alias-state-business-primary);
}
.dsh-atlas-dev-collection-outcome[data-outcome='skipped'],
.dsh-atlas-dev-collection-outcome[data-outcome='overridden'],
.dsh-atlas-dev-collection-outcome[data-outcome='restart-required'] {
  color: var(--dsw-alias-state-warning-primary);
}
.dsh-atlas-dev-collection-outcome[data-outcome='failed'],
.dsh-atlas-dev-collection-outcome[data-outcome='not-run'] {
  color: var(--dsw-alias-state-error-primary);
}
.dsh-atlas-dev-collection-editor {
  display: grid;
  gap: 10px;
  margin-top: 10px;
  padding: 10px 10px 12px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 2%, transparent);
}
.dsh-atlas-dev-collection-field {
  display: grid;
  gap: 6px;
  min-width: 0;
}
.dsh-atlas-dev-collection-name {
  display: flex;
  height: 32px;
}
.dsh-atlas-dev-collection-search {
  display: flex;
  height: 30px;
}
.dsh-atlas-dev-collection-editor-title {
  margin: 0;
  font-size: 13px;
  line-height: 19px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
}
.dsh-atlas-dev-collection-editor-subtitle {
  margin: 0 0 4px;
  font-size: 12px;
  line-height: 17px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary);
}
.dsh-atlas-dev-collection-packages,
.dsh-atlas-dev-collection-rows {
  list-style: none;
  margin: 0;
  padding: 0;
}
.dsh-atlas-dev-collection-packages {
  border: 0.5px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  max-height: 260px;
  overflow: auto;
}
.dsh-atlas-dev-collection-package {
  padding: 7px 9px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
}
.dsh-atlas-dev-collection-package:last-child {
  border-bottom: 0;
}
.dsh-atlas-dev-collection-package-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 8px;
}
.dsh-atlas-dev-collection-package-title {
  min-width: 0;
  font-size: 13px;
  line-height: 18px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dsh-atlas-dev-collection-rows {
  display: grid;
  gap: 5px;
  margin-top: 6px;
  padding-left: 20px;
}
.dsh-atlas-dev-collection-check {
  display: inline-flex;
  align-items: flex-start;
  gap: 6px;
  min-width: 0;
  font-size: 12.5px;
  line-height: 18px;
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
}
.dsh-atlas-dev-collection-check > span {
  min-width: 0;
  overflow-wrap: anywhere;
}
.dsh-atlas-dev-collection-check input {
  flex: none;
  width: 14px;
  height: 14px;
  margin: 2px 0 0;
  accent-color: var(--dsw-alias-state-business-primary);
  cursor: pointer;
}
.dsh-atlas-dev-collection-check input:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.dsh-atlas-dev-collection-stale {
  margin-top: 8px;
  padding-top: 7px;
  border-top: 0.5px solid var(--dsw-alias-border-l1);
}
.dsh-atlas-dev-collection-editor-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.dsh-atlas-dev-collection-delete.dsh-atlas-dev-collection-delete {
  margin-left: auto;
  color: var(--dsw-alias-state-error-primary);
}
.dsh-atlas-dev-collection-delete-confirm {
  display: grid;
  gap: 6px;
  padding-top: 8px;
  border-top: 0.5px solid var(--dsw-alias-border-l1);
}
@container (max-width: 520px) {
  .dsh-atlas-dev-collection-row-main {
    grid-template-columns: minmax(0, 1fr);
  }
  .dsh-atlas-dev-collection-row-main > .dsh-atlas-dev-control {
    justify-self: start;
  }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-atlas-dev-triswitch-track,
  .dsh-atlas-dev-triswitch-thumb {
    transition: none;
  }
}
`

export const DETAIL_SECTION_CSS = `${SHARED_DETAIL_AND_PANEL_CSS}${DETAIL_ONLY_CSS}${MEMBERS_CONTAINER_CSS}`

export const PANEL_CSS = `${PANEL_BASE_CSS}${ACTION_CSS}${SHARED_DETAIL_AND_PANEL_CSS}${PANEL_RESPONSIVE_CSS}${MEMBERS_CONTAINER_CSS}${COLLECTIONS_CSS}`

export const CSS = `${PANEL_BASE_CSS}${ACTION_CSS}${SHARED_DETAIL_AND_PANEL_CSS}${BADGE_WRAPPER_CSS}${DETAIL_ONLY_CSS}${PANEL_RESPONSIVE_CSS}${MEMBERS_CONTAINER_CSS}`

// The Atlas manager shortcut renders inside the dsh-atlas-atlas list heading row, where CSS is absent.
// It follows that page's quiet heading actions and the rows' open-details arrow.
export const SHORTCUT_CSS = `
.dsh-atlas-dev-shortcut {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  min-width: 0;
  height: 28px;
  padding: 0 4px 0 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  cursor: pointer;
  transition: color 120ms ease, background-color 120ms ease;
}
.dsh-atlas-dev-shortcut > img {
  flex: none;
  width: 16px;
  height: 16px;
  object-fit: contain;
}
.dsh-atlas-dev-shortcut-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-atlas-dev-shortcut-open {
  flex: none;
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  opacity: 0.55;
  transition: opacity 120ms ease, color 120ms ease;
}
@media (hover: hover) {
  .dsh-atlas-dev-shortcut:hover {
    color: var(--dsw-alias-label-primary);
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dsh-atlas-dev-shortcut:hover .dsh-atlas-dev-shortcut-open {
    opacity: 1;
    color: var(--dsw-alias-state-business-primary);
  }
}
.dsh-atlas-dev-shortcut:active {
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-interactive-bg-active);
}
.dsh-atlas-dev-shortcut:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.dsh-atlas-dev-shortcut:focus-visible .dsh-atlas-dev-shortcut-open {
  opacity: 1;
}
@media (prefers-reduced-motion: reduce) {
  .dsh-atlas-dev-shortcut,
  .dsh-atlas-dev-shortcut-open {
    transition: none;
  }
}
`

// Floating shell.overlay alert pill: completely absent when healthy; renders a compact amber
// status pill at the bottom-right corner with pointer-events opt-in when a slot retires or crashes.
export const OVERLAY_PILL_CSS = `
.dsh-atlas-dev-pill-wrap {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 40;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  max-width: min(360px, calc(100vw - 32px));
  padding: 3px 4px 3px 6px;
  border: 0.5px solid color-mix(in srgb, var(--dsw-alias-state-warning-primary) 55%, var(--dsw-alias-border-l2));
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-floating, var(--dsw-alias-bg-primary));
  box-shadow: 0 4px 16px color-mix(in srgb, #000 14%, transparent);
  pointer-events: auto;
}
.dsh-atlas-dev-pill-main {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  height: 26px;
  padding: 0 6px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 120ms ease;
}
.dsh-atlas-dev-pill-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-atlas-dev-pill-dismiss {
  flex: none;
  display: inline-grid;
  place-items: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
  transition: color 120ms ease, background-color 120ms ease;
}
.dsh-atlas-dev-pill-main:focus-visible,
.dsh-atlas-dev-pill-dismiss:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
@media (hover: hover) {
  .dsh-atlas-dev-pill-main:hover,
  .dsh-atlas-dev-pill-dismiss:hover {
    color: var(--dsw-alias-label-primary);
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-atlas-dev-pill-main,
  .dsh-atlas-dev-pill-dismiss {
    transition: none;
  }
}
`
