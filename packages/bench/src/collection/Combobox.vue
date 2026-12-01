<script setup>
// Combobox, large-collection scenario: ONE instance with `items` items
import { ComboboxAnchor, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxItemIndicator, ComboboxPortal, ComboboxRoot, ComboboxTrigger, ComboboxViewport } from 'reka-ui'
import { computed } from 'vue'
import { makeOpts } from '../collection.js'

const props = defineProps({ items: { type: Number, default: 1000 } })
const opts = computed(() => makeOpts(props.items))
</script>

<template>
  <div class="ci">
    <ComboboxRoot>
      <ComboboxAnchor>
        <ComboboxInput placeholder="Fruit" />
        <ComboboxTrigger class="trg">
          v
        </ComboboxTrigger>
      </ComboboxAnchor>
      <ComboboxPortal>
        <ComboboxContent class="big">
          <ComboboxViewport>
            <ComboboxEmpty>None</ComboboxEmpty>
            <ComboboxItem
              v-for="o in opts"
              :key="o.value"
              :value="o.label"
            >
              {{ o.label }}<ComboboxItemIndicator>✓</ComboboxItemIndicator>
            </ComboboxItem>
          </ComboboxViewport>
        </ComboboxContent>
      </ComboboxPortal>
    </ComboboxRoot>
  </div>
</template>
