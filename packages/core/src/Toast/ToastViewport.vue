<script lang="ts">
import type { ComponentPublicInstance } from 'vue'
import type { PrimitiveProps } from '@/Primitive'
import { useCollection } from '@/Collection'
import { getActiveElement, useForwardExpose, useTranslations } from '@/shared'
import { resolveElement } from '@/shared/resolveElement'

export interface ToastViewportProps extends PrimitiveProps {
  /**
   * The keys to use as the keyboard shortcut that will move focus to the toast viewport.
   * Every entry must be pressed together: a modifier (`altKey`, `ctrlKey`, `metaKey`,
   * `shiftKey`), a key code (`KeyT`) or a key name (`t`).
   * @defaultValue ['F8']
   */
  hotkey?: string[]
  /**
   * An author-localized label for the toast viewport to provide context for screen reader users
   * when navigating page landmarks. The available `{hotkey}` placeholder will be replaced for you.
   * Alternatively, you can pass in a custom function to generate the label.
   * Defaults to the `toastViewportLabel` message of `ConfigProvider`.
   * @default 'Notifications ({hotkey})'
   */
  label?: string | ((hotkey: string) => string)
}
</script>

<script setup lang="ts">
import { unrefElement, useEventListener } from '@vueuse/core'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, toRefs, watch, watchEffect } from 'vue'
import { DismissableLayerBranch } from '@/DismissableLayer'
import { focusFirst, getTabbableCandidates, getTabStopsAfter } from '@/FocusScope/utils'
import { Primitive } from '@/Primitive'
import FocusProxy from './FocusProxy.vue'
import { injectToastProviderContext } from './ToastProvider.vue'
import { VIEWPORT_PAUSE, VIEWPORT_RESUME } from './utils'

defineOptions({
  inheritAttrs: false,
})

const props = withDefaults(defineProps<ToastViewportProps>(), {
  hotkey: () => ['F8'], // from VIEWPORT_DEFAULT_HOTKEY
  as: 'ol',
})

const t = useTranslations()

const { hotkey, label } = toRefs(props)

const { forwardRef, currentElement } = useForwardExpose()
const { CollectionSlot, getItems } = useCollection()
const providerContext = injectToastProviderContext()
const hasToasts = computed(() => providerContext.toastCount.value > 0)
const headFocusProxyRef = ref<HTMLElement>()
const tailFocusProxyRef = ref<HTMLElement>()
const windowBlurred = ref(false)
// A press on a toast, tracked only while the hover pause is off: it then has to hold the
// pause itself, so a toast is not closed in the middle of a press or a swipe.
let isPressed = false

const KEY_RE = /Key/g
const DIGIT_RE = /Digit/g
const hotkeyMessage = computed(() => hotkey.value.join('+').replace(KEY_RE, '').replace(DIGIT_RE, ''))

// `currentElement` re-resolves only when this component updates. An `asChild` child that
// the parent swaps (e.g. with `v-if`) re-renders only the slot, so the element is re-read
// whenever the children of the branch element change instead.
const branchRef = ref<ComponentPublicInstance>()
let primitiveRef: Element | ComponentPublicInstance | null = null
const viewportElement = shallowRef<HTMLElement>()
let observer: MutationObserver | undefined

function forwardPrimitiveRef(ref: Element | ComponentPublicInstance | null) {
  primitiveRef = ref
  forwardRef(ref)
}

const MODIFIER_KEYS = ['altKey', 'ctrlKey', 'metaKey', 'shiftKey'] as const

// Every entry must match: a modifier flag, the key's `event.code` (`KeyT`), or its
// `event.key` (`t`), so hotkeys written as key names keep working.
function isHotkeyEntryPressed(event: KeyboardEvent, key: string) {
  if ((MODIFIER_KEYS as readonly string[]).includes(key))
    return event[key as typeof MODIFIER_KEYS[number]]
  return event.code === key || event.key === key
}

useEventListener('keydown', (event: KeyboardEvent) => {
  const isHotkeyPressed = hotkey.value.length !== 0
    && hotkey.value.every(key => isHotkeyEntryPressed(event, key))
  if (isHotkeyPressed)
    viewportElement.value?.focus()
})

onMounted(() => {
  providerContext.onViewportChange(currentElement.value)
  viewportElement.value = currentElement.value
  observer = new MutationObserver(() => {
    // A slot that renders several nodes (e.g. an element next to a `v-if` comment) has a
    // fragment anchor as its root, so read the element inside it.
    const element = resolveElement(primitiveRef)
    // An `asChild` slot that renders nothing leaves a comment anchor, which can't hold toasts.
    if (element instanceof HTMLElement) {
      viewportElement.value = element
    }
    // An emptied `asChild` slot takes any hover or focus inside it along, as a replaced
    // element does below. A window-blur pause is kept.
    else if (viewportElement.value) {
      // A removed focused element sends no `focusout`.
      providerContext.focused.value = false
      pendingPointerLeave.value = true
      if (!isPausedByWindowBlur())
        releasePause(viewportElement.value)
    }
  })
  observer.observe(unrefElement(branchRef)!, { childList: true })
})

onBeforeUnmount(() => observer?.disconnect())

// Collapse only once closing toasts have finished animating, so the stack does not
// shift under the pointer while a toast is dismissed.
const pendingPointerLeave = ref(false)

// Toasts teleport into and listen on `providerContext.viewport`, so keep it on the
// current element when the element is replaced after mount.
watch(viewportElement, (element) => {
  const previous = providerContext.viewport.value
  if (!element || element === previous)
    return
  // An `asChild` viewport that mounted empty publishes its first element here.
  if (!previous) {
    providerContext.onViewportChange(element)
    return
  }

  // The pause listeners on the old element are gone, and focus or hover inside it went
  // with it, so release its pause while the toasts still listen there. A window-blur
  // pause is kept: the window `focus` listener on the new element releases it.
  if (!isPausedByWindowBlur())
    releasePause(previous)
  providerContext.focused.value = element.contains(getActiveElement())
  // The old element took its `pointerleave` with it. Collapse as a leave would, and a
  // `pointermove` on the new element expands the stack again.
  pendingPointerLeave.value = true
  providerContext.onViewportChange(element)
}, { flush: 'post' })

watch([pendingPointerLeave, providerContext.closingCount], ([pending, closingCount]) => {
  if (pending && closingCount === 0) {
    providerContext.hovering.value = false
    pendingPointerLeave.value = false
  }
})

watch(hasToasts, (value) => {
  if (!value) {
    providerContext.hovering.value = false
    providerContext.focused.value = false
    pendingPointerLeave.value = false
  }
})

function pause(viewport: HTMLElement | undefined) {
  if (!providerContext.isClosePausedRef.value) {
    viewport?.dispatchEvent(new CustomEvent(VIEWPORT_PAUSE))
    providerContext.isClosePausedRef.value = true
  }
}

function releasePause(viewport: HTMLElement | undefined) {
  if (providerContext.isClosePausedRef.value) {
    viewport?.dispatchEvent(new CustomEvent(VIEWPORT_RESUME))
    providerContext.isClosePausedRef.value = false
  }
}

// Whether a pause that has lost its other reasons still holds because the window is
// blurred. Asked of the document, not of `windowBlurred`: a window that never had focus
// has not sent a `blur` either.
function isPausedByWindowBlur() {
  return !providerContext.disableWindowBlurPause.value && !document.hasFocus()
}

// Releases a blur pause, including one left over after the last toast closed, which would
// otherwise keep later toasts from ever starting their timers.
//
// The window gets its focus back before the element that had it, and the `focus` of that
// element can come in a later task. The active element is already back, so read the focus
// pause from it: releasing first would run the timers until the element `focus` pauses again.
useEventListener('focus', () => {
  windowBlurred.value = false
  const viewport = viewportElement.value
  if (hasToasts.value && viewport)
    providerContext.focused.value = viewport.contains(getActiveElement())
  if (!shouldPause())
    releasePause(viewport)
})

// Focus inside the viewport and a press on a toast always pause. Hover and window blur
// pause unless turned off.
function shouldPause() {
  const { focused, hovering, disableHoverPause, disableWindowBlurPause } = providerContext
  return focused.value
    || isPressed
    || (!disableHoverPause.value && hovering.value && !pendingPointerLeave.value)
    || (!disableWindowBlurPause.value && windowBlurred.value)
}

// Applies an option that changes in the middle of an interaction.
watch([providerContext.disableHoverPause, providerContext.disableWindowBlurPause], () => {
  if (!hasToasts.value)
    return
  if (shouldPause())
    pause(viewportElement.value)
  else
    releasePause(viewportElement.value)
})

watchEffect((cleanupFn) => {
  const viewport = viewportElement.value
  if (hasToasts.value && viewport) {
    const handlePause = () => pause(viewport)

    const handlePointerMovePause = () => {
      if (!providerContext.disableHoverPause.value)
        pause(viewport)
    }

    const handleWindowBlur = () => {
      windowBlurred.value = true
      if (!providerContext.disableWindowBlurPause.value)
        pause(viewport)
    }

    const handleResume = () => releasePause(viewport)

    const handlePointerDown = () => {
      if (providerContext.disableHoverPause.value) {
        isPressed = true
        pause(viewport)
      }
    }

    const handlePointerUp = () => {
      if (isPressed) {
        isPressed = false
        if (!shouldPause())
          handleResume()
      }
    }

    const handleFocusOutResume = (event: FocusEvent) => {
      const isFocusMovingOutside = !viewport.contains(event.relatedTarget as HTMLElement)
      // The window losing focus leaves the active element where it is. Without the blur
      // pause, the focus pause has to hold until the window is back.
      const isWindowBlur = providerContext.disableWindowBlurPause.value && viewport.contains(getActiveElement())
      if (isFocusMovingOutside && !isWindowBlur) {
        providerContext.focused.value = false
        if (!shouldPause())
          handleResume()
      }
    }

    const handlePointerLeaveResume = () => {
      pendingPointerLeave.value = true
      const isFocusInside = viewport.contains(getActiveElement())
      // A blurred window keeps its pause until it is focused again.
      const isWindowBlurPause = !providerContext.disableWindowBlurPause.value && windowBlurred.value
      if (!isFocusInside && !isPressed && !isWindowBlurPause)
        handleResume()
    }

    const handlePointerMoveExpand = () => {
      pendingPointerLeave.value = false
      providerContext.hovering.value = true
    }

    const handleFocusInExpand = () => {
      providerContext.focused.value = true
    }

    // We programmatically manage tabbing as we are unable to influence
    // the source order with portals, this allows us to reverse the
    // tab order so that it runs from most recent toast to least
    const handleKeyDown = (event: KeyboardEvent) => {
      const isMetaKey = event.altKey || event.ctrlKey || event.metaKey
      const isTabKey = event.key === 'Tab' && !isMetaKey

      if (isTabKey) {
        const focusedElement = getActiveElement()
        const isTabbingBackwards = event.shiftKey
        const targetIsViewport = event.target === viewport

        // If we're back tabbing after jumping to the viewport then we simply
        // proxy focus out to the preceding document
        if (targetIsViewport && isTabbingBackwards) {
          headFocusProxyRef.value?.focus()
          return
        }

        const tabbingDirection = isTabbingBackwards ? 'backwards' : 'forwards'
        const sortedCandidates = getSortedTabbableCandidates({ tabbingDirection })
        if (focusFirst(getTabStopsAfter(sortedCandidates, focusedElement))) {
          event.preventDefault()
        }
        else {
          // If we can't focus that means we're at the edges so we
          // proxy to the corresponding exit point and let the browser handle
          // tab/shift+tab keypress and implicitly pass focus to the next valid element in the document
          isTabbingBackwards
            ? headFocusProxyRef.value?.focus()
            : tailFocusProxyRef.value?.focus()
        }
      }
    }

    viewport.addEventListener('focusin', handlePause)
    viewport.addEventListener('focusin', handleFocusInExpand)
    viewport.addEventListener('focusout', handleFocusOutResume)
    viewport.addEventListener('pointermove', handlePointerMovePause)
    viewport.addEventListener('pointermove', handlePointerMoveExpand)
    viewport.addEventListener('pointerleave', handlePointerLeaveResume)
    viewport.addEventListener('keydown', handleKeyDown)
    viewport.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('pointerup', handlePointerUp)
    window.addEventListener('pointercancel', handlePointerUp)
    window.addEventListener('blur', handleWindowBlur)

    cleanupFn(() => {
      viewport.removeEventListener('focusin', handlePause)
      viewport.removeEventListener('focusin', handleFocusInExpand)
      viewport.removeEventListener('focusout', handleFocusOutResume)
      viewport.removeEventListener('pointermove', handlePointerMovePause)
      viewport.removeEventListener('pointermove', handlePointerMoveExpand)
      viewport.removeEventListener('pointerleave', handlePointerLeaveResume)
      viewport.removeEventListener('keydown', handleKeyDown)
      viewport.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerUp)
      window.removeEventListener('blur', handleWindowBlur)
      isPressed = false
      if (!isPausedByWindowBlur())
        releasePause(viewport)
    })
  }
})

function getSortedTabbableCandidates({ tabbingDirection }: { tabbingDirection: 'forwards' | 'backwards' }) {
  const toastItems = getItems().map(i => i.ref)
  const tabbableCandidates = toastItems.map((toastNode) => {
    const toastTabbableCandidates = [toastNode, ...getTabbableCandidates(toastNode)]
    return tabbingDirection === 'forwards'
      ? toastTabbableCandidates
      : toastTabbableCandidates.reverse()
  })
  return (
    tabbingDirection === 'forwards' ? tabbableCandidates.reverse() : tabbableCandidates
  ).flat()
}
</script>

<template>
  <DismissableLayerBranch
    ref="branchRef"
    role="region"
    :aria-label="label === undefined ? t('toastViewportLabel', { hotkey: hotkeyMessage }) : typeof label === 'string' ? label.replace('{hotkey}', hotkeyMessage) : label(hotkeyMessage)"
    tabindex="-1"
    :style="{
      // incase list has size when empty (e.g. padding), we remove pointer events so
      // it doesn't prevent interactions with page elements that it overlays
      pointerEvents: hasToasts ? undefined : 'none',
    }"
  >
    <FocusProxy
      v-if="hasToasts"
      :ref="(node: Element | ComponentPublicInstance | null) => {
        if (!node) return undefined
        headFocusProxyRef = unrefElement(node as ComponentPublicInstance) as HTMLElement
        return undefined
      }"
      @focus-from-outside-viewport="() => {
        const tabbableCandidates = getSortedTabbableCandidates({
          tabbingDirection: 'forwards',
        })
        focusFirst(tabbableCandidates)
      }"
    />
    <CollectionSlot>
      <Primitive
        :ref="forwardPrimitiveRef"
        tabindex="-1"
        :as="as"
        :as-child="asChild"
        :data-expanded="providerContext.expanded.value ? '' : undefined"
        :style="{
          '--reka-toast-frontmost-height': providerContext.frontmostHeight.value
            ? `${providerContext.frontmostHeight.value}px`
            : undefined,
        }"
        v-bind="$attrs"
      >
        <slot />
      </Primitive>
    </CollectionSlot>
    <FocusProxy
      v-if="hasToasts"
      :ref="(node: Element | ComponentPublicInstance | null) => {
        if (!node) return undefined
        tailFocusProxyRef = unrefElement(node as ComponentPublicInstance) as HTMLElement
        return undefined
      }"
      @focus-from-outside-viewport="() => {
        const tabbableCandidates = getSortedTabbableCandidates({
          tabbingDirection: 'backwards',
        })
        focusFirst(tabbableCandidates)
      }"
    />
  </DismissableLayerBranch>
</template>
