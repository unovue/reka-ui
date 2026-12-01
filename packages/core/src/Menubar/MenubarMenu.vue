<script lang="ts">
import type { Ref } from 'vue'
import { createRekaContext, useId } from '@/shared'

export interface MenubarMenuProps {
  /**
   * A unique value that associates the item with an active value when the navigation menu is controlled.
   *
   * This prop is managed automatically when uncontrolled.
   */
  value?: string
}

export type MenubarMenuEmits = {
  /** Event handler called after the open or close animations of the content have finished. */
  'update:openComplete': [value: boolean]
}

export type MenubarMenuContext = {
  value: string
  triggerId: string
  triggerElement: Ref<HTMLElement | undefined>
  contentId: string
  wasKeyboardTriggerOpenRef: Ref<boolean>
}

export const [injectMenubarMenuContext, provideMenubarMenuContext]
  = createRekaContext<MenubarMenuContext>('MenubarMenu')
</script>

<script setup lang="ts">
import { provideMenuContext, provideMenuRootContext } from '@/Menu/MenuRoot.vue'
import { providePopperRoot } from '@/Popper/PopperRootContext'
import { injectMenubarRootContext } from './MenubarRoot.vue'
import { useMenubarMenu } from './useMenubar'

// Renders only its slot, so attrs have no element to land on (dropped, without a warning).
defineOptions({ inheritAttrs: false })

const props = defineProps<MenubarMenuProps>()
const emits = defineEmits<MenubarMenuEmits>()

const value = useId(props.value)
const rootContext = injectMenubarRootContext()

// `useMenubarMenu` composes `useMenuRoot` with `open` derived from the menubar
// model; the Menu's close requests go back to the menubar with their reason.
// The SSR-stable ids stay in the shell.
const { context, menuContext, menuRootContext } = useMenubarMenu(rootContext, {
  value,
  contentId: useId(undefined, 'reka-menubar-content'),
  onOpenComplete: value => emits('update:openComplete', value),
})

provideMenuContext(menuContext)
provideMenuRootContext(menuRootContext)
provideMenubarMenuContext(context)

providePopperRoot('menu')
</script>

<template>
  <slot />
</template>
