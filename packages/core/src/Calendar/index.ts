import CalendarRootImpl from './CalendarRoot.vue'

export {
  default as CalendarCell,
  type CalendarCellProps,
} from './CalendarCell.vue'
export {
  default as CalendarCellTrigger,
  type CalendarCellTriggerProps,
} from './CalendarCellTrigger.vue'
export {
  default as CalendarGrid,
  type CalendarGridProps,
} from './CalendarGrid.vue'
export {
  default as CalendarGridBody,
  type CalendarGridBodyProps,
} from './CalendarGridBody.vue'
export {
  default as CalendarGridHead,
  type CalendarGridHeadProps,
} from './CalendarGridHead.vue'
export {
  default as CalendarGridRow,
  type CalendarGridRowProps,
} from './CalendarGridRow.vue'
export {
  default as CalendarHeadCell,
  type CalendarHeadCellProps,
} from './CalendarHeadCell.vue'
export {
  default as CalendarHeader,
  type CalendarHeaderProps,
} from './CalendarHeader.vue'

export {
  default as CalendarHeading,
  type CalendarHeadingProps,
} from './CalendarHeading.vue'
export {
  default as CalendarNext,
  type CalendarNextProps,
} from './CalendarNext.vue'
export {
  default as CalendarPrev,
  type CalendarPrevProps,
} from './CalendarPrev.vue'
export {
  type CalendarRootEmits,
  type CalendarRootProps,
  injectCalendarRootContext,
} from './CalendarRoot.vue'

// Keep the default day-mode handler type for render functions such as h(CalendarRoot).
export const CalendarRoot = CalendarRootImpl as typeof CalendarRootImpl & typeof CalendarRootImpl<'day'>
