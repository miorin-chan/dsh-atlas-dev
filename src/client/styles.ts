export const CSS = `
.dsh-atlas-dev-panel {
  container-type: inline-size;
  min-width: 0;
}
.dsh-atlas-dev-head {
  margin: 0 0 8px;
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
[data-dsh-aggregate-member] .dsh-atlas-dev-head {
  display: none;
}
.dsh-atlas-dev-workspace {
  padding: 4px 0 12px;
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
.dsh-atlas-dev-save:focus-visible,
.dsh-atlas-dev-btn:focus-visible,
.dsh-atlas-dev-open:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
.dsh-atlas-dev-group-title {
  margin: 14px 0 4px;
  font-size: 13px;
  line-height: 18px;
  font-weight: 600;
  color: var(--dsw-alias-label-secondary);
}
.dsh-atlas-dev-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
}
.dsh-atlas-dev-bundle-row {
  padding: 12px 0;
  border-bottom: 0.5px solid var(--dsw-alias-border-l1);
}
.dsh-atlas-dev-bundle-row:first-child { padding-top: 4px; }
.dsh-atlas-dev-bundle-row:last-child { padding-bottom: 4px; border-bottom: 0; }
.dsh-atlas-dev-bundle-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px 12px;
}
.dsh-atlas-dev-bundle-copy {
  flex: 1 1 14rem;
  min-width: 0;
  display: grid;
  gap: 3px;
}
.dsh-atlas-dev-bundle-title-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.dsh-atlas-dev-bundle-title {
  font-size: 13.5px;
  line-height: 20px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
  overflow-wrap: anywhere;
}
.dsh-atlas-dev-open {
  flex: none;
  box-sizing: border-box;
  width: 24px;
  height: 24px;
  min-width: 24px;
  min-height: 24px;
  padding: 0;
  color: var(--dsw-alias-label-secondary);
}
.dsh-atlas-dev-bundle-meta {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary);
  overflow-wrap: anywhere;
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
.dsh-atlas-dev-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  flex: none;
}
.dsh-atlas-dev-btn.dsh-atlas-dev-btn {
  height: auto;
  min-height: 28px;
  white-space: normal;
}
.dsh-atlas-dev-status {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary);
  overflow-wrap: anywhere;
  margin: 4px 0 0;
}
.dsh-atlas-dev-status[data-error] {
  color: var(--dsw-alias-state-error-primary);
}
.dsh-atlas-dev-detail-box {
  margin-top: 6px;
}
.dsh-atlas-dev-detail-box > summary {
  cursor: pointer;
}
.dsh-atlas-dev-members-list {
  list-style: none;
  margin: 6px 0 0;
  padding-left: 0;
  display: grid;
  gap: 6px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-atlas-dev-member-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
}
.dsh-atlas-dev-member-info {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.dsh-atlas-dev-detail {
  display: grid;
  gap: 10px;
  padding-top: 12px;
  border-top: 0.5px solid var(--dsw-alias-border-l2);
  font-size: 13px;
  line-height: 18px;
}
.dsh-atlas-dev-detail > h4 {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-atlas-dev-feature {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}
.dsh-atlas-dev-feature-info {
  min-width: 0;
  display: grid;
  gap: 2px;
}
.dsh-atlas-dev-feature-title {
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.dsh-atlas-dev-feature-meta {
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}
@media (hover: hover) {
  .dsh-atlas-dev-open:hover {
    color: var(--dsw-alias-state-business-primary);
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
@container (max-width: 520px) {
  .dsh-atlas-dev-path-row {
    align-items: stretch;
  }
  .dsh-atlas-dev-bundle-header {
    flex-direction: column;
    align-items: stretch;
  }
}
@media (pointer: coarse) {
  .dsh-atlas-dev-path-input input {
    font-size: 16px;
  }
}
`
