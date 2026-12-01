<script setup>
// DropdownMenu, large-collection scenario: ONE instance with `items` items
import { DropdownMenuContent, DropdownMenuItem, DropdownMenuPortal, DropdownMenuRoot, DropdownMenuTrigger } from 'reka-ui'
import { computed } from 'vue'
import { makeOpts } from '../collection.js'

const props = defineProps({ items: { type: Number, default: 1000 } })
const opts = computed(() => makeOpts(props.items))
</script>

<template>
  <div class="ci">
    <DropdownMenuRoot>
      <DropdownMenuTrigger class="trg">
        Menu
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent class="big">
          <DropdownMenuItem
            v-for="o in opts"
            :key="o.value"
          >
            {{ o.label }}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>
  </div>
</template>
