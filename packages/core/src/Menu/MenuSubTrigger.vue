<script lang="ts">
import type { MenuItemImplProps } from './MenuItemImpl.vue'
import type { Side } from './utils'

export interface MenuSubTriggerProps extends MenuItemImplProps {
  /**
   * How long (in milliseconds) the pointer is given to reach the submenu after leaving the trigger.
   * While it moves towards the submenu within this time, hovering other items won't close the submenu.
   * Increase it for users who move the pointer slowly or on devices under heavy load.
   * @defaultValue 300
   */
  graceDuration?: number
}
</script>

<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import { reactiveOmit } from '@vueuse/shared'
import { mergeProps, nextTick, onUnmounted, ref, watch } from 'vue'
import { usePopperAnchor } from '@/Popper/usePopperAnchor'
import { getActiveElement, useForwardElement, useId, useRenderedContentId, useTriggerId } from '@/shared'
import { injectMenuContentContext } from './MenuContentImpl.vue'
import MenuItemImpl from './MenuItemImpl.vue'
import { injectMenuContext, injectMenuRootContext } from './MenuRoot.vue'
import { injectMenuSubContext } from './MenuSub.vue'
import { focusMenuContent, isMouseEvent, SELECTION_KEYS, SUB_OPEN_KEYS } from './utils'

defineOptions({
  // `$attrs` are merged under the part's own bindings: the precedence the
  // former `MenuAnchor` (as-child) wrapper gave them.
  inheritAttrs: false,
})

const props = withDefaults(defineProps<MenuSubTriggerProps>(), {
  graceDuration: 300,
})
// `graceDuration` is not a `MenuItemImpl` prop, so it would land on the DOM element.
const itemProps = reactiveOmit(props, 'graceDuration')

const menuContext = injectMenuContext()
const rootContext = injectMenuRootContext()
const subContext = injectMenuSubContext()
const contentContext = injectMenuContentContext()

watch(menuContext.open, (open) => {
  if (open) {
    contentContext.activeSubmenuContext.value = {
      onOpenChange: menuContext.onOpenChange,
      trigger: subContext.trigger,
    }
  }
  else if (contentContext.activeSubmenuContext.value?.trigger.value === subContext.trigger.value) {
    contentContext.activeSubmenuContext.value = undefined
  }
})

const openTimerRef = ref<number | null>(null)

// A consumer `id` (or an `id` on the asChild child) is the trigger's id, which the content's
// `aria-labelledby` follows. `aria-controls` references the content only while it is rendered.
useTriggerId(subContext, subContext.trigger, () => useId(undefined, 'reka-menu-sub-trigger'), true)
const contentId = useRenderedContentId(subContext, menuContext)

function clearOpenTimer() {
  if (openTimerRef.value)
    window.clearTimeout(openTimerRef.value)
  openTimerRef.value = null
}

onUnmounted(() => {
  clearOpenTimer()
})

function handlePointerMove(event: PointerEvent) {
  if (!isMouseEvent(event))
    return
  const defaultPrevented = contentContext.onItemEnter(event)
  if (defaultPrevented)
    return

  if (!props.disabled && !menuContext.open.value && !openTimerRef.value) {
    contentContext.onPointerGraceIntentChange(null)
    openTimerRef.value = window.setTimeout(() => {
      menuContext.onOpenChange(true, 'trigger-hover', event)
      clearOpenTimer()
    }, 100)
  }
}

async function handlePointerLeave(event: PointerEvent) {
  if (!isMouseEvent(event))
    return
  clearOpenTimer()

  const contentRect = menuContext.content.value?.getBoundingClientRect()
  if (contentRect?.width) {
    // TODO (Radix UI): make sure to update this when we change positioning logic
    // https://github.com/radix-ui/primitives/blob/main/packages/react/menu/src/Menu.tsx#L1088
    const side = menuContext.content.value?.dataset.side as Side

    const rightSide = side === 'right'
    const bleed = rightSide ? -5 : +5
    const contentNearEdge = contentRect[rightSide ? 'left' : 'right']
    const contentFarEdge = contentRect[rightSide ? 'right' : 'left']

    contentContext.onPointerGraceIntentChange({
      area: [
        // Apply a bleed on clientX to ensure that our exit point is
        // consistently within polygon bounds
        { x: event.clientX + bleed, y: event.clientY },
        { x: contentNearEdge, y: contentRect.top },
        { x: contentFarEdge, y: contentRect.top },
        { x: contentFarEdge, y: contentRect.bottom },
        { x: contentNearEdge, y: contentRect.bottom },
      ],
      side,
    })

    window.clearTimeout(contentContext.pointerGraceTimerRef.value)
    contentContext.pointerGraceTimerRef.value = window.setTimeout(
      () => contentContext.onPointerGraceIntentChange(null),
      props.graceDuration,
    )
  }
  else {
    const defaultPrevented = contentContext.onTriggerLeave(event)
    if (defaultPrevented)
      return

    // There's 100ms where the user may leave an item before the submenu was opened.
    contentContext.onPointerGraceIntentChange(null)
  }
}

async function handleKeyDown(event: KeyboardEvent) {
  const isTypingAhead = contentContext.searchRef.value !== ''
  if (props.disabled || (isTypingAhead && event.key === ' '))
    return
  if (SUB_OPEN_KEYS[rootContext.dir.value].includes(event.key)) {
    // Enter/Space activate the trigger; ArrowRight/ArrowLeft are list navigation.
    const opened = menuContext.onOpenChange(true, SELECTION_KEYS.includes(event.key) ? 'trigger-press' : 'list-navigation', event)
    // prevent window from scrolling
    event.preventDefault()
    // `false` is either "already open" (re-focus the content below) or a
    // cancelled open (`beforeUpdate:open`) — never move focus into a closed submenu.
    if (!opened && !menuContext.open.value)
      return

    await nextTick()
    // The trigger may hold focus if opened via pointer interaction
    // so we ensure content is given focus again when switching to keyboard.
    // Focus the content's opening already moved into it stays where it is.
    const content = menuContext.content.value
    if (!content?.contains(getActiveElement(content)))
      focusMenuContent(content)
  }
}

const { forwardRef, currentElement, expose } = useForwardElement()
defineExpose(expose)
const anchor = usePopperAnchor({ consumerAttrs: true, element: currentElement, scope: 'menu' })

function setTriggerRef(item: Element | ComponentPublicInstance | null) {
  forwardRef(item)
  if (item)
    subContext?.onTriggerChange((item as ComponentPublicInstance).$el)
}
</script>

<template>
  <MenuItemImpl
    v-bind="mergeProps(anchor.consumerAttrs($attrs), itemProps)"
    :id="subContext.triggerId"
    :ref="setTriggerRef"
    aria-haspopup="menu"
    :aria-expanded="menuContext.open.value"
    :aria-controls="menuContext.open.value ? contentId : undefined"
    :data-popup-open="menuContext.open.value ? '' : undefined"
    @click="
      async (event: MouseEvent) => {
        if (props.disabled || event.defaultPrevented) return;
        /**
         * We manually focus because iOS Safari doesn't always focus on click (e.g. buttons)
         * and we rely heavily on `onFocusOutside` for submenus to close when switching
         * between separate submenus.
         */
        (event.currentTarget as HTMLElement)?.focus();
        if (!menuContext.open.value) menuContext.onOpenChange(true, 'trigger-press', event);
      }
    "
    @pointermove="handlePointerMove"
    @pointerleave="handlePointerLeave"
    @keydown="handleKeyDown"
  >
    <slot />
  </MenuItemImpl>
</template>
