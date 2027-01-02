/**
 * Text that reaches a segment without a usable `keydown` (mobile virtual
 * keyboards, IME composition) is replayed as one, and a press that reports both
 * is counted once.
 */
import { getCurrentScope, onScopeDispose } from 'vue'
import { getActiveElement, useKbd } from '@/shared'
import { toLatinDigits } from '@/shared/toLatinDigits'

const DIGIT_REG = /^\d$/
const DAY_PERIOD_REG = /^[ap]$/i

const kbd = useKbd()

interface PendingInputKey {
  fromKeydown: boolean
  key: string
  doc?: Document | null
  onKeyUp: (e: KeyboardEvent) => void
}

// Track a single in-flight IME keystroke per field root (keyed by `focusNext`,
// shared by all segments of a root including both halves of range fields).
// Browsers with an active IME can emit both `keydown` (keyCode 229) and a
// non-composing `beforeinput` for the same press in either order, and the first
// event may advance focus to the next segment before the paired event arrives.
// Clearing on `keyup`, consumption, or the next keydown avoids fixed timeouts
// across async input delivery.
const pendingInputKeys = new WeakMap<() => void, PendingInputKey>()
const pendingInputScopeCounts = new WeakMap<() => void, number>()

// Distinguishes synthetic `keydown` events dispatched by the replay from
// browser-originated `keydown` events.
let replaying = false

export function isReplayingInput(): boolean {
  return replaying
}

export function getDedupKey(key: string, allowDayPeriod = true): string | null {
  key = toLatinDigits(key)
  if (key === kbd.BACKSPACE || DIGIT_REG.test(key))
    return key
  return allowDayPeriod && DAY_PERIOD_REG.test(key) ? key.toLowerCase() : null
}

export function clearPendingInputKey(scope: () => void) {
  const existing = pendingInputKeys.get(scope)
  if (!existing)
    return
  existing.doc?.removeEventListener('keyup', existing.onKeyUp, true)
  pendingInputKeys.delete(scope)
}

/** Drops the pending key, and its document listener, once the last segment of a root is gone. */
export function registerPendingInputScope(scope: () => void) {
  if (!getCurrentScope())
    return
  pendingInputScopeCounts.set(scope, (pendingInputScopeCounts.get(scope) ?? 0) + 1)
  onScopeDispose(() => {
    const remaining = (pendingInputScopeCounts.get(scope) ?? 0) - 1
    if (remaining > 0) {
      pendingInputScopeCounts.set(scope, remaining)
    }
    else {
      pendingInputScopeCounts.delete(scope)
      clearPendingInputKey(scope)
    }
  })
}

export function recordPendingInputKey(scope: () => void, fromKeydown: boolean, key: string, doc?: Document | null) {
  clearPendingInputKey(scope)
  // The release of another key (the previous digit, when two are rolled) says nothing about this one.
  const onKeyUp = (e: KeyboardEvent) => {
    const released = getDedupKey(e.key)
    if (!released || released === key)
      clearPendingInputKey(scope)
  }
  doc?.addEventListener('keyup', onKeyUp, true)
  pendingInputKeys.set(scope, { fromKeydown, key, doc, onKeyUp })
}

export function consumePendingInputKey(scope: () => void, expectKeydown: boolean, key: string): boolean {
  const pending = pendingInputKeys.get(scope)
  if (!pending || pending.fromKeydown !== expectKeydown)
    return false
  clearPendingInputKey(scope)
  return pending.key === getDedupKey(key)
}

function isDayPeriodSegment(el: HTMLElement): boolean {
  return el.dataset.rekaDateFieldSegment === 'dayPeriod' || el.dataset.rekaTimeFieldSegment === 'dayPeriod'
}

export function dispatchReplayedKeydown(target: HTMLElement, key: string) {
  replaying = true
  try {
    target.dispatchEvent(new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true,
    }))
  }
  finally {
    replaying = false
  }
}

/** The focused element, unless it is outside the field of `origin`, the segment that got the input. */
export function getReplayTarget(origin: EventTarget | null): HTMLElement | null {
  const field = origin instanceof Element ? origin.closest('[data-reka-segment-field]') : null
  const target = getActiveElement()
  return target instanceof HTMLElement && (!field || field.contains(target)) ? target : null
}

/** Types `data` into the focused segment, and returns the last character it took. */
export function replaySegmentChars(data: string, origin: EventTarget | null): string | null {
  let lastDispatched: string | null = null
  for (const char of toLatinDigits(data)) {
    // Dispatch to the focused segment so subsequent digits follow focus
    // after `focusNext()` advances to the next segment (e.g. "34" → 3 in day, 4 in month).
    const target = getReplayTarget(origin)
    if (!target)
      break

    if (!DIGIT_REG.test(char) && !(isDayPeriodSegment(target) && DAY_PERIOD_REG.test(char)))
      continue

    dispatchReplayedKeydown(target, char)
    lastDispatched = char
  }
  return lastDispatched
}
