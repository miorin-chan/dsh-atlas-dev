import { SEARCH_FILTER_CSS } from './search-filters.js'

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
${SEARCH_FILTER_CSS}
.dsh-atlas-dev-search {
  margin: 12px 0;
  min-width: 0;
}
.dsh-atlas-dev-search-field {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: center;
}
.dsh-atlas-dev-search-field input { padding-inline-end: 26px; }
.dsh-atlas-dev-search-field input::-webkit-search-cancel-button { display: none; }
.dsh-atlas-dev-search-field .dsh-atlas-dev-search-clear {
  position: absolute;
  inset-inline-end: 2px;
  width: 28px;
  padding: 0;
  color: var(--dsw-alias-label-secondary);
}
.dsh-atlas-dev-search-options {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-top: 8px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  font-variant-numeric: tabular-nums;
}
.dsh-atlas-dev-search-options [role=status]:empty { position: absolute; }
.dsh-atlas-dev-panel .dsh-search-mark {
  border-radius: 3px;
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 24%, transparent);
  color: var(--dsw-alias-label-primary);
}
.dsh-atlas-dev-panel .dsh-search-reason {
  display: block;
  margin-top: 3px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 17px;
  overflow-wrap: anywhere;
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
.dsh-atlas-dev-panel :is(.dsh-atlas-dev-control, .dsh-atlas-dev-member-control) {
  min-width: 0;
  max-width: 60cqi;
  flex-wrap: wrap;
  justify-content: flex-end;
  column-gap: 12px;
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
.dsh-atlas-dev-row[data-bundle-state='off']:not([data-search-hit]) .dsh-atlas-dev-copy {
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
.dsh-atlas-dev-expand-toggle > .dsh-atlas-dev-count {
  flex: none;
  white-space: nowrap;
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
  .dsh-atlas-dev-panel :is(.dsh-atlas-dev-control, .dsh-atlas-dev-member-control) {
    grid-column: 2 / -1;
    justify-self: start;
    justify-content: flex-start;
    max-width: 100%;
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

// The three-state switch copies the native Switch geometry and tokens; see collection-switch.tsx.
const COLLECTIONS_CSS = `
.dsh-atlas-dev-collections {
  padding-top: 14px;
  margin-top: 14px;
  border-top: 0.5px solid var(--dsw-alias-border-l1);
}
.dsh-atlas-dev-collection-new.dsh-atlas-dev-collection-new {
  margin-left: auto;
  padding: 0 10px 0 8px;
}
.dsh-atlas-dev-collections-empty {
  margin: 2px 0 0;
  max-width: 36rem;
}
.dsh-atlas-dev-collection-name {
  min-width: 0;
  overflow-wrap: anywhere;
}
.dsh-atlas-dev-count[data-full] {
  color: var(--dsw-alias-label-primary);
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 9%, transparent);
}
.dsh-atlas-dev-collection-row .dsh-atlas-dev-open > span {
  width: 14px;
  height: 14px;
}
.dsh-atlas-dev-mosaic {
  display: grid;
  grid-template-columns: repeat(2, 13px);
  grid-auto-rows: 13px;
  gap: 3px;
}
.dsh-atlas-dev-mosaic-cell {
  display: grid;
  place-items: center;
}
.dsh-atlas-dev-icon .dsh-atlas-dev-mosaic img,
.dsh-atlas-dev-icon .dsh-atlas-dev-mosaic svg {
  width: 13px;
  height: 13px;
  object-fit: contain;
  border-radius: 3px;
}
.dsh-atlas-dev-member-title {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 2px 8px;
}
.dsh-atlas-dev-member-context {
  font-size: 12px;
  line-height: 17px;
  font-weight: 400;
  color: var(--dsw-alias-label-tertiary);
}
.dsh-atlas-dev-member-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
  font-size: 12px;
  line-height: 17px;
  color: var(--dsw-alias-label-secondary);
  white-space: nowrap;
}
.dsh-atlas-dev-member-status[data-status='off'] {
  color: var(--dsw-alias-label-tertiary);
}
.dsh-atlas-dev-member-row[data-member-status='off'] .dsh-atlas-dev-member-icon,
.dsh-atlas-dev-member-row[data-member-status='unavailable'] .dsh-atlas-dev-member-icon {
  opacity: 0.56;
}
.dsh-atlas-dev-target-id {
  display: block;
  margin-top: 2px;
  font: 400 12px/17px var(--dsw-font-family-mono, ui-monospace, monospace);
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}

/* Three-state switch: the native Switch's 20px capsule, 16px thumb and 16px step, with a third stop. */
.dsh-atlas-dev-triswitch {
  --dsh-atlas-dev-switch-step: 16px;
  box-sizing: border-box;
  position: relative;
  flex: 0 0 auto;
  display: block;
  width: calc(var(--dsh-atlas-dev-switch-step) * 2 + 20px);
  height: 20px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 999px;
  corner-shape: round;
  background: var(--dsw-alias-border-l3);
  cursor: pointer;
  touch-action: pan-y;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
}
.dsh-atlas-dev-triswitch-fill {
  position: absolute;
  inset: 0 auto 0 0;
  width: calc(20px + var(--dsh-atlas-dev-switch-pos, 0) * var(--dsh-atlas-dev-switch-step) * 2);
  border-radius: 999px;
  corner-shape: round;
  background: var(--dsw-alias-brand-primary);
  opacity: clamp(0, calc(var(--dsh-atlas-dev-switch-pos, 0) * 6), 1);
  pointer-events: none;
  transition: width 140ms ease, opacity 140ms ease;
}
.dsh-atlas-dev-triswitch-stop {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 4px;
  height: 4px;
  margin: -2px 0 0 -2px;
  border-radius: 50%;
  corner-shape: round;
  background: var(--dsw-alias-switch-thumb);
  opacity: 0.55;
  pointer-events: none;
  transition: opacity 140ms ease;
}
.dsh-atlas-dev-triswitch[data-state='on'] .dsh-atlas-dev-triswitch-stop {
  background: var(--dsw-alias-label-primary-foreground);
  opacity: 0.4;
}
.dsh-atlas-dev-triswitch[data-state='mixed'] .dsh-atlas-dev-triswitch-stop,
.dsh-atlas-dev-triswitch[data-dragging] .dsh-atlas-dev-triswitch-stop {
  opacity: 0;
}
.dsh-atlas-dev-triswitch-thumb {
  position: absolute;
  top: 2px;
  left: calc(2px + var(--dsh-atlas-dev-switch-pos, 0) * var(--dsh-atlas-dev-switch-step) * 2);
  width: 16px;
  height: 16px;
  border-radius: 50%;
  corner-shape: round;
  background: var(--dsw-alias-switch-thumb);
  pointer-events: none;
  transition: left 140ms ease, background-color 140ms ease;
}
.dsh-atlas-dev-triswitch[data-state='on'] .dsh-atlas-dev-triswitch-thumb,
.dsh-atlas-dev-triswitch[data-state='mixed'] .dsh-atlas-dev-triswitch-thumb {
  background: var(--dsw-alias-label-primary-foreground);
}
/* The mixed thumb carries the indeterminate dash of the native Checkbox. */
.dsh-atlas-dev-triswitch-thumb::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 50%;
  width: 6px;
  height: 2px;
  margin: -1px 0 0 -3px;
  border-radius: 1px;
  background: var(--dsw-alias-brand-primary);
  opacity: 0;
  transition: opacity 140ms ease;
}
.dsh-atlas-dev-triswitch[data-state='mixed'] .dsh-atlas-dev-triswitch-thumb::after {
  opacity: 1;
}
.dsh-atlas-dev-triswitch[data-dragging] {
  cursor: grabbing;
}
.dsh-atlas-dev-triswitch[data-dragging] .dsh-atlas-dev-triswitch-thumb,
.dsh-atlas-dev-triswitch[data-dragging] .dsh-atlas-dev-triswitch-fill {
  transition: none;
}
.dsh-atlas-dev-triswitch[data-pending] {
  cursor: progress;
}
.dsh-atlas-dev-triswitch:disabled {
  cursor: default;
  opacity: 0.5;
}
.dsh-atlas-dev-triswitch:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}

/* A finished batch that left something undone stays under its row until dismissed. */
.dsh-atlas-dev-collection-issues {
  display: grid;
  gap: 6px;
  margin: 8px 0 2px 48px;
  padding: 8px 6px 8px 10px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, var(--dsw-alias-state-warning-primary)) 7%, transparent);
}
.dsh-atlas-dev-collection-issues-head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 24px;
}
.dsh-atlas-dev-collection-issues-title {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 12.5px;
  line-height: 18px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-atlas-dev-collection-retry.dsh-atlas-dev-collection-retry {
  height: 24px;
  padding: 0 8px;
}
.dsh-atlas-dev-collection-dismiss.dsh-atlas-dev-collection-dismiss {
  width: 24px;
  height: 24px;
  padding: 0;
  color: var(--dsw-alias-label-secondary);
}
.dsh-atlas-dev-collection-issue-list {
  list-style: none;
  margin: 0;
  padding: 0 4px 0 18px;
  display: grid;
  gap: 4px;
  max-height: 160px;
  overflow: auto;
}
.dsh-atlas-dev-collection-issue {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: baseline;
  gap: 0 10px;
  font-size: 12px;
  line-height: 17px;
}
.dsh-atlas-dev-collection-issue-name {
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dsh-atlas-dev-collection-issue-detail {
  grid-column: 1 / -1;
  margin: 0;
  font-size: 12px;
  line-height: 17px;
  color: var(--dsw-alias-label-tertiary);
  overflow-wrap: anywhere;
}
.dsh-atlas-dev-collection-issues > .dsh-atlas-dev-collection-issue-detail {
  padding-left: 18px;
}
.dsh-atlas-dev-collection-outcome {
  font-weight: 500;
  white-space: nowrap;
  color: var(--dsw-alias-state-warn-primary, var(--dsw-alias-state-warning-primary));
}
.dsh-atlas-dev-collection-outcome[data-outcome='failed'],
.dsh-atlas-dev-collection-outcome[data-outcome='not-run'] {
  color: var(--dsw-alias-state-error-primary);
}

@container (max-width: 520px) {
  .dsh-atlas-dev-collection-issues {
    margin-left: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-atlas-dev-triswitch-fill,
  .dsh-atlas-dev-triswitch-stop,
  .dsh-atlas-dev-triswitch-thumb,
  .dsh-atlas-dev-triswitch-thumb::after {
    transition: none;
  }
}
`

// The collection editor and delete confirmation render through the native Modal portal, outside the panel;
// the panel's <style> element still applies document-wide while the panel is mounted.
const COLLECTION_EDITOR_CSS = `
/* The collection editor is a native Modal; these rules lay out its body, sized for a member picker. */
.dsh-atlas-dev-editor {
  width: min(660px, 100%);
  max-height: 100%;
  --picker-accent: color-mix(in srgb, var(--dsw-alias-state-business-primary) 75%, var(--dsw-alias-label-primary));
}
.dsh-atlas-dev-editor-content {
  min-height: 0;
  flex: 1 1 auto;
  overflow: hidden;
}
.dsh-atlas-dev-editor-content > div:last-child {
  min-height: 0;
  overflow: auto;
}
.dsh-atlas-dev-collections-note {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.dsh-atlas-dev-editor-body {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  min-width: 0;
  padding-bottom: 2px;
}
.dsh-atlas-dev-editor-field {
  display: grid;
  gap: 8px;
  min-width: 0;
}
.dsh-atlas-dev-editor-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.dsh-atlas-dev-editor-label {
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  color: var(--dsw-alias-label-secondary);
}
.dsh-atlas-dev-editor-count[aria-pressed] {
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
  color: var(--picker-accent);
  touch-action: manipulation;
}
.dsh-atlas-dev-editor-count[aria-pressed='false']:has([data-atlas-dev-collection-selected='0']) {
  color: var(--dsw-alias-label-secondary);
}
.dsh-atlas-dev-editor-count[aria-pressed='true'] {
  --dsh-button-outline-color: color-mix(in srgb, var(--picker-accent) 38%, transparent);
  --dsw-alias-interactive-bg-hover: color-mix(in srgb, var(--picker-accent) 17%, transparent);
  background: color-mix(in srgb, var(--picker-accent) 11%, transparent);
}
.dsh-atlas-dev-editor-input {
  display: flex;
  height: 36px;
}
.dsh-atlas-dev-editor-hint {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
/* Keep the hint's line breaks as the size of the slot, even for long member names. */
.dsh-atlas-dev-editor-guidance {
  position: relative;
  min-width: 0;
}
.dsh-atlas-dev-editor-guidance > [aria-hidden='true'] {
  visibility: hidden;
}
.dsh-atlas-dev-editor-removal {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  pointer-events: none;
}
.dsh-atlas-dev-editor-removal > [role='status'] {
  font-size: 13px;
  line-height: 18px;
  color: var(--dsw-alias-label-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dsh-atlas-dev-editor-removal:has(button) {
  pointer-events: auto;
}
.dsh-atlas-dev-editor-removal > button {
  flex: none;
  margin-inline-start: auto;
  color: var(--picker-accent);
  font-weight: 500;
  touch-action: manipulation;
}
.dsh-atlas-dev-editor-empty {
  margin: 0;
  padding: 32px 0;
  text-align: center;
  font-size: 14px;
  line-height: 20px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-atlas-dev-editor-error {
  margin: 0;
  font-size: 12.5px;
  line-height: 18px;
  color: var(--dsw-alias-state-error-primary);
}
/* Hold the search field and actions still as results expand, collapse or disappear. */
.dsh-atlas-dev-editor-list {
  container-type: inline-size;
  box-sizing: border-box;
  height: clamp(164px, 100dvh - 404px, 480px);
  overflow: auto;
  overscroll-behavior: contain;
  padding: 6px;
  scroll-padding: 6px;
  border-radius: 12px;
  border: 1px solid var(--dsw-alias-border-l2);
}
.dsh-atlas-dev-editor-list > .dsh-atlas-dev-editor-field:not(:first-child) {
  margin-top: 10px;
  border-top: 1px solid var(--dsw-alias-border-l2);
  padding-top: 12px;
}
.dsh-atlas-dev-picker,
.dsh-atlas-dev-picker-rows {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 3px;
  list-style: none;
  margin: 0;
  padding: 0;
}
.dsh-atlas-dev-picker-rows {
  margin: 3px 0 6px 19px;
  padding-left: 10px;
  border-left: 1px solid var(--dsw-alias-border-l2);
}
.dsh-atlas-dev-picker-included {
  padding: 6px 10px 3px 30px;
}
.dsh-atlas-dev-picker-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto 44px;
  align-items: center;
  border-radius: 8px;
  transition: background-color 120ms ease;
}
.dsh-atlas-dev-picker-row > :is(.dsh-plugin-switches, .dsh-plugin-phase) {
  grid-column: 2;
  margin-inline: 4px 8px;
}
.dsh-atlas-dev-picker-row:has(> [aria-pressed='true']) {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 11%, transparent);
}
.dsh-atlas-dev-picker-row:has(> [aria-pressed='true']:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary) 5%, transparent);
}
.dsh-atlas-dev-picker-choice {
  display: grid;
  grid-template-columns: 18px auto minmax(0, 1fr);
  align-items: center;
  gap: 10px;
  min-width: 0;
  min-height: 60px;
  padding: 10px;
  border: 0;
  border-radius: inherit;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  text-align: start;
  cursor: pointer;
  touch-action: manipulation;
}
.dsh-atlas-dev-picker-choice:disabled {
  cursor: default;
  color: var(--dsw-alias-label-secondary);
}
.dsh-atlas-dev-picker-mark {
  display: grid;
  place-items: center;
  color: var(--picker-accent);
}
.dsh-atlas-dev-picker-choice:disabled .dsh-atlas-dev-picker-mark {
  color: var(--dsw-alias-label-secondary);
}
.dsh-atlas-dev-picker-rows .dsh-atlas-dev-picker-choice {
  min-height: 56px;
  padding-block: 8px;
}
.dsh-atlas-dev-picker-choice .dsh-atlas-dev-member-icon {
  width: 30px;
  height: 30px;
}
.dsh-atlas-dev-picker-choice .dsh-atlas-dev-member-icon > :is(img,svg) {
  width: 18px;
  height: 18px;
}
.dsh-atlas-dev-picker-copy {
  min-width: 0;
  overflow-wrap: anywhere;
}
.dsh-atlas-dev-picker-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 8px;
  font-size: 14px;
  font-weight: 500;
  line-height: 20px;
}
.dsh-atlas-dev-picker-title .dsh-atlas-dev-count {
  color: var(--picker-accent);
  font-size: 12px;
}
.dsh-atlas-dev-picker-meta {
  font-size: 12px;
  line-height: 17px;
  font-weight: 400;
  color: var(--dsw-alias-label-secondary);
}
.dsh-atlas-dev-picker-expand {
  grid-column: 3;
  display: inline-grid;
  place-items: center;
  width: 44px;
  align-self: stretch;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  transition: color 120ms ease, background-color 120ms ease;
}
.dsh-atlas-dev-picker-expand:active,
.dsh-atlas-dev-picker-choice:enabled:active {
  background: var(--dsw-alias-interactive-bg-active);
}
.dsh-atlas-dev-editor-removal > button:focus-visible,
.dsh-atlas-dev-editor-count:focus-visible,
.dsh-atlas-dev-picker-choice:focus-visible,
.dsh-atlas-dev-picker-expand:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: -2px;
}
.dsh-atlas-dev-editor-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  width: 100%;
}
.dsh-atlas-dev-editor-delete {
  margin-right: auto;
}
/* Danger buttons follow .danger and .dangerButton in @deepseek-ai/dsh-client-ui-plugin-manager@0.3.0-rc.3,
   src/client/PluginManagerPage.module.css. */
.dsh-atlas-dev-danger.dsh-atlas-dev-danger {
  color: var(--dsw-alias-state-error-primary);
  --dsh-button-outline-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 30%, transparent);
  --dsw-alias-interactive-bg-hover: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent);
}
.dsh-atlas-dev-uninstall.dsh-atlas-dev-uninstall {
  flex: none;
  width: 28px;
  padding: 0;
}
.dsh-atlas-dev-danger-fill.dsh-atlas-dev-danger-fill {
  --dsw-alias-button-primary-fill: var(--dsw-alias-state-error-primary);
  --dsw-alias-button-primary-hover: var(--dsw-alias-state-error-primary);
}
@media (hover: hover) {
  .dsh-atlas-dev-picker-choice:enabled:hover,
  .dsh-atlas-dev-picker-expand:hover {
    color: var(--dsw-alias-label-primary);
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
@container (max-width: 440px) {
  .dsh-atlas-dev-picker-row {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .dsh-atlas-dev-picker-expand {
    grid-column: 2;
    grid-row: 1;
  }
  .dsh-atlas-dev-picker-row > :is(.dsh-plugin-switches, .dsh-plugin-phase) {
    grid-column: 1 / -1;
    grid-row: 2;
    justify-self: start;
    margin: 0 4px 10px 62px;
    max-width: calc(100% - 66px);
  }
}
@media (max-width: 540px) {
  .dsh-atlas-dev-editor-content > div,
  .dsh-atlas-dev-editor > div:last-child {
    padding-inline: 16px;
  }
  .dsh-atlas-dev-picker-title > span:first-child,
  .dsh-atlas-dev-editor-hint {
    text-wrap: balance;
  }
  .dsh-atlas-dev-editor-removal > [role='status'] {
    font-size: 12px;
  }
  .dsh-atlas-dev-picker-choice {
    gap: 5px;
    padding-inline: 4px;
  }
  .dsh-atlas-dev-picker-choice .dsh-atlas-dev-icon {
    width: 30px;
    height: 30px;
  }
  .dsh-atlas-dev-picker-rows {
    margin-left: 8px;
    padding-left: 5px;
  }
  .dsh-atlas-dev-picker-included {
    padding-left: 14px;
  }
  .dsh-atlas-dev-picker-expand {
    width: 40px;
  }
  .dsh-atlas-dev-editor-footer {
    flex-wrap: wrap;
  }
}
@media (pointer: coarse) {
  .dsh-atlas-dev-editor-input input {
    font-size: 16px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-atlas-dev-picker-row,
  .dsh-atlas-dev-picker-expand {
    transition: none;
  }
}
`

export const DETAIL_SECTION_CSS = `${SHARED_DETAIL_AND_PANEL_CSS}${DETAIL_ONLY_CSS}${MEMBERS_CONTAINER_CSS}`

export const PANEL_CSS = `${PANEL_BASE_CSS}${ACTION_CSS}${SHARED_DETAIL_AND_PANEL_CSS}${PANEL_RESPONSIVE_CSS}${MEMBERS_CONTAINER_CSS}${COLLECTIONS_CSS}${COLLECTION_EDITOR_CSS}`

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
