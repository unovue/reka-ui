<script setup>
// RadioGroup, large-collection scenario: ONE instance with `items` items
import { RadioGroupIndicator, RadioGroupItem, RadioGroupRoot } from 'reka-ui'
import { computed } from 'vue'
import { makeOpts } from '../collection.js'

const props = defineProps({ items: { type: Number, default: 1000 } })
const opts = computed(() => makeOpts(props.items))
</script>

<template>
  <div class="ci">
    <RadioGroupRoot default-value="v0">
      <RadioGroupItem
        v-for="o in opts"
        :key="o.value"
        :value="o.value"
      >
        <RadioGroupIndicator />
      </RadioGroupItem>
    </RadioGroupRoot>
  </div>
</template>
