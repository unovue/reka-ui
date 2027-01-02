<script lang="ts">
import type { Ref } from 'vue'
import type { ToastObject } from './createToastManager'
import type { SwipeEvent } from './utils'
import type { PrimitiveProps } from '@/Primitive'
import { isClient } from '@vueuse/shared'
import { useCollection } from '@/Collection'
import { createRekaContext, getActiveElement, useForwardExpose } from '@/shared'

export type ToastRootImplEmits = {
  close: []
  /** Event handler called when the escape key is down. It can be prevented by calling `event.preventDefault`. */
  escapeKeyDown: [event: KeyboardEvent]
  /** Event handler called when the dismiss timer is paused. This occurs when the pointer is moved over the viewport, the viewport is focused or when the window is blurred. */
  pause: []
  /** Event handler called when the dismiss timer is resumed. This occurs when the pointer is moved away from the viewport, the viewport is blurred or when the window is focused. */
  resume: []
  /** Event handler called when starting a swipe interaction. It can be prevented by calling `event.preventDefault`. */
  swipeStart: [event: SwipeEvent]
  /** Event handler called during a swipe interaction. It can be prevented by calling `event.preventDefault`. */
  swipeMove: [event: SwipeEvent]
  /** Event handler called when swipe interaction is cancelled. It can be prevented by calling `event.preventDefault`. */
  swipeCancel: [event: SwipeEvent]
  /** Event handler called at the end of a swipe interaction. It can be prevented by calling `event.preventDefault`. */
  swipeEnd: [event: SwipeEvent]
}

export interface ToastRootImplProps extends PrimitiveProps {
  /**
   * Control the sensitivity of the toast for accessibility purposes.
   *
   * For toasts that are the result of a user action, choose `foreground`. Toasts generated from background tasks should use `background`.
   */
  type?: 'foreground' | 'background'
  /**
   * The controlled open state of the dialog. Can be bind as `v-model:open`.
   */
  open?: boolean
  /**
   * Time in milliseconds that toast should remain visible for. Overrides value
   * given to `ToastProvider`.
   */
  duration?: number
  /**
   * A toast from `useToastManager()`. Its `open`, `duration`, `type` and `status` drive the toast,
   * and `ToastTitle`, `ToastDescription` and `ToastAction` render its content.
   */
  toast?: ToastObject
}

export const [injectToastRootContext, provideToastRootContext]
  = createRekaContext<{ onClose: (event?: PointerEvent) => void, toast: Ref<ToastObject | undefined> }>('ToastRoot')
</script>

<script setup lang="ts">
import { onKeyStroke, useRafFn, useResizeObserver } from '@vueuse/core'
import { computed, onMounted, onUnmounted, reactive, ref, shallowRef, toRef, watch, watchEffect } from 'vue'
import { Primitive } from '@/Primitive'
import ToastAnnounce from './ToastAnnounce.vue'
import { injectToastPositionerContext } from './ToastPositioner.vue'
import { injectToastProviderContext } from './ToastProvider.vue'
import { getAnnounceTextContent, handleAndDispatchCustomEvent, isDeltaInDirection, TOAST_SWIPE_CANCEL, TOAST_SWIPE_END, TOAST_SWIPE_MOVE, TOAST_SWIPE_START, VIEWPORT_PAUSE, VIEWPORT_RESUME } from './utils'

defineOptions({
  inheritAttrs: false,
})

const props = withDefaults(defineProps<ToastRootImplProps>(), {
  open: false,
  as: 'li',
})

const emits = defineEmits<ToastRootImplEmits>()

const { forwardRef, currentElement } = useForwardExpose()
const { CollectionItem } = useCollection()

const providerContext = injectToastProviderContext()
const pointerStartRef = ref<{ x: number, y: number } | null>(null)
const swipeDeltaRef = ref<{ x: number, y: number } | null>(null)
const duration = computed(
  () => typeof props.duration === 'number'
    ? props.duration
    : providerContext.duration.value,
)

const closeTimerStartTimeRef = ref(0)
const closeTimerRemainingTimeRef = ref(duration.value)
const closeTimerRef = ref(0)
// The countdown changes on every frame, so it reaches the render only when the content of the toast
// reads `remaining`. Otherwise the whole slot would be rendered on every frame for nothing.
let remainingTime = duration.value
let isRemainingTimeRead = false
const renderedRemainingTime = ref(remainingTime)

const remainingRaf = useRafFn(() => {
  const elapsedTime = Date.now() - closeTimerStartTimeRef.value
  remainingTime = Math.max(closeTimerRemainingTimeRef.value - elapsedTime, 0)
  if (isRemainingTimeRead)
    renderedRemainingTime.value = remainingTime
}, { fpsLimit: 60 })

function createSlotProps() {
  // Read here to render the slot again when the countdown changes.
  void renderedRemainingTime.value
  let remaining: number | undefined
  return {
    open: props.open,
    duration: duration.value,
    // Does not change once read: Vue compares it with the slot props of the next render.
    get remaining() {
      isRemainingTimeRead = true
      return remaining ??= remainingTime
    },
  }
}

function startTimer(duration: number) {
  if (duration <= 0 || duration === Number.POSITIVE_INFINITY)
    return
  // startTimer is used inside a watch with immediate set to true.
  // This results in code execution during SSR.
  // Ensure this code only runs in a browser environment
  if (!isClient)
    return
  window.clearTimeout(closeTimerRef.value)
  closeTimerStartTimeRef.value = Date.now()
  closeTimerRef.value = window.setTimeout(handleClose, duration)
}

function handleClose(event?: PointerEvent) {
  const isNonPointerEvent = !event?.pointerType

  // reka: update to only perform focus when user focus via keyboard
  // focus viewport if focus is within toast to read the remaining toast
  // count to SR users and ensure focus isn't lost
  const isFocusInToast = currentElement.value?.contains(getActiveElement())
  if (isFocusInToast && isNonPointerEvent)
    providerContext.viewport.value?.focus()

  emits('close')
}

const positionerContext = injectToastPositionerContext(null)

// Read after the DOM updates, and again when a managed toast changes, so that an
// updated toast (e.g. a promise going from loading to success) is announced again.
const announceTextContent = shallowRef<string[] | null>(null)
watch([currentElement, () => props.toast?.updateKey], ([element]) => {
  announceTextContent.value = element ? getAnnounceTextContent(element) : null
}, { flush: 'post', immediate: true })

const stackEntry = reactive({ seq: 0, height: 0, open: props.open })
const stack = computed(() => providerContext.getToastStack(stackEntry))

function measureHeight() {
  const element = currentElement.value
  if (!element)
    return
  // Measure the natural height, even when styles collapse the toast to the frontmost height.
  const previousHeight = element.style.height
  element.style.height = 'auto'
  stackEntry.height = element.offsetHeight
  element.style.height = previousHeight
}

useResizeObserver(currentElement, measureHeight)
watch(() => props.toast?.updateKey, measureHeight, { flush: 'post' })

watch(() => props.open, (open, wasOpen) => {
  stackEntry.open = open
  if (open && !wasOpen)
    providerContext.reopenToast(stackEntry)
})

if (props.type && !['foreground', 'background'].includes(props.type)) {
  const error = 'Invalid prop `type` supplied to `Toast`. Expected `foreground | background`.'
  throw new Error(error)
}

watchEffect((cleanupFn) => {
  const viewport = providerContext.viewport.value
  if (viewport) {
    const handleResume = () => {
      // a closed toast must not re-arm its timer, but still balances the earlier pause
      if (props.open)
        startTimer(closeTimerRemainingTimeRef.value)
      remainingRaf.resume()
      emits('resume')
    }
    const handlePause = () => {
      const elapsedTime = Date.now() - closeTimerStartTimeRef.value
      closeTimerRemainingTimeRef.value = closeTimerRemainingTimeRef.value - elapsedTime
      window.clearTimeout(closeTimerRef.value)
      remainingRaf.pause()
      emits('pause')
    }
    viewport.addEventListener(VIEWPORT_PAUSE, handlePause)
    viewport.addEventListener(VIEWPORT_RESUME, handleResume)
    cleanupFn(() => {
      viewport.removeEventListener(VIEWPORT_PAUSE, handlePause)
      viewport.removeEventListener(VIEWPORT_RESUME, handleResume)
    })
  }
})

// start timer when toast opens or duration changes.
// we include `open` in deps because closed !== unmounted when animating
// so it could reopen before being completely unmounted
const restartKey = computed(() => props.toast ? providerContext.toastStore.getRestartKey(props.toast.id) : 0)
watch([() => props.open, duration, restartKey], () => {
  if (isClient)
    window.clearTimeout(closeTimerRef.value)
  // Reset the timer when the toast is rerendered with the new duration
  closeTimerRemainingTimeRef.value = duration.value

  if (props.open && !providerContext.isClosePausedRef.value)
    startTimer(duration.value)
}, { immediate: true })

// Only an Escape from inside this toast closes it, and it goes no further, so it
// doesn't also close the dialog or popover around it. An Escape inside a layer
// open in the toast, such as a popover without a portal, is that layer's.
onKeyStroke('Escape', (event) => {
  const layer = (event.target as Element | null)?.closest?.('[data-dismissable-layer]')
  if (layer && currentElement.value?.contains(layer))
    return
  event.stopPropagation()
  emits('escapeKeyDown', event)
  if (!event.defaultPrevented) {
    // The Escape is used up here, so a native `<dialog>` around the toast stays open too.
    event.preventDefault()
    providerContext.isFocusedToastEscapeKeyDownRef.value = true
    handleClose()
  }
}, { target: currentElement })

let unregisterToast: (() => void) | undefined
onMounted(() => {
  providerContext.onToastAdd()
  unregisterToast = providerContext.registerToast(stackEntry)
  measureHeight()
})
onUnmounted(() => {
  // A pending close timer keeps the toast's elements and component instance alive until it fires.
  window.clearTimeout(closeTimerRef.value)
  providerContext.onToastRemove()
  unregisterToast?.()
})

provideToastRootContext({ onClose: handleClose, toast: toRef(props, 'toast') })
</script>

<template>
  <ToastAnnounce
    v-if="announceTextContent"
    :key="toast?.updateKey ?? 0"
    :role="type === 'foreground' ? 'alert' : 'status'"
    :aria-live="type === 'foreground' ? 'assertive' : 'polite'"
  >
    <!--
      Render each chunk as its own text node so screen readers get the
      natural pause break between nodes (see comment in utils.ts).
      Interpolating the array directly with `{{ announceTextContent }}`
      would route through Vue's `toDisplayString`, which JSON-stringifies
      arrays — the live region would then announce literal `[`, quotes
      and commas instead of the toast title and description.
    -->
    <template
      v-for="(text, i) in announceTextContent"
      :key="i"
    >
      {{ text }}
    </template>
  </ToastAnnounce>

  <Teleport
    v-if="providerContext.viewport.value || positionerContext"
    :to="providerContext.viewport.value ?? 'body'"
    :disabled="!!positionerContext"
  >
    <CollectionItem>
      <Primitive
        :ref="forwardRef"
        tabindex="0"
        v-bind="$attrs"
        :as="as"
        :as-child="asChild"
        :data-state="open ? 'open' : 'closed'"
        :data-swipe-direction="providerContext.swipeDirection.value"
        :data-status="toast?.status"
        :data-expanded="providerContext.expanded.value ? '' : undefined"
        :data-limited="stack.limited ? '' : undefined"
        :inert="stack.limited || undefined"
        :style="{
          ...(providerContext.disableSwipe.value ? undefined : { userSelect: 'none', touchAction: 'none' }),
          '--reka-toast-index': stack.index,
          '--reka-toast-offset-y': `${stack.offsetY}px`,
          '--reka-toast-height': stackEntry.height ? `${stackEntry.height}px` : undefined,
        }"
        @pointerdown.left="(event: PointerEvent) => {
          if (providerContext.disableSwipe.value) return;

          pointerStartRef = { x: event.clientX, y: event.clientY };
        }"
        @pointermove="(event: PointerEvent) => {
          if (providerContext.disableSwipe.value || !pointerStartRef) return;

          const x = event.clientX - pointerStartRef.x;
          const y = event.clientY - pointerStartRef.y;
          const hasSwipeMoveStarted = Boolean(swipeDeltaRef);
          const isHorizontalSwipe = ['left', 'right'].includes(providerContext.swipeDirection.value);
          const clamp = ['left', 'up'].includes(providerContext.swipeDirection.value)
            ? Math.min
            : Math.max;
          const clampedX = isHorizontalSwipe ? clamp(0, x) : 0;
          const clampedY = !isHorizontalSwipe ? clamp(0, y) : 0;
          const moveStartBuffer = event.pointerType === 'touch' ? 10 : 2;
          const delta = { x: clampedX, y: clampedY };
          const eventDetail = { originalEvent: event, delta };
          if (hasSwipeMoveStarted) {
            swipeDeltaRef = delta;
            handleAndDispatchCustomEvent(TOAST_SWIPE_MOVE, (ev: SwipeEvent) => emits('swipeMove', ev), eventDetail);
          }
          else if (isDeltaInDirection(delta, providerContext.swipeDirection.value, moveStartBuffer)) {
            swipeDeltaRef = delta;
            handleAndDispatchCustomEvent(TOAST_SWIPE_START, (ev: SwipeEvent) => emits('swipeStart', ev), eventDetail);
            (event.target as HTMLElement).setPointerCapture(event.pointerId);
          }
          else if (Math.abs(x) > moveStartBuffer || Math.abs(y) > moveStartBuffer) {
            // User is swiping in wrong direction so we disable swipe gesture
            // for the current pointer down interaction
            pointerStartRef = null;
          }
        }"
        @pointerup="(event: PointerEvent) => {
          if (providerContext.disableSwipe.value) return;

          const delta = swipeDeltaRef;
          const target = event.target as HTMLElement;
          if (target.hasPointerCapture(event.pointerId)) {
            target.releasePointerCapture(event.pointerId);
          }
          swipeDeltaRef = null;
          pointerStartRef = null;
          if (delta) {
            const toast = event.currentTarget;
            const eventDetail = { originalEvent: event, delta };
            if (
              isDeltaInDirection(delta, providerContext.swipeDirection.value, providerContext.swipeThreshold.value)
            ) {
              handleAndDispatchCustomEvent(TOAST_SWIPE_END, (ev: SwipeEvent) => emits('swipeEnd', ev), eventDetail);
            }
            else {
              handleAndDispatchCustomEvent(TOAST_SWIPE_CANCEL, (ev: SwipeEvent) => emits('swipeCancel', ev), eventDetail);
            }
            // Prevent click event from triggering on items within the toast when
            // pointer up is part of a swipe gesture
            toast?.addEventListener('click', (event) => event.preventDefault(), {
              once: true,
            });
          }
        }"
      >
        <slot v-bind="createSlotProps()" />
      </Primitive>
    </CollectionItem>
  </Teleport>
</template>
