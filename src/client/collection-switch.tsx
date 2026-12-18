// Three-state collection switch. The track, thumb, colors, focus ring and disabled dimming copy the native
// `Switch` in @deepseek-ai/dsh-client-ui-primitives@0.3.0-rc.3 (`src/client/Switch.tsx`, `Switch.module.css`);
// the track gains a middle stop for "partly on", and the brand fill grows with the thumb so the three
// positions read as none, some and all of the collection. See THIRD-PARTY-NOTICES.md.
//
// The control is one focus stop with checkbox semantics, because `aria-checked="mixed"` is defined for
// checkboxes and not for switches: Space or Enter turns an off or partly on collection all on and an on
// collection all off, ArrowLeft/Home and ArrowRight/End choose all off and all on, a pointer click on a
// partly on switch goes toward the clicked side, and a drag snaps toward the side the thumb was pulled to.

import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import type { CollectionCommand, CollectionState } from '../lib/collection-types.js'

/** Thumb travel between two neighbouring stops, equal to the native switch's whole travel. */
export const SWITCH_STEP_PX = 16
const DRAG_SLOP_PX = 3
const MIXED_COMMIT_PX = 6
/** How long after a drag ends its trailing click is ignored; browsers that send none must not eat the next one. */
const DRAG_CLICK_WINDOW_MS = 300

type SwitchPosition = 0 | 0.5 | 1

function positionOf(state: CollectionState | CollectionCommand): SwitchPosition {
  if (state === 'on') return 1
  if (state === 'mixed') return 0.5
  return 0
}

/** The command a keyboard activation asks for. */
export function keyboardTarget(state: CollectionState): CollectionCommand {
  return state === 'on' ? 'off' : 'on'
}

/** The command a pointer click asks for; a partly on switch follows the clicked half. */
export function clickTarget(state: CollectionState, offsetX: number, width: number): CollectionCommand {
  if (state === 'mixed') return offsetX < width / 2 ? 'off' : 'on'
  return state === 'on' ? 'off' : 'on'
}

/**
 * The command a finished drag asks for, or undefined when it should change nothing.
 * From an end the thumb snaps to the nearer end; from the middle it follows a deliberate pull.
 */
export function dragTarget(state: CollectionState, deltaX: number): CollectionCommand | undefined {
  const base = positionOf(state)
  if (state === 'mixed') {
    if (Math.abs(deltaX) < MIXED_COMMIT_PX) return undefined
    return deltaX > 0 ? 'on' : 'off'
  }
  const position = Math.min(1, Math.max(0, base + deltaX / (2 * SWITCH_STEP_PX)))
  const next: CollectionCommand = position >= 0.5 ? 'on' : 'off'
  return next === state ? undefined : next
}

interface DragState {
  readonly pointerId: number
  readonly startX: number
  dragging: boolean
}

export function CollectionSwitch({
  state,
  label,
  disabled,
  pendingTarget,
  describedBy,
  onTarget,
}: {
  readonly state: CollectionState
  readonly label: string
  readonly disabled: boolean
  /** The command in flight for this collection; the thumb waits there until the snapshot catches up. */
  readonly pendingTarget?: CollectionCommand
  readonly describedBy?: string
  readonly onTarget: (target: CollectionCommand) => void
}) {
  const [dragPosition, setDragPosition] = useState<number>()
  const drag = useRef<DragState | undefined>(undefined)
  const suppressClickUntil = useRef(0)
  const inert = disabled || state === 'empty'
  // A switch with a request in flight keeps keyboard focus: it stays focusable and only ignores input.
  const held = inert && pendingTarget !== undefined
  const restingPosition = positionOf(pendingTarget ?? state)
  const position = dragPosition ?? restingPosition

  function commit(target: CollectionCommand | undefined): void {
    if (target === undefined || inert || target === state) return
    onTarget(target)
  }

  function endDrag(element: HTMLButtonElement): void {
    const current = drag.current
    if (current !== undefined && element.hasPointerCapture?.(current.pointerId)) {
      element.releasePointerCapture?.(current.pointerId)
    }
    drag.current = undefined
    setDragPosition(undefined)
  }

  function onPointerDown(event: ReactPointerEvent<HTMLButtonElement>): void {
    if (inert || event.button !== 0) return
    suppressClickUntil.current = 0
    drag.current = { pointerId: event.pointerId, startX: event.clientX, dragging: false }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  function onPointerMove(event: ReactPointerEvent<HTMLButtonElement>): void {
    const current = drag.current
    if (current === undefined) return
    const deltaX = event.clientX - current.startX
    if (!current.dragging && Math.abs(deltaX) <= DRAG_SLOP_PX) return
    current.dragging = true
    const base = positionOf(state)
    setDragPosition(Math.min(1, Math.max(0, base + deltaX / (2 * SWITCH_STEP_PX))))
  }

  function onPointerUp(event: ReactPointerEvent<HTMLButtonElement>): void {
    const current = drag.current
    if (current === undefined) return
    const deltaX = event.clientX - current.startX
    const dragged = current.dragging
    endDrag(event.currentTarget)
    if (!dragged) return
    // The click that follows a drag belongs to the drag.
    suppressClickUntil.current = event.timeStamp + DRAG_CLICK_WINDOW_MS
    commit(dragTarget(state, deltaX))
  }

  function onClick(event: ReactMouseEvent<HTMLButtonElement>): void {
    if (event.timeStamp < suppressClickUntil.current) {
      suppressClickUntil.current = 0
      return
    }
    if (inert) return
    // Keyboard and assistive activation report `detail === 0`; pointer clicks report the click count.
    if (event.detail === 0) {
      commit(keyboardTarget(state))
      return
    }
    const rect = event.currentTarget.getBoundingClientRect()
    commit(clickTarget(state, event.clientX - rect.left, rect.width))
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>): void {
    if (inert) return
    if (event.key === 'ArrowLeft' || event.key === 'Home') {
      event.preventDefault()
      commit('off')
    } else if (event.key === 'ArrowRight' || event.key === 'End') {
      event.preventDefault()
      commit('on')
    }
  }

  const style = { '--dsh-atlas-dev-switch-pos': String(position) } as CSSProperties
  const shown = pendingTarget ?? state

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={shown === 'mixed' ? 'mixed' : shown === 'on'}
      aria-label={label}
      aria-describedby={describedBy}
      aria-busy={pendingTarget !== undefined || undefined}
      disabled={inert && !held}
      aria-disabled={held || undefined}
      className="dsh-atlas-dev-triswitch"
      style={style}
      data-state={shown}
      data-dragging={dragPosition !== undefined ? '' : undefined}
      data-pending={pendingTarget !== undefined ? '' : undefined}
      data-atlas-dev-collection-switch={state}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={event => { endDrag(event.currentTarget) }}
      onLostPointerCapture={() => {
        if (drag.current !== undefined) {
          drag.current = undefined
          setDragPosition(undefined)
        }
      }}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      <span className="dsh-atlas-dev-triswitch-fill" aria-hidden="true" />
      <span className="dsh-atlas-dev-triswitch-stop" aria-hidden="true" />
      <span className="dsh-atlas-dev-triswitch-thumb" aria-hidden="true" />
    </button>
  )
}
