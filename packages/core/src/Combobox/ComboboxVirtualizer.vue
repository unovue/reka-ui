<script lang="ts">
export interface ComboboxVirtualizerProps<T extends AcceptableValue = AcceptableValue> extends ListboxVirtualizerProps<T> {}

export type ComboboxVirtualizerEmits = {
  /** Emitted when the loading row enters the rendered range. */
  loadMore: [chunkSize: number]
  /** Emitted when the last option enters the rendered range. */
  infiniteScroll: []
}
</script>

<script setup lang="ts" generic="T extends AcceptableValue = AcceptableValue">
import type { VirtualItem, Virtualizer } from '@tanstack/vue-virtual'
import type { ListboxVirtualizerProps } from '@/Listbox/ListboxVirtualizer.vue'
import type { AcceptableValue } from '@/shared/types'
import ListboxVirtualizer from '@/Listbox/ListboxVirtualizer.vue'
import { injectComboboxRootContext } from './ComboboxRoot.vue'

const props = withDefaults(defineProps<ComboboxVirtualizerProps<T>>(), {
  hasMore: false,
  infiniteScroll: false,
  loadMoreChunkSize: 25,
})
const emits = defineEmits<ComboboxVirtualizerEmits>()

defineSlots<{
  default?: (props: {
    option: T
    virtualizer: Virtualizer<HTMLElement, Element>
    virtualItem: VirtualItem
  }) => any
  loading?: (props: {
    virtualizer: Virtualizer<HTMLElement, Element>
    virtualItem: VirtualItem
  }) => any
}>()

const rootContext = injectComboboxRootContext()
// set virtual true when this component mounted
rootContext.isVirtual.value = true
</script>

<template>
  <ListboxVirtualizer
    v-bind="props"
    @load-more="chunkSize => emits('loadMore', chunkSize)"
    @infinite-scroll="emits('infiniteScroll')"
  >
    <template #default="slotProps">
      <slot v-bind="slotProps" />
    </template>
    <template #loading="loadingSlotProps">
      <slot
        name="loading"
        v-bind="loadingSlotProps"
      />
    </template>
  </ListboxVirtualizer>
</template>
