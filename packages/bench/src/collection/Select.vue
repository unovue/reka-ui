<script setup>
// Select, large-collection scenario: ONE instance with `items` items
import { SelectContent, SelectIcon, SelectItem, SelectItemIndicator, SelectItemText, SelectPortal, SelectRoot, SelectTrigger, SelectValue, SelectViewport } from 'reka-ui'
import { computed } from 'vue'
import { makeOpts } from '../collection.js'

const props = defineProps({ items: { type: Number, default: 1000 } })
const opts = computed(() => makeOpts(props.items))
</script>

<template>
  <div class="ci">
    <SelectRoot>
      <SelectTrigger class="trg">
        <SelectValue placeholder="Pick" /><SelectIcon>v</SelectIcon>
      </SelectTrigger>
      <SelectPortal>
        <SelectContent
          position="popper"
          class="big"
        >
          <SelectViewport>
            <SelectItem
              v-for="o in opts"
              :key="o.value"
              :value="o.value"
            >
              <SelectItemText>{{ o.label }}</SelectItemText><SelectItemIndicator>✓</SelectItemIndicator>
            </SelectItem>
          </SelectViewport>
        </SelectContent>
      </SelectPortal>
    </SelectRoot>
  </div>
</template>
