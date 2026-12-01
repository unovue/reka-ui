<script setup>
// Tree, large-collection scenario: ONE instance with `items` items
import { TreeItem, TreeRoot } from 'reka-ui'
import { computed } from 'vue'
import { folderKeys, makeTree } from '../collection.js'

const props = defineProps({ items: { type: Number, default: 1000 } })
const tree = computed(() => makeTree(props.items))
const expanded = computed(() => folderKeys(tree.value))
</script>

<template>
  <div class="ci">
    <TreeRoot
      v-slot="{ flattenItems }"
      :items="tree"
      :get-key="item => item.title"
      :default-expanded="expanded"
      class="big"
    >
      <TreeItem
        v-for="item in flattenItems"
        :key="item._id"
        v-bind="item.bind"
      >
        {{ item.value.title }}
      </TreeItem>
    </TreeRoot>
  </div>
</template>
