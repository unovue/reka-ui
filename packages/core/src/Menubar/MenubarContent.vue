<script lang="ts">
import type { MenuContentEmits, MenuContentProps } from '@/Menu'
import { useCollection } from '@/Collection'

export type MenubarContentEmits = Omit<MenuContentEmits, 'entryFocus'>

export interface MenubarContentProps extends MenuContentProps {}
</script>

<script setup lang="ts">
import { ref } from 'vue'
import { isTriggerPressInFlight } from '@/DismissableLayer/utils'
import { focus, hasFocusLeftScope } from '@/FocusScope/utils'
import { injectMenuContext, MenuContent } from '@/Menu'
import { omitEntryFocusListener } from '@/Menu/utils'
import { useContentId, useForwardExpose, useForwardPropsEmits, useId } from '@/shared'
import { wrapArray } from '@/shared/useTypeahead'
import { injectMenubarMenuContext } from './MenubarMenu.vue'
import { injectMenubarRootContext } from './MenubarRoot.vue'

defineOptions({
  inheritAttrs: false,
})

const props = withDefaults(defineProps<MenubarContentProps>(), {
  align: 'start',
})
const emits = defineEmits<MenubarContentEmits>()
const forwarded = useForwardPropsEmits(props, emits)
useForwardExpose()

const rootContext = injectMenubarRootContext()
const menuContext = injectMenubarMenuContext()

const menuContentContext = injectMenuContext()
menuContext.contentId ||= useId(undefined, 'reka-menubar-content')
useContentId(menuContext, menuContentContext.content)

const { getItems } = useCollection({ key: 'Menubar' })

const hasInteractedOutsideRef = ref(false)

// A content kept mounted while closed (`unmountOnHide: false`) is hidden, not unmounted, so
// no `closeAutoFocus` returns focus. Return it to the trigger as on unmount, unless another
// menu of the menubar opened in its place, or focus moved on to another layer.
menuContentContext.onContentHide(({ container }) => {
  const menubarOpen = Boolean(rootContext.modelValue.value)
  if (!menubarOpen && !hasInteractedOutsideRef.value && !hasFocusLeftScope(container ?? null))
    focus(menuContext.triggerElement.value)
  hasInteractedOutsideRef.value = false
})

function handleArrowNavigation(event: KeyboardEvent) {
  const target = event.target as HTMLElement
  const targetIsSubTrigger = target.hasAttribute(
    'data-reka-menubar-subtrigger',
  )
  const isKeyDownInsideSubmenu = target.closest('[data-reka-menubar-content]') !== event.currentTarget

  const prevMenuKey = rootContext.dir.value === 'rtl' ? 'ArrowRight' : 'ArrowLeft'
  const isPrevKey = prevMenuKey === event.key
  const isNextKey = !isPrevKey

  // Prevent navigation when we're opening a submenu
  if (isNextKey && targetIsSubTrigger)
    return
  // or when we're closing a submenu rendered inside this content
  if (isPrevKey && isKeyDownInsideSubmenu)
    return

  let candidateValues = getItems().filter(i => i.ref.dataset.disabled !== '').map(i => i.ref.dataset.value)
  if (isPrevKey)
    candidateValues.reverse()

  const currentIndex = candidateValues.indexOf(menuContext.value)

  candidateValues = rootContext.loop.value
    ? wrapArray(candidateValues, currentIndex + 1)
    : candidateValues.slice(currentIndex + 1)

  const [nextValue] = candidateValues
  if (nextValue)
    rootContext.onMenuOpen(nextValue)
}
</script>

<template>
  <MenuContent
    :id="menuContext.contentId"
    data-reka-menubar-content=""
    :aria-labelledby="menuContext.triggerId"
    :style="{
      '--reka-menubar-content-transform-origin':
        'var(--reka-popper-transform-origin)',
      '--reka-menubar-content-available-width':
        'var(--reka-popper-available-width)',
      '--reka-menubar-content-available-height':
        'var(--reka-popper-available-height)',
      '--reka-menubar-trigger-width': 'var(--reka-popper-anchor-width)',
      '--reka-menubar-trigger-height': 'var(--reka-popper-anchor-height)',
    }"
    v-bind="{ ...forwarded, ...omitEntryFocusListener($attrs) }"
    @close-auto-focus="(event) => {
      if (!event.defaultPrevented) {
        const menubarOpen = Boolean(rootContext.modelValue.value);
        if (!menubarOpen && !hasInteractedOutsideRef) {
          focus(menuContext.triggerElement.value);
        }

        // Always prevent auto focus because we either focus manually or want user agent focus
        event.preventDefault();
      }

      hasInteractedOutsideRef = false;
    }"
    @focus-outside="(event) => {
      const target = event.target as HTMLElement;
      const isMenubarTrigger = getItems().filter(i => i.ref.dataset.disabled !== '').some((i) => i.ref.contains(target));
      // WebKit does not focus a pressed button but its focusable ancestor: pressing a
      // trigger focuses the menubar itself, which must not close the menu it opens (#3360).
      const trigger = menuContext.triggerElement.value;
      const isMenubar = isTriggerPressInFlight(trigger) && target === trigger?.closest('[role=menubar]');
      if (isMenubarTrigger || isMenubar) event.preventDefault();
    }"
    @interact-outside="
      (event) => {
        hasInteractedOutsideRef = true;
      }
    "
    @entry-focus="(event) => {
      if (!menuContext.wasKeyboardTriggerOpenRef.value) event.preventDefault()
    }"
    @keydown.arrow-right.arrow-left="handleArrowNavigation"
  >
    <slot />
  </MenuContent>
</template>
