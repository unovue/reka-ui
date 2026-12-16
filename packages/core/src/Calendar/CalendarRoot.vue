<script lang="ts">
import type { DateValue } from '@internationalized/date'

import type { Ref } from 'vue'
import type { Grid, Matcher, WeekDayFormat, WeekStartsOn } from '@/date'
import type { PrimitiveProps } from '@/Primitive'

import type { DateRange, Formatter } from '@/shared'
import type { Direction } from '@/shared/types'
import { isEqualDay, isSameDay } from '@internationalized/date'
import { focusedDateValue, getWeekStartsOn, isSameDateSelection } from '@/date'
import { createRekaContext, useDirection, useLocale } from '@/shared'
import { getDefaultDate, handleCalendarInitialFocus } from '@/shared/date'
import { getWeekDates, useCalendar, useCalendarState } from './useCalendar'

type CalendarSelectionMode = 'day' | 'week'
type CompleteWeek = { start: DateValue, end: DateValue }
type CalendarWeekValue<M extends boolean> = M extends true ? DateRange[] : DateRange | null
type CalendarModelValue<S extends CalendarSelectionMode, M extends boolean> = S extends 'week' ? CalendarWeekValue<M> : DateValue | DateValue[]

type CalendarRootContext = {
  locale: Ref<string>
  modelValue: Ref<CalendarModelValue<CalendarSelectionMode, boolean> | undefined>
  placeholder: Ref<DateValue>
  pagedNavigation: Ref<boolean>
  preventDeselect: Ref<boolean>
  grid: Ref<Grid<DateValue>[]>
  weekDays: Ref<string[]>
  weekStartsOn: Ref<WeekStartsOn>
  weekdayFormat: Ref<WeekDayFormat>
  fixedWeeks: Ref<boolean>
  multiple: Ref<boolean>
  isWeekSelection: Ref<boolean>
  numberOfMonths: Ref<number>
  disabled: Ref<boolean>
  readonly: Ref<boolean>
  initialFocus: Ref<boolean>
  onDateChange: (date: DateValue) => void
  onPlaceholderChange: (date: DateValue) => void
  fullCalendarLabel: Ref<string>
  parentElement: Ref<HTMLElement | undefined>
  headingValue: Ref<string>
  isInvalid: Ref<boolean>
  isDateDisabled: Matcher
  isDateSelected: Matcher
  isDateUnavailable?: Matcher
  isOutsideVisibleView: (date: DateValue) => boolean
  prevPage: (prevPageFunc?: (date: DateValue) => DateValue) => void
  nextPage: (nextPageFunc?: (date: DateValue) => DateValue) => void
  isNextButtonDisabled: (nextPageFunc?: (date: DateValue) => DateValue) => boolean
  isPrevButtonDisabled: (prevPageFunc?: (date: DateValue) => DateValue) => boolean
  formatter: Formatter
  dir: Ref<Direction>
  disableDaysOutsideCurrentView: Ref<boolean>
  minValue: Ref<DateValue | undefined>
  maxValue: Ref<DateValue | undefined>
  isPlaceholderFocusable: Ref<boolean>
  firstFocusableDate: Ref<DateValue | undefined>
  hasSelectedDate: Ref<boolean>
  isSelectedDateDisabled: Ref<boolean>
}

export interface CalendarRootProps<S extends CalendarSelectionMode = 'day', M extends boolean = S extends 'week' ? false : boolean> extends PrimitiveProps {
  /** The initial selection when uncontrolled. In week mode, provide a range or an array of ranges according to `multiple`. */
  defaultValue?: NoInfer<S extends 'week' ? NonNullable<CalendarWeekValue<M>> : DateValue>
  /** The default placeholder date */
  defaultPlaceholder?: DateValue
  /** The placeholder date, which is used to determine what month to display when no date is selected */
  placeholder?: DateValue
  /** This property causes the previous and next buttons to navigate by the number of months displayed at once, rather than one month */
  pagedNavigation?: boolean
  /** Whether or not to prevent the user from deselecting a date without selecting another date first */
  preventDeselect?: boolean
  /** The day of the week to start the calendar on */
  weekStartsOn?: WeekStartsOn
  /** The format to use for the weekday strings provided via the weekdays slot prop */
  weekdayFormat?: WeekDayFormat
  /** The accessible label for the calendar */
  calendarLabel?: string
  /** Whether or not to always display 6 weeks in the calendar */
  fixedWeeks?: boolean
  /** The maximum date that can be selected */
  maxValue?: DateValue
  /** The minimum date that can be selected */
  minValue?: DateValue
  /** The locale to use for formatting dates */
  locale?: string
  /** The number of months to display at once */
  numberOfMonths?: number
  /** Whether the calendar is disabled */
  disabled?: boolean
  /** Whether the calendar is readonly */
  readonly?: boolean
  /** If true, the calendar will focus the selected day, today, or the first day of the month depending on what is visible when the calendar is mounted */
  initialFocus?: boolean
  /** A function that returns whether or not a date is disabled */
  isDateDisabled?: Matcher
  /** A function that returns whether or not a date is unavailable */
  isDateUnavailable?: Matcher
  /** The reading direction of the calendar when applicable. <br> If omitted, inherits globally from `ConfigProvider` or assumes LTR (left-to-right) reading mode. */
  dir?: Direction
  /** A function that returns the next page of the calendar. It receives the current placeholder as an argument inside the component. */
  nextPage?: (placeholder: DateValue) => DateValue
  /** A function that returns the previous page of the calendar. It receives the current placeholder as an argument inside the component. */
  prevPage?: (placeholder: DateValue) => DateValue
  /** The controlled selection. In week mode, bind a DateRange or null, or a DateRange array with `multiple`. */
  modelValue?: NoInfer<CalendarModelValue<S, M>> | null
  /** Select individual dates with `day` (default), or one whole week with `week`. */
  selectionMode?: S
  /** Whether multiple days or weeks can be selected. */
  multiple?: boolean & M
  /** Whether or not to disable days outside the current view. */
  disableDaysOutsideCurrentView?: boolean
}

export type CalendarRootEmits<S extends CalendarSelectionMode = 'day', M extends boolean = false> = {
  /** Event handler called whenever the selection changes. Clearing the week selection emits null, or an empty array with `multiple`. */
  'update:modelValue': [date: NoInfer<S extends 'week' ? CalendarWeekValue<M> : DateValue | undefined>]
  /** Event handler called whenever the placeholder value changes */
  'update:placeholder': [date: DateValue]
}

export const [injectCalendarRootContext, provideCalendarRootContext]
  = createRekaContext<CalendarRootContext>('CalendarRoot')
</script>

<script setup lang="ts" generic="S extends CalendarSelectionMode = 'day', M extends boolean = S extends 'week' ? false : boolean">
import { useVModel } from '@vueuse/core'
import { computed, onMounted, toRefs, watch } from 'vue'
import { Primitive, usePrimitiveElement } from '@/Primitive'

const props = withDefaults(defineProps<CalendarRootProps<S, M>>(), {
  as: 'div',
  pagedNavigation: false,
  preventDeselect: false,
  weekdayFormat: 'narrow',
  fixedWeeks: false,
  numberOfMonths: 1,
  disabled: false,
  readonly: false,
  initialFocus: false,
  placeholder: undefined,
  isDateDisabled: undefined,
  isDateUnavailable: undefined,
  disableDaysOutsideCurrentView: false,
})
const emits = defineEmits<CalendarRootEmits<S, M>>()
defineSlots<{
  default?: (props: {
    /** The current date of the placeholder */
    date: DateValue
    /** The grid of dates */
    grid: Grid<DateValue>[]
    /** The days of the week */
    weekDays: string[]
    /** The start of the week */
    weekStartsOn: WeekStartsOn
    /** The calendar locale */
    locale: string
    /** Whether or not to always display 6 weeks in the calendar */
    fixedWeeks: boolean
    /** The current selection of the calendar */
    modelValue: NoInfer<CalendarModelValue<S, M>> | undefined
  }) => any
}>()

const {
  disabled,
  readonly,
  initialFocus,
  pagedNavigation,
  weekdayFormat,
  fixedWeeks,
  minValue,
  maxValue,
  numberOfMonths,
  preventDeselect,
  calendarLabel,
  defaultValue,
  nextPage: propsNextPage,
  prevPage: propsPrevPage,
  dir: propDir,
  locale: propLocale,
  disableDaysOutsideCurrentView,
} = toRefs(props)

const { primitiveElement, currentElement: parentElement }
  = usePrimitiveElement()
const locale = useLocale(propLocale)
const dir = useDirection(propDir)
const weekStartsOn = computed(() => props.weekStartsOn ?? getWeekStartsOn(locale.value))
const isWeekSelection = computed(() => props.selectionMode === 'week')
const multiple = computed(() => !!props.multiple)

function isDateRange(value: DateValue | DateRange | null | undefined): value is DateRange {
  return !!value && 'start' in value
}

function isCompleteWeek(value: DateValue | DateRange | null | undefined): value is CompleteWeek {
  return isDateRange(value)
    && !!value.start
    && !!value.end
    && isSameDay(value.start.add({ days: 6 }), value.end)
}

function isSameWeek(a: CompleteWeek, b: CompleteWeek) {
  return isSameDay(a.start, b.start) && isSameDay(a.end, b.end)
}

const modelValue = useVModel(props, 'modelValue', emits, {
  defaultValue: defaultValue.value,
  passive: (props.modelValue === undefined) as false,
}) as Ref<CalendarModelValue<CalendarSelectionMode, boolean> | undefined>
const slotModelValue = modelValue as Ref<CalendarModelValue<S, M> | undefined>

const selectedWeeks = computed(() => {
  const value = modelValue.value
  const weeks = (Array.isArray(value) ? value : [value]).filter(isCompleteWeek)
  return multiple.value ? weeks : weeks.slice(-1)
})

const selection = computed(() => {
  if (isWeekSelection.value)
    return selectedWeeks.value.flatMap(week => getWeekDates(week.start))

  const value = modelValue.value
  if (Array.isArray(value))
    return value.filter((date): date is DateValue => !isDateRange(date))
  return isDateRange(value) ? undefined : value ?? undefined
})

const defaultDate = getDefaultDate({
  defaultPlaceholder: props.placeholder,
  defaultValue: isWeekSelection.value ? selectedWeeks.value.at(-1)?.start : selection.value,
  locale: props.locale,
})

const placeholder = useVModel(props as Pick<CalendarRootProps, 'placeholder'>, 'placeholder', emits, {
  defaultValue: props.defaultPlaceholder ?? defaultDate.copy(),
  passive: (props.placeholder === undefined) as false,
}) as Ref<DateValue>

function onPlaceholderChange(value: DateValue) {
  placeholder.value = value.copy()
}

const {
  fullCalendarLabel,
  headingValue,
  isDayDisabled,
  isDateDisabled,
  isDateUnavailable,
  getWeekRange,
  isNextButtonDisabled,
  isPrevButtonDisabled,
  weekdays,
  isOutsideVisibleView,
  nextPage,
  prevPage,
  formatter,
  grid,
  isPlaceholderFocusable,
  firstFocusableDate,
} = useCalendar({
  locale,
  placeholder,
  weekStartsOn,
  fixedWeeks,
  numberOfMonths,
  minValue,
  maxValue,
  disabled,
  weekdayFormat,
  pagedNavigation,
  isWeekSelection,
  disableDaysOutsideCurrentView,
  get isDateDisabled() { return props.isDateDisabled },
  get isDateUnavailable() { return props.isDateUnavailable },
  calendarLabel,
  nextPage: propsNextPage,
  prevPage: propsPrevPage,
})

const {
  isInvalid,
  isDateSelected,
  hasSelectedDate,
  isSelectedDateDisabled,
} = useCalendarState({
  date: selection,
  isDateDisabled: isDayDisabled,
  isDateUnavailable,
})

// Controlled ranges can be updated in place, so snapshot their boundaries for comparison.
const selectedWeekBounds = computed(() => selectedWeeks.value.map(({ start, end }) => ({ start, end })))

// An equivalent selection must not undo month paging.
watch([selection, selectedWeekBounds], ([value, weeks], [previous, previousWeeks]) => {
  if (isSameDateSelection(previous, value, isEqualDay))
    return

  let nextFocused: DateValue | null | undefined
  if (isWeekSelection.value) {
    const addedWeek = weeks.findLast(week => !previousWeeks.some(previousWeek => isSameWeek(week, previousWeek)))
    if (!addedWeek || getWeekDates(addedWeek.start).some(day => isSameDay(day, placeholder.value)))
      return
    nextFocused = addedWeek.start
  }
  else {
    nextFocused = focusedDateValue(value)
  }

  if (nextFocused && !isEqualDay(placeholder.value, nextFocused))
    onPlaceholderChange(nextFocused)
})

function onDateChange(value: DateValue) {
  if (isWeekSelection.value) {
    const week = getWeekRange(value)
    const weeks = selectedWeeks.value
    const index = weeks.findIndex(selected => isSameWeek(selected, week))
    if (index !== -1 && preventDeselect.value)
      return

    if (!isEqualDay(placeholder.value, value))
      onPlaceholderChange(value)

    if (multiple.value)
      modelValue.value = index === -1 ? [...weeks, week] : weeks.filter((_, i) => i !== index)
    else
      modelValue.value = index === -1 ? week : null
    return
  }

  const selected = selection.value
  if (!multiple.value) {
    if (selected && !preventDeselect.value && isEqualDay(selected as DateValue, value)) {
      placeholder.value = value.copy()
      modelValue.value = undefined
    }
    else {
      modelValue.value = value.copy()
    }
  }
  else if (!selected) {
    modelValue.value = [value.copy()]
  }
  else if (Array.isArray(selected)) {
    const index = selected.findIndex(date => isSameDay(date, value))
    if (index === -1) {
      modelValue.value = [...selected, value]
    }
    else if (!preventDeselect.value) {
      const next = selected.filter(date => !isSameDay(date, value))
      if (!next.length) {
        placeholder.value = value.copy()
        modelValue.value = undefined
        return
      }
      modelValue.value = next.map(date => date.copy())
    }
  }
}

onMounted(() => {
  if (initialFocus.value)
    handleCalendarInitialFocus(parentElement.value)
})

provideCalendarRootContext({
  isDateUnavailable,
  dir,
  isDateDisabled,
  locale,
  formatter,
  modelValue,
  placeholder,
  disabled,
  initialFocus,
  pagedNavigation,
  grid,
  weekDays: weekdays,
  weekStartsOn,
  weekdayFormat,
  fixedWeeks,
  multiple,
  isWeekSelection,
  numberOfMonths,
  readonly,
  preventDeselect,
  fullCalendarLabel,
  headingValue,
  isInvalid,
  isDateSelected,
  isNextButtonDisabled,
  isPrevButtonDisabled,
  isOutsideVisibleView,
  nextPage,
  prevPage,
  parentElement,
  onPlaceholderChange,
  onDateChange,
  disableDaysOutsideCurrentView,
  minValue,
  maxValue,
  isPlaceholderFocusable,
  firstFocusableDate,
  hasSelectedDate,
  isSelectedDateDisabled,
})
</script>

<template>
  <Primitive
    ref="primitiveElement"
    :as="as"
    :as-child="asChild"
    :aria-label="fullCalendarLabel"
    :data-readonly="readonly ? '' : undefined"
    :data-disabled="disabled ? '' : undefined"
    :data-invalid="isInvalid ? '' : undefined"
    :dir="dir"
  >
    <slot
      :date="placeholder"
      :grid="grid"
      :week-days="weekdays"
      :week-starts-on="weekStartsOn"
      :locale="locale"
      :fixed-weeks="fixedWeeks"
      :model-value="slotModelValue"
    />
    <div
      style="border: 0px; clip: rect(0px, 0px, 0px, 0px); clip-path: inset(50%); height: 1px; margin: -1px; overflow: hidden; padding: 0px; position: absolute; white-space: nowrap; width: 1px;"
    >
      <div
        role="heading"
        aria-level="2"
      >
        {{ fullCalendarLabel }}
      </div>
    </div>
  </Primitive>
</template>
