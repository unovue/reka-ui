<script setup>
// ToggleGroup, large-collection scenario: ONE instance with `items` items
import { ToggleGroupItem, ToggleGroupRoot } from 'reka-ui'
import { computed } from 'vue'
import { makeOpts } from '../collection.js'

const props = defineProps({ items: { type: Number, default: 1000 } })
const opts = computed(() => makeOpts(props.items))
</script>

<template>
  <div class="ci">
    <ToggleGroupRoot
      type="single"
      default-value="v0"
    >
      <ToggleGroupItem
        v-for="o in opts"
        :key="o.value"
        :value="o.value"
      >
        {{ o.label }}
      </ToggleGroupItem>
    </ToggleGroupRoot>
  </div>
</template>
