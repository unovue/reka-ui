<script lang="ts">
import type { DateValue } from '@internationalized/date'
import type { PrimitiveProps } from '@/Primitive'
import {
  getLocalTimeZone,
  isSameDay,
  isSameMonth,
  isToday,
} from '@internationalized/date'
import { computed, nextTick } from 'vue'
import { toDate } from '@/date'
import { focusPagination, focusWeekBoundary, getCalendarCellTabindex, getCalendarKey, useKbd } from '@/shared'
import { MAX_FOCUS_RETRIES } from '@/shared/useCalendarKeyboardNavigation'

export interface CalendarCellTriggerProps extends PrimitiveProps {
  /** The date value provided to the cell trigger */
  day: DateValue
  /** The month in which the cell is rendered */
  month: DateValue
}

export interface CalendarCellTriggerSlot {
  default?: (props: {
    /** Current day */
    dayValue: string
    /** Current disable state */
    disabled: boolean
    /** Current selected state */
    selected: boolean
    /** Current today state */
    today: boolean
    /** Current outside view state */
    outsideView: boolean
    /** Current outside visible view state */
    outsideVisibleView: boolean
    /** Current unavailable state */
    unavailable: boolean
  }) => any
}
</script>

<script setup lang="ts">
import { Primitive, usePrimitiveElement } from '@/Primitive'
import { injectCalendarRootContext } from './CalendarRoot.vue'

const props = withDefaults(defineProps<CalendarCellTriggerProps>(), {
  as: 'div',
})

defineSlots<CalendarCellTriggerSlot>()

const kbd = useKbd()
const rootContext = injectCalendarRootContext()
const { primitiveElement, currentElement } = usePrimitiveElement()

const dayValue = computed(() => props.day.day.toLocaleString(rootContext.locale.value))

const labelText = computed(() => {
  return rootContext.formatter.custom(toDate(props.day), {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
})

const isUnavailable = computed(() =>
  rootContext.isDateUnavailable?.(props.day) ?? false,
)
const isDateToday = computed(() => {
  return isToday(props.day, getLocalTimeZone())
})
const isOutsideView = computed(() => {
  return !isSameMonth(props.day, props.month)
})

const isOutsideVisibleView = computed(() =>
  rootContext.isOutsideVisibleView(props.day),
)

const isDisabled = computed(() => rootContext.isDateDisabled(props.day) || (rootContext.disableDaysOutsideCurrentView.value && isOutsideView.value))

const isFocusedDate = computed(() => {
  if (isOutsideView.value || isDisabled.value)
    return false
  if (!rootContext.disabled.value && rootContext.isPlaceholderFocusable.value && isSameDay(props.day, rootContext.placeholder.value))
    return true
  if ((rootContext.isWeekSelection.value || !rootContext.hasSelectedDate.value || rootContext.isSelectedDateDisabled.value) && !rootContext.isPlaceholderFocusable.value)
    return rootContext.firstFocusableDate.value && isSameDay(props.day, rootContext.firstFocusableDate.value)
  return false
})

const isSelectedDate = computed(() => rootContext.isDateSelected(props.day))

function changeDate(date: DateValue) {
  if (rootContext.readonly.value)
    return
  if (rootContext.isDateDisabled(date) || rootContext.isDateUnavailable?.(date))
    return

  rootContext.onDateChange(date)
}

function handleClick() {
  if (isDisabled.value)
    return
  changeDate(props.day)
}

function handleArrowKey(e: KeyboardEvent) {
  if (isDisabled.value)
    return
  // Modifier combos on Enter/Space (e.g. Ctrl+Enter) are not handled by the cell —
  // let them bubble so parent listeners can react (e.g. submit a form).
  const key = getCalendarKey(e)
  if ((key === kbd.ENTER || key === kbd.SPACE_CODE) && (e.ctrlKey || e.metaKey || e.altKey))
    return
  e.preventDefault()
  e.stopPropagation()
  const parentElement = rootContext.parentElement.value!
  const initialGrid = rootContext.grid.value
  const indexIncrementation = 7
  const sign = rootContext.dir.value === 'rtl' ? -1 : 1
  switch (key) {
    case kbd.ARROW_RIGHT:
      shiftFocus(props.day, sign)
      break
    case kbd.ARROW_LEFT:
      shiftFocus(props.day, -sign)
      break
    case kbd.ARROW_UP:
      shiftFocus(props.day, -indexIncrementation)
      break
    case kbd.ARROW_DOWN:
      shiftFocus(props.day, indexIncrementation)
      break
    case kbd.HOME:
      focusWeekBoundary({
        parentElement,
        baseDate: props.day,
        boundary: 'start',
        locale: rootContext.locale.value,
        weekStartsOn: rootContext.weekStartsOn.value,
        minValue: rootContext.minValue.value,
        maxValue: rootContext.maxValue.value,
        onPlaceholderChange: rootContext.onPlaceholderChange,
      })
      break
    case kbd.END:
      focusWeekBoundary({
        parentElement,
        baseDate: props.day,
        boundary: 'end',
        locale: rootContext.locale.value,
        weekStartsOn: rootContext.weekStartsOn.value,
        minValue: rootContext.minValue.value,
        maxValue: rootContext.maxValue.value,
        onPlaceholderChange: rootContext.onPlaceholderChange,
      })
      break
    case kbd.PAGE_UP:
      focusPagination({
        parentElement,
        baseDate: props.day,
        isNext: false,
        isYear: e.shiftKey,
        minValue: rootContext.minValue.value,
        maxValue: rootContext.maxValue.value,
        isOutsideVisibleView: rootContext.isOutsideVisibleView,
        isNextButtonDisabled: rootContext.isNextButtonDisabled,
        isPrevButtonDisabled: rootContext.isPrevButtonDisabled,
        nextPage: rootContext.nextPage,
        prevPage: rootContext.prevPage,
        onPlaceholderChange: rootContext.onPlaceholderChange,
      })
      break
    case kbd.PAGE_DOWN:
      focusPagination({
        parentElement,
        baseDate: props.day,
        isNext: true,
        isYear: e.shiftKey,
        minValue: rootContext.minValue.value,
        maxValue: rootContext.maxValue.value,
        isOutsideVisibleView: rootContext.isOutsideVisibleView,
        isNextButtonDisabled: rootContext.isNextButtonDisabled,
        isPrevButtonDisabled: rootContext.isPrevButtonDisabled,
        nextPage: rootContext.nextPage,
        prevPage: rootContext.prevPage,
        onPlaceholderChange: rootContext.onPlaceholderChange,
      })
      break
    case kbd.ENTER:
    case kbd.SPACE_CODE:
      changeDate(props.day)
  }

  function getInMonthCell(date: DateValue) {
    return parentElement.querySelector<HTMLElement>(`[data-value='${date.toString()}']:not([data-outside-view])`)
  }

  function shiftFocus(day: DateValue, add: number, attempts = 0) {
    if (rootContext.isWeekSelection.value && attempts >= MAX_FOCUS_RETRIES) {
      // Paging can unmount the active cell before the bounded search finishes.
      if (rootContext.grid.value === initialGrid)
        return

      const fallback = rootContext.firstFocusableDate.value
      const cell = fallback && getInMonthCell(fallback)
      if (fallback && cell) {
        rootContext.onPlaceholderChange(fallback)
        cell.focus()
      }
      else {
        parentElement.querySelector<HTMLElement>('[role="application"]')?.focus()
      }
      return
    }

    const candidateDayValue = day.add({ days: add })

    if ((rootContext.minValue.value && candidateDayValue.compare(rootContext.minValue.value) < 0) || (rootContext.maxValue.value && candidateDayValue.compare(rootContext.maxValue.value) > 0))
      return

    const candidateDay = getInMonthCell(candidateDayValue)
    // If the date is not found it means we must change the page
    if (!candidateDay) {
      if (add > 0) {
        if (rootContext.isNextButtonDisabled())
          return
        rootContext.nextPage()
      }
      else {
        if (rootContext.isPrevButtonDisabled())
          return
        rootContext.prevPage()
      }
      nextTick(() => {
        shiftFocus(day, add, attempts + 1)
      })
      return
    }

    if (candidateDay && candidateDay.hasAttribute('data-disabled')) {
      return shiftFocus(candidateDayValue, add, attempts + 1)
    }
    rootContext.onPlaceholderChange(candidateDayValue)
    candidateDay?.focus()
  }
}
</script>

<template>
  <Primitive
    ref="primitiveElement"
    :as="props.as"
    :as-child="props.asChild"
    role="button"
    :aria-label="labelText"
    data-reka-calendar-cell-trigger
    :aria-disabled="isDisabled || isUnavailable ? true : undefined"
    :data-selected="isSelectedDate ? true : undefined"
    :data-value="day.toString()"
    :data-disabled="isDisabled ? '' : undefined"
    :data-unavailable="isUnavailable ? '' : undefined"
    :data-today="isDateToday ? '' : undefined"
    :data-outside-view="isOutsideView ? '' : undefined"
    :data-outside-visible-view="isOutsideVisibleView ? '' : undefined"
    :data-focused="isFocusedDate ? '' : undefined"
    :tabindex="getCalendarCellTabindex(isFocusedDate, isOutsideView || isDisabled, props)"
    @click="handleClick"
    @keydown.up.down.left.right.space.enter.home.end.page-up.page-down="handleArrowKey"
    @keydown.enter.prevent
  >
    <slot
      :day-value="dayValue"
      :disabled="isDisabled"
      :today="isDateToday"
      :selected="isSelectedDate"
      :outside-view="isOutsideView"
      :outside-visible-view="isOutsideVisibleView"
      :unavailable="isUnavailable"
    >
      {{ dayValue }}
    </slot>
  </Primitive>
</template>
