<script lang="ts">
import type {
  FocusOutsideEvent,
  PointerDownOutsideEvent,
} from './utils'

import type { PrimitiveProps } from '@/Primitive'
import {
  computed,
  nextTick,
  watch,
  watchEffect,
} from 'vue'
import { useForwardExpose } from '@/shared'
import { acquireBodyPointerEvents, releaseBodyPointerEvents } from '@/shared/bodyPointerEvents'
import { context } from './context'

export interface DismissableLayerProps extends PrimitiveProps {
  /**
   * When `true`, hover/focus/click interactions will be disabled on elements outside
   * the `DismissableLayer`. Users will need to click twice on outside elements to
   * interact with them: once to close the `DismissableLayer`, and again to trigger the element.
   */
  disableOutsidePointerEvents?: boolean
}

export type DismissableLayerEmits = {
  /**
   * Event handler called when the escape key is down.
   * Can be prevented.
   */
  escapeKeyDown: [event: KeyboardEvent]
  /**
   * Event handler called when a `pointerdown` event happens outside of the `DismissableLayer`.
   * Can be prevented.
   */
  pointerDownOutside: [event: PointerDownOutsideEvent]
  /**
   * Event handler called when the focus moves outside of the `DismissableLayer`.
   * Can be prevented.
   */
  focusOutside: [ event: FocusOutsideEvent]
  /**
   * Event handler called when an interaction happens outside the `DismissableLayer`.
   * Specifically, when a `pointerdown` event happens outside or focus moves outside of it.
   * Can be prevented.
   */
  interactOutside: [ event: PointerDownOutsideEvent | FocusOutsideEvent]
}

export type DismissableLayerPrivateEmits = DismissableLayerEmits & {
  /**
   * Handler called when the `DismissableLayer` should be dismissed
   */
  dismiss: []
}

export { context }
</script>

<script setup lang="ts">
import { onKeyStroke, useEventListener } from '@vueuse/core'
import {
  Primitive,
} from '@/Primitive'
import {
  useFocusOutside,
  usePointerDownOutside,
} from './utils'

const props = withDefaults(defineProps<DismissableLayerProps & {
  /**
   * Whether the layer is currently active. A layer that stays mounted while
   * hidden (e.g. a Dialog with `unmountOnHide: false`) must opt out of the
   * layer stack, otherwise it would be treated as the topmost layer and
   * swallow Escape / outside interactions meant for the visible one.
   * Kept out of the public `DismissableLayerProps` on purpose — it is
   * internal plumbing between primitives.
   */
  present?: boolean
  /**
   * Whether the layer is animating out. A leaving layer keeps blocking outside
   * pointer events until it unmounts, but leaves the layer stack straight away,
   * so the layer below takes Escape and outside interactions during the exit.
   * Internal, like `present`.
   */
  exiting?: boolean
}>(), {
  disableOutsidePointerEvents: false,
  present: true,
  exiting: false,
})

const emits = defineEmits<DismissableLayerPrivateEmits>()

// In the layer stack: present and not leaving.
const isActive = computed(() => props.present && !props.exiting)

const { forwardRef, currentElement: layerElement } = useForwardExpose()
// `undefined` on the server, where there is no document to fall back to.
const ownerDocument = computed<Document | undefined>(
  () => layerElement.value?.ownerDocument ?? globalThis.document,
)

const layers = computed(() => context.layersRoot)

const index = computed(() => {
  return layerElement.value
    ? Array.from(layers.value).indexOf(layerElement.value)
    : -1
})

const isBodyPointerEventsDisabled = computed(() => {
  return context.layersWithOutsidePointerEventsDisabled.size > 0
})

const isPointerEventsEnabled = computed(() => {
  const localLayers = Array.from(layers.value)
  // Not `.has(layer)`: a reactive `has` tracks each layer as a key and keeps it alive (#3465).
  const layersWithOutsidePointerEventsDisabled = Array.from(context.layersWithOutsidePointerEventsDisabled)
  // Take the highest blocking layer in stack order. A leaving layer still blocks
  // the page but is out of the stack, so the layers left in it keep taking
  // pointer events; a layer reopened while leaving goes back on top of the stack.
  const [highestLayerWithOutsidePointerEventsDisabled] = localLayers.filter(layer => layersWithOutsidePointerEventsDisabled.includes(layer)).slice(-1)
  const highestLayerWithOutsidePointerEventsDisabledIndex = localLayers.indexOf(highestLayerWithOutsidePointerEventsDisabled)

  return index.value >= highestLayerWithOutsidePointerEventsDisabledIndex
})

// A layer that stays mounted while hidden (e.g. a Dialog with `unmountOnHide: false`)
// must not listen while it is not present, hence the `present` guard passed as `enabled`.
// On touch the dispatch is deferred to the `click` event, so a `pointerdown` captured
// while hidden would be delivered right after the layer opened and dismiss it on the
// very interaction that opened it.
const pointerDownOutside = usePointerDownOutside(async (event) => {
  const isPointerDownOnBranch = [...context.branches].some(branch =>
    branch?.contains(event.target as HTMLElement),
  )

  if (!isActive.value || isPointerDownOnBranch)
    return
  emits('pointerDownOutside', event)
  emits('interactOutside', event)
  await nextTick()
  if (!event.defaultPrevented)
    emits('dismiss')
}, layerElement, () => isActive.value, () => isPointerEventsEnabled.value)

// A focus move during a touch press outside is handled after that press's deferred
// `pointerDownOutside`, the order a mouse press produces (see `runAfterTouchPress`).
const focusOutside = useFocusOutside(event => pointerDownOutside.runAfterTouchPress(() => {
  const isFocusInBranch = [...context.branches].some(branch =>
    branch?.contains(event.target as HTMLElement),
  )

  if (!isActive.value || isFocusInBranch)
    return
  emits('focusOutside', event)
  emits('interactOutside', event)
  if (!event.defaultPrevented)
    emits('dismiss')
}), layerElement)
useEventListener(layerElement, 'focus', focusOutside.onFocusCapture, { capture: true })
useEventListener(layerElement, 'blur', focusOutside.onBlurCapture, { capture: true })

onKeyStroke('Escape', (event) => {
  // A layer that stays mounted while hidden (e.g. a Dialog with
  // `unmountOnHide: false`) is out of the layer stack, so its `index` is `-1`.
  // When no layer is visible (`size === 0`), `-1 === size - 1` would otherwise
  // make it look like the highest layer and emit `escapeKeyDown` / `dismiss`.
  if (!isActive.value)
    return
  const isHighestLayer = index.value === layers.value.size - 1
  if (!isHighestLayer)
    return
  emits('escapeKeyDown', event)
  if (!event.defaultPrevented) {
    event.preventDefault()
    emits('dismiss')
  }
}, {
  // Listen on the layer's own window so Escape works for a layer rendered
  // inside an iframe, whose key events never reach the top-level window.
  target: () => ownerDocument.value?.defaultView ?? globalThis.window,
})

// Use `watch` with explicit sources (instead of `watchEffect`) so this effect
// only re-runs when `layerElement` or `disableOutsidePointerEvents` change.
// Reading `context.layersWithOutsidePointerEventsDisabled.size` inside the
// callback must NOT make it reactive: otherwise adding/removing any other
// layer would re-run this effect and its cleanup could prematurely restore the
// body's `pointer-events` while an ancestor layer is still open (#2674).
watch(
  [layerElement, () => props.disableOutsidePointerEvents, () => props.present],
  ([element, disableOutsidePointerEvents, present], _, onCleanup) => {
    if (!element || !present)
      return
    if (disableOutsidePointerEvents) {
      const doc = element.ownerDocument
      acquireBodyPointerEvents(doc, element)
      context.layersWithOutsidePointerEventsDisabled.add(element)

      // Remove this layer from the set and release its share of the body's
      // `pointer-events` on cleanup (re-run via prop toggle, or unmount).
      // Removing here — rather than relying solely on the unmount-only effect
      // below — keeps the set accurate when `disableOutsidePointerEvents`
      // toggles `true -> false` while still mounted (e.g. a modal Menu
      // closing). The shared owner restores the body only once the last
      // layer or scroll lock lets go, whatever the cleanup order (#2674, #2867).
      onCleanup(() => {
        context.layersWithOutsidePointerEventsDisabled.delete(element)
        releaseBodyPointerEvents(doc, element)
      })
    }
  },
  { immediate: true },
)

// Membership in the layer stack follows presence, not mount: a hidden layer
// (e.g. a closed Dialog with `unmountOnHide: false`) must leave the stack so
// Escape and outside interactions target the layer that is actually visible.
// Kept separate from the pointer-events watch above so a
// `disableOutsidePointerEvents` toggle alone never re-orders the stack.
watch(
  [layerElement, isActive],
  ([element, active], _, onCleanup) => {
    if (!element || !active)
      return
    layers.value.add(element)
    onCleanup(() => {
      layers.value.delete(element)
    })
  },
  { immediate: true },
)

watchEffect((cleanupFn) => {
  cleanupFn(() => {
    if (!layerElement.value)
      return
    layers.value.delete(layerElement.value)
    context.layersWithOutsidePointerEventsDisabled.delete(layerElement.value)
  })
})
</script>

<template>
  <Primitive
    :ref="forwardRef"
    :as-child="asChild"
    :as="as"
    data-dismissable-layer
    :style="{
      pointerEvents: isBodyPointerEventsDisabled
        ? isPointerEventsEnabled
          ? 'auto'
          : 'none'
        : undefined,
    }"
    @pointerdown.capture="pointerDownOutside.onPointerDownCapture"
  >
    <slot />
  </Primitive>
</template>
