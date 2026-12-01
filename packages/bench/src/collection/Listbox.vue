<script setup>
// Listbox, large-collection scenario: ONE instance with `items` items
import { ListboxContent, ListboxItem, ListboxItemIndicator, ListboxRoot } from 'reka-ui'
import { computed } from 'vue'
import { makeOpts } from '../collection.js'

const props = defineProps({ items: { type: Number, default: 1000 } })
const opts = computed(() => makeOpts(props.items))
</script>

<template>
  <div class="ci">
    <ListboxRoot>
      <ListboxContent class="big">
        <ListboxItem
          v-for="o in opts"
          :key="o.value"
          :value="o.value"
        >
          {{ o.label }}<ListboxItemIndicator>✓</ListboxItemIndicator>
        </ListboxItem>
      </ListboxContent>
    </ListboxRoot>
  </div>
</template>
