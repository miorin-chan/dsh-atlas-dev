import { useLayoutEffect, useRef } from 'react'

/**
 * Keep keyboard focus in place while a control is locked. Browsers drop focus from a disabled button, so the
 * returned ref's element holds it until the button is ready again, or until the user moves on.
 * Give that element `tabIndex={-1}`, a single button and a selector in `HELD_FOCUS_CSS`.
 */
export function useHeldFocus<T extends HTMLElement>() {
  const group = useRef<T>(null)
  const held = useRef(false)
  // Runs after every commit, before the browser reacts to a button that just became disabled.
  useLayoutEffect(() => {
    const node = group.current
    const button = node?.querySelector('button')
    if (!node || !button) return
    const active = node.ownerDocument.activeElement
    if (button.disabled) {
      if (active !== button) return
      held.current = true
      node.focus({ preventScroll: true })
    } else if (held.current) {
      held.current = false
      if (active === node) button.focus({ preventScroll: true })
    }
  })
  return group
}

/** Draw the focus ring on the locked button, so it does not jump while the group holds the focus. */
export const HELD_FOCUS_CSS = `
:is(.dsh-atlas-dev-control, .dsh-plugin-switches):focus { outline: none; }
:is(.dsh-atlas-dev-control, .dsh-plugin-switches):focus-visible button:disabled {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 2px;
}
`
