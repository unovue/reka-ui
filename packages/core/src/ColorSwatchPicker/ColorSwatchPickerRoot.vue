<script lang="ts">
import type { ListboxRootEmits, ListboxRootProps } from '@/Listbox'
import { useForwardPropsEmits } from '@/shared'

export interface ColorSwatchPickerRootProps extends Omit<ListboxRootProps, 'by' | 'keepFocusOnValueChange'> {
  defaultValue?: string | string[]
  modelValue?: string | string[]
}

export type ColorSwatchPickerRootEmits = ListboxRootEmits
</script>

<script setup lang="ts">
import { ListboxContent, ListboxRoot } from '@/Listbox'

const props = withDefaults(defineProps<ColorSwatchPickerRootProps>(), {
  as: 'div',
  defaultValue: undefined,
  dir: 'ltr',
  disabled: false,
  loop: false,
  orientation: 'horizontal',
})

const emits = defineEmits<ColorSwatchPickerRootEmits>()

const forwarded = useForwardPropsEmits(props, emits)
</script>

<template>
  <!-- @vue-generic {string} -->
  <ListboxRoot
    v-slot="slotProps"
    v-bind="forwarded"
    :default-value="defaultValue ?? (multiple ? [] : '')"
    as-child
  >
    <ListboxContent
      :as-child="asChild"
      :as="as"
    >
      <slot :model-value="slotProps.modelValue" />
    </ListboxContent>
  </ListboxRoot>
</template>
