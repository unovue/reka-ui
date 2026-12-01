<script setup>
// Tabs, large-collection scenario: ONE instance with `items` items
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from 'reka-ui'
import { computed } from 'vue'
import { makeOpts } from '../collection.js'

const props = defineProps({ items: { type: Number, default: 1000 } })
const opts = computed(() => makeOpts(props.items))
</script>

<template>
  <div class="ci">
    <TabsRoot default-value="v0">
      <TabsList>
        <TabsTrigger
          v-for="o in opts"
          :key="o.value"
          :value="o.value"
        >
          {{ o.label }}
        </TabsTrigger>
      </TabsList>
      <TabsContent
        v-for="o in opts"
        :key="o.value"
        :value="o.value"
      >
        Panel {{ o.label }}
      </TabsContent>
    </TabsRoot>
  </div>
</template>
