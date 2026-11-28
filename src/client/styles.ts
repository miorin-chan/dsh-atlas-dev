// Inward chevron icon mirrors IconChevronsUpDownOutlineMedium from @deepseek-ai/dsh-client-ui-primitives@0.2.2-rc.5.
// Bundle row and sub-plugin outline patterns align with dsh-atlas-atlas and dsh-aggregate. See THIRD-PARTY-NOTICES.md.
export const CSS = `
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
.dsh-atlas-dev-control {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex: none;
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
.dsh-atlas-dev-retry {
  margin-top: 8px;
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
.dsh-atlas-dev-member-hint {
  margin-top: 6px;
}
.dsh-atlas-dev-tags {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
}
.dsh-atlas-dev-tag.dsh-atlas-dev-tag {
  height: 18px;
  padding: 0 6px;
  font-size: 11px;
  line-height: 1;
}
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
.dsh-atlas-dev-expand-toggle:focus-visible,
.dsh-atlas-dev-open:focus-visible,
.dsh-atlas-dev-expand-all:focus-visible,
.dsh-atlas-dev-save:focus-visible,
.dsh-atlas-dev-promote:focus-visible,
.dsh-atlas-dev-btn:focus-visible {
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

// The Atlas manager shortcut renders inside the dsh-atlas-atlas detail page, where CSS is absent.
// It mirrors the manager rows' icon tile, title, status line, and open-details affordance.
export const SHORTCUT_CSS = `
.dsh-atlas-dev-shortcut {
  box-sizing: border-box;
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr) 24px;
  align-items: center;
  gap: 12px;
  width: 100%;
  margin: 0 0 18px;
  padding: 10px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 2%, transparent);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  text-align: start;
  cursor: pointer;
  transition: border-color 120ms ease, background-color 120ms ease;
}
.dsh-atlas-dev-shortcut-icon {
  box-sizing: border-box;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 9px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 3%, transparent);
}
.dsh-atlas-dev-shortcut-icon > img {
  width: 24px;
  height: 24px;
  object-fit: contain;
}
.dsh-atlas-dev-shortcut-copy {
  display: grid;
  gap: 3px;
  min-width: 0;
}
.dsh-atlas-dev-shortcut-title {
  font-size: 14px;
  line-height: 20px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dsh-atlas-dev-shortcut-description {
  font-size: 12px;
  line-height: 17px;
  color: var(--dsw-alias-label-tertiary);
  overflow-wrap: anywhere;
}
.dsh-atlas-dev-shortcut-open {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  color: var(--dsw-alias-label-secondary);
  opacity: 0.55;
  transition: opacity 120ms ease, color 120ms ease;
}
@media (hover: hover) {
  .dsh-atlas-dev-shortcut:hover {
    border-color: var(--dsw-alias-border-l1);
    background: var(--dsw-alias-interactive-bg-hover);
  }
  .dsh-atlas-dev-shortcut:hover .dsh-atlas-dev-shortcut-open {
    opacity: 1;
    color: var(--dsw-alias-state-business-primary);
  }
}
.dsh-atlas-dev-shortcut:active {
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
