<script setup vapor lang="ts">
import {
  DialogContent,
  DialogDescription,
  DialogPortal,
  DialogRoot,
  DialogTitle,
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
} from '#reka'
import { ref } from 'vue'

const forced = ref(false)
const extra = ref(false)

defineExpose({ forced, extra })
</script>

<template>
  <!-- `forceMount` on the portal keeps the content rendered while closed -->
  <PopoverRoot v-model:open="forced">
    <PopoverPortal force-mount>
      <PopoverContent
        id="forced-content"
        force-mount
      >
        Kept
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>

  <!-- an element next to the content parts -->
  <DialogRoot v-model:open="extra">
    <DialogPortal>
      <div id="extra-element">
        Extra
      </div>
      <DialogContent id="extra-content">
        <DialogTitle>Title</DialogTitle>
        <DialogDescription>Description</DialogDescription>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>
