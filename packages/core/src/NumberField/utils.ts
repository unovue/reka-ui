import type { MaybeComputedElementRef } from '@vueuse/core'
import type { Ref } from 'vue'
import { NumberFormatter, NumberParser } from '@internationalized/number'
import { unrefElement, useEventListener } from '@vueuse/core'
import { createEventHook, isClient, reactiveComputed } from '@vueuse/shared'
import { computed, onScopeDispose, ref } from 'vue'
import { getDecimalCount } from '@/shared/clamp'

const HOLD_DELAY = 400
const REPEAT_INTERVAL = 60
const TOUCH_MOVE_TOLERANCE = 10

// Stops a press from stepping again on its click. Shared by all steppers, as the click can land on another one.
let isPressHandled = false

export function usePressedHold(options: { target?: MaybeComputedElementRef, disabled: Ref<boolean> }) {
  const { disabled } = options
  const timeout = ref<number>()
  const triggerHook = createEventHook()
  const isPressed = ref(false)
  const target = computed(() => unrefElement(options.target))
  let activePointerId: number | undefined
  let activePointerType = ''
  let startX = 0
  let startY = 0
  let holdTriggered = false

  const resetTimeout = () => {
    if (timeout.value === undefined)
      return

    window.clearTimeout(timeout.value)
    timeout.value = undefined
  }

  const resetPress = () => {
    resetTimeout()
    activePointerId = undefined
    activePointerType = ''
    holdTriggered = false
    isPressed.value = false
  }

  const trigger = () => {
    if (disabled.value) {
      resetPress()
      return false
    }

    triggerHook.trigger()
    return true
  }

  const scheduleRepeat = (delay: number) => {
    resetTimeout()
    timeout.value = window.setTimeout(() => {
      holdTriggered = true
      if (trigger())
        scheduleRepeat(REPEAT_INTERVAL)
    }, delay)
  }

  // Handle press event, modified version of useMousePressed
  const onPressStart = (event: PointerEvent) => {
    // Another mouse button gets no click, so it must not swallow the next one.
    isPressHandled = event.button === 0

    // Only handle left clicks, and ignore events that bubbled through portals.
    if (event.button !== 0 || isPressed.value || disabled.value)
      return

    event.preventDefault()
    activePointerId = event.pointerId
    activePointerType = event.pointerType
    startX = event.clientX
    startY = event.clientY
    holdTriggered = false
    isPressed.value = true

    if (event.pointerType === 'mouse') {
      holdTriggered = true
      if (trigger())
        scheduleRepeat(HOLD_DELAY)
      return
    }

    scheduleRepeat(HOLD_DELAY)
  }

  const onPressMove = (event: PointerEvent) => {
    if (event.pointerId !== activePointerId || activePointerType === 'mouse')
      return

    const distanceX = event.clientX - startX
    const distanceY = event.clientY - startY
    const movedBeyondTolerance = distanceX * distanceX + distanceY * distanceY > TOUCH_MOVE_TOLERANCE ** 2

    if (movedBeyondTolerance)
      resetPress()
  }

  const onPressRelease = (event: PointerEvent) => {
    if (event.pointerId !== activePointerId)
      return

    const shouldTriggerTap = activePointerType !== 'mouse' && !holdTriggered
    resetPress()

    if (shouldTriggerTap)
      trigger()
  }

  const onPressCancel = (event: PointerEvent) => {
    if (event.pointerId === activePointerId)
      resetPress()
  }

  // Some taps only reach the button as a click, without a pointerdown before it.
  const onClick = (event: MouseEvent) => {
    const handled = isPressHandled
    isPressHandled = false

    // A label around the field forwards its clicks to the first button in it.
    const isLabelled = (event.currentTarget as HTMLButtonElement).labels?.length

    if (!handled && !isLabelled)
      trigger()
  }

  if (isClient) {
    useEventListener(window, 'pointerdown', () => {
      isPressHandled = false
    }, { capture: true })
    useEventListener(target || window, 'pointerdown', onPressStart)
    useEventListener(window, 'pointermove', onPressMove)
    useEventListener(window, 'pointerup', onPressRelease)
    useEventListener(window, 'pointercancel', onPressCancel)
    useEventListener(target, 'click', onClick)
  }

  onScopeDispose(resetPress)

  return {
    isPressed,
    onTrigger: triggerHook.on,
  }
}

export function useNumberFormatter(locale: Ref<string>, options: Ref<Intl.NumberFormatOptions | undefined> = ref({})) {
  return reactiveComputed(() => new NumberFormatter(locale.value, options.value))
}

export function useNumberParser(locale: Ref<string>, options: Ref<Intl.NumberFormatOptions | undefined> = ref({})) {
  return reactiveComputed(() => new NumberParser(locale.value, options.value))
}

export function handleDecimalOperation(operator: '-' | '+', value1: number, value2: number): number {
  const precision = Math.max(getDecimalCount(value1), getDecimalCount(value2))
  const multiplier = 10 ** precision
  const left = Math.round(value1 * multiplier)
  const right = Math.round(value2 * multiplier)
  const scaled = operator === '+' ? left + right : left - right

  // Fall back to native arithmetic if scaling exceeds the safe integer range.
  if (Number.isSafeInteger(left) && Number.isSafeInteger(right) && Number.isSafeInteger(scaled))
    return scaled / multiplier
  return operator === '+' ? value1 + value2 : value1 - value2
}
