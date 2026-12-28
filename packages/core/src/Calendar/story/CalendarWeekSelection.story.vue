<script setup lang="ts">
import CalendarWeekSelection from './_CalendarWeekSelection.vue'
</script>

<template>
  <Story
    id="calendar-week-selection"
    title="Calendar/Week Selection"
    :layout="{ type: 'single' }"
  >
    <Variant title="Week selection">
      <CalendarWeekSelection />
    </Variant>
  </Story>
</template>
