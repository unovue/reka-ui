<script lang="ts">
import type { ListboxItemIndicatorProps } from '@/Listbox'

export interface ComboboxItemIndicatorProps extends ListboxItemIndicatorProps {}
</script>

<script setup lang="ts">
// Same implementation as `Listbox/ListboxItemIndicator.vue`, rendered directly
// rather than wrapping it, so each option mounts one indicator instance. Keep
// the two files in step.
import { injectListboxItemContext } from '@/Listbox'
import { Presence } from '@/Presence'
import { renderAs } from '@/Primitive/renderAs'
import { selectionState, useForwardElement } from '@/shared'
import { useLingeringPresence } from '@/shared/useLingeringPresence'

const props = withDefaults(defineProps<ComboboxItemIndicatorProps>(), {
  as: 'span',
})

const { forwardRef, expose } = useForwardElement()
defineExpose(expose)
const itemContext = injectListboxItemContext()

// Mounts no `Presence` while not shown; see `useLingeringPresence`.
const shown = () => props.forceMount || itemContext.isSelected.value
const lingering = useLingeringPresence(shown)
</script>

<template>
  <Presence
    v-if="lingering.mounted()"
    :present="shown()"
    :appear="lingering.appear()"
    @vue:mounted="lingering.onMounted"
    @complete="lingering.onComplete"
  >
    <component
      :is="renderAs(as, asChild)"
      :ref="forwardRef"
      aria-hidden="true"
      :data-state="selectionState(itemContext.isSelected.value)"
    >
      <slot />
    </component>
  </Presence>
</template>
