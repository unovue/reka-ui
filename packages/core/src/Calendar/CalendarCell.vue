<script lang="ts">
import type { DateValue } from '@internationalized/date'
import type { PrimitiveProps } from '@/Primitive'

export interface CalendarCellProps extends PrimitiveProps {
  /** The date value for the cell */
  date: DateValue
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { Primitive } from '@/Primitive'
import { injectCalendarRootContext } from './CalendarRoot.vue'

const props = withDefaults(defineProps<CalendarCellProps>(), { as: 'td' })
const rootContext = injectCalendarRootContext()
const isDisabled = computed(() =>
  rootContext.isDateDisabled(props.date)
  || (rootContext.disableDaysOutsideCurrentView.value && rootContext.isOutsideVisibleView(props.date)),
)
</script>

<template>
  <Primitive
    :as="as"
    :as-child="asChild"
    role="gridcell"
    :aria-selected="rootContext.isDateSelected(date) ? true : undefined"
    :aria-disabled="isDisabled || rootContext.isDateUnavailable?.(date)"
    :data-disabled="isDisabled ? '' : undefined"
  >
    <slot />
  </Primitive>
</template>
