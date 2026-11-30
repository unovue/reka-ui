<script setup vapor lang="ts">
import {
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
  DialogTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
  PopoverContent,
  PopoverPortal,
  PopoverRoot,
  PopoverTrigger,
  TooltipContent,
  TooltipPortal,
  TooltipProvider,
  TooltipRoot,
  TooltipTrigger,
} from '#reka'
import { ref } from 'vue'

const menu = ref(false)
const dialog = ref(false)
const popover = ref(false)
const tooltip = ref(false)

defineExpose({ menu, dialog, popover, tooltip })
</script>

<template>
  <div style="padding: 40px">
    <DropdownMenuRoot v-model:open="menu">
      <DropdownMenuTrigger id="menu-trigger">
        Menu
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent id="menu-content">
          <DropdownMenuItem>Item</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>

    <DialogRoot v-model:open="dialog">
      <DialogTrigger id="dialog-trigger">
        Dialog
      </DialogTrigger>
      <DialogPortal>
        <DialogOverlay id="dialog-overlay" />
        <DialogContent id="dialog-content">
          <DialogTitle>Title</DialogTitle>
          <DialogDescription>Description</DialogDescription>
        </DialogContent>
      </DialogPortal>
    </DialogRoot>

    <PopoverRoot v-model:open="popover">
      <PopoverTrigger id="popover-trigger">
        Popover
      </PopoverTrigger>
      <PopoverPortal>
        <PopoverContent id="popover-content">
          Content
        </PopoverContent>
      </PopoverPortal>
    </PopoverRoot>

    <TooltipProvider :delay-duration="0">
      <TooltipRoot v-model:open="tooltip">
        <TooltipTrigger id="tooltip-trigger">
          Tooltip
        </TooltipTrigger>
        <TooltipPortal>
          <TooltipContent id="tooltip-content">
            Tip
          </TooltipContent>
        </TooltipPortal>
      </TooltipRoot>
    </TooltipProvider>
  </div>
</template>
