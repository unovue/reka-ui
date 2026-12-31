/*
  * Adapted from https://github.com/melt-ui/melt-ui/blob/develop/src/lib/builders/calendar/create.ts
*/

import type { DateFields, DateValue } from '@internationalized/date'
import type { Ref } from 'vue'
import type { Grid, Matcher, WeekDayFormat, WeekStartsOn } from '@/date'
import type { DateFormatterOptions } from '@/shared/useDateFormatter'
import { isEqualMonth, isSameDay, isSameMonth, toCalendarDate } from '@internationalized/date'
import { computed, ref, watch } from 'vue'
import { createMonths, getDaysInMonth, isAfter, isBefore, toDate } from '@/date'
import { useDateFormatter, useTranslations } from '@/shared'

export type UseCalendarProps = {
  locale: Ref<string>
  placeholder: Ref<DateValue>
  weekStartsOn: Ref<WeekStartsOn>
  fixedWeeks: Ref<boolean>
  numberOfMonths: Ref<number>
  minValue: Ref<DateValue | undefined>
  maxValue: Ref<DateValue | undefined>
  disabled: Ref<boolean>
  weekdayFormat: Ref<WeekDayFormat>
  pagedNavigation: Ref<boolean>
  isDateDisabled?: Matcher
  isDateUnavailable?: Matcher
  calendarLabel: Ref<string | undefined>
  nextPage: Ref<((placeholder: DateValue) => DateValue) | undefined>
  prevPage: Ref<((placeholder: DateValue) => DateValue) | undefined>
}

export type UseCalendarStateProps = {
  isDateDisabled: Matcher
  isDateUnavailable: Matcher
  date: Ref<DateValue | DateValue[] | undefined>
}

export function useCalendarState(props: UseCalendarStateProps) {
  function isDateSelected(dateObj: DateValue) {
    if (Array.isArray(props.date.value))
      return props.date.value.some(d => isSameDay(d, dateObj))

    else if (!props.date.value)
      return false

    else
      return isSameDay(props.date.value, dateObj)
  }

  const isInvalid = computed(
    () => {
      if (Array.isArray(props.date.value)) {
        if (!props.date.value.length)
          return false
        for (const dateObj of props.date.value) {
          if (props.isDateDisabled?.(dateObj))
            return true
          if (props.isDateUnavailable?.(dateObj))
            return true
        }
      }
      else {
        if (!props.date.value)
          return false
        if (props.isDateDisabled?.(props.date.value))
          return true
        if (props.isDateUnavailable?.(props.date.value))
          return true
      }
      return false
    },
  )

  const hasSelectedDate = computed(() => {
    return Array.isArray(props.date.value) ? props.date.value.length > 0 : !!props.date.value
  })

  const isSelectedDateDisabled = computed(() => {
    if (Array.isArray(props.date.value)) {
      if (!props.date.value.length)
        return false
      return props.date.value.some(dateObj => props.isDateDisabled?.(dateObj))
    }
    if (!props.date.value)
      return false
    return !!props.isDateDisabled?.(props.date.value)
  })

  return {
    isDateSelected,
    isInvalid,
    hasSelectedDate,
    isSelectedDateDisabled,
  }
}

/** Counts the days from `start` to `end`. `compare` returns milliseconds for a `ZonedDateTime`. */
function getDaysFrom(start: DateValue, end: DateValue) {
  return toCalendarDate(end).compare(toCalendarDate(start))
}

/** Whether `end` is in the same month of the next year, or later. */
function isYearApart(start: DateValue, end: DateValue) {
  return getDaysFrom(start.set({ day: 1 }).add({ years: 1 }), end) >= 0
}

/** Returns the start of the first month that the next page adds to the view, or January for a step of a year. */
function handleNextDisabled(view: DateValue[], nextPageFunc: (date: DateValue) => DateValue): DateValue {
  const nextPageStart = nextPageFunc(view[0]).set({ day: 1 })
  if (isYearApart(view[0], nextPageStart))
    return nextPageStart.set({ month: 1 })
  if (isEqualMonth(nextPageStart, view[0]))
    return nextPageStart

  const firstMonthAfterView = view.at(-1)!.add({ months: 1 }).set({ day: 1 })
  return getDaysFrom(firstMonthAfterView, nextPageStart) > 0 ? nextPageStart : firstMonthAfterView
}

/** Returns the end of the last month that the previous page adds to the view, or December for a step of a year. */
function handlePrevDisabled(view: DateValue[], prevPageFunc: (date: DateValue) => DateValue): DateValue {
  const prevPageStart = prevPageFunc(view[0])
  if (isYearApart(prevPageStart, view[0]))
    return prevPageStart.set({ day: 35, month: 13 })
  if (isEqualMonth(prevPageStart, view[0]))
    return prevPageStart.set({ day: 35 })

  const prevPageEnd = prevPageStart.add({ months: view.length - 1 }).set({ day: 35 })
  const lastMonthBeforeView = view[0].subtract({ months: 1 }).set({ day: 35 })
  return getDaysFrom(prevPageEnd, lastMonthBeforeView) > 0 ? prevPageEnd : lastMonthBeforeView
}

function handleNextPage(date: DateValue, nextPageFunc: (date: DateValue) => DateValue): DateValue {
  return nextPageFunc(date)
}

function handlePrevPage(date: DateValue, prevPageFunc: (date: DateValue) => DateValue): DateValue {
  return prevPageFunc(date)
}

export function useCalendar(props: UseCalendarProps) {
  const t = useTranslations()
  const formatter = useDateFormatter(props.locale.value)

  const headingFormatOptions = computed(() => {
    const options: DateFormatterOptions = {
      calendar: props.placeholder.value.calendar.identifier,
    }

    if (props.placeholder.value.calendar.identifier === 'gregory' && props.placeholder.value.era === 'BC')
      options.era = 'short'

    return options
  })

  const grid = ref<Grid<DateValue>[]>(createMonths({
    dateObj: props.placeholder.value,
    weekStartsOn: props.weekStartsOn.value,
    locale: props.locale.value,
    fixedWeeks: props.fixedWeeks.value,
    numberOfMonths: props.numberOfMonths.value,
  })) as Ref<Grid<DateValue>[]>

  const visibleView = computed(() => {
    return grid.value.map(month => month.value)
  })

  function isOutsideVisibleView(date: DateValue) {
    return !visibleView.value.some(month => isEqualMonth(date, month))
  }

  const isNextButtonDisabled = (nextPageFunc?: (date: DateValue) => DateValue) => {
    if (!props.maxValue.value || !grid.value.length)
      return false
    if (props.disabled.value)
      return true

    const lastPeriodInView = grid.value.at(-1)!.value

    if (!nextPageFunc && !props.nextPage.value) {
      const firstPeriodOfNextPage = lastPeriodInView.add({ months: 1 }).set({ day: 1 })
      return isAfter(firstPeriodOfNextPage, props.maxValue.value)
    }

    const firstPeriodOfNextPage = handleNextDisabled(visibleView.value, nextPageFunc || props.nextPage.value!)
    return isAfter(firstPeriodOfNextPage, props.maxValue.value)
  }

  const isPrevButtonDisabled = (prevPageFunc?: (date: DateValue) => DateValue) => {
    if (!props.minValue.value || !grid.value.length)
      return false
    if (props.disabled.value)
      return true
    const firstPeriodInView = grid.value[0].value

    if (!prevPageFunc && !props.prevPage.value) {
      const lastPeriodOfPrevPage = firstPeriodInView.subtract({ months: 1 }).set({ day: 35 })
      return isBefore(lastPeriodOfPrevPage, props.minValue.value)
    }

    const lastPeriodOfPrevPage = handlePrevDisabled(visibleView.value, prevPageFunc || props.prevPage.value!)
    return isBefore(lastPeriodOfPrevPage, props.minValue.value)
  }

  function isDateDisabled(dateObj: DateValue) {
    if (props.isDateDisabled?.(dateObj) || props.disabled.value)
      return true
    if (props.maxValue.value && isAfter(dateObj, props.maxValue.value))
      return true
    if (props.minValue.value && isBefore(dateObj, props.minValue.value))
      return true
    return false
  }

  const isDateUnavailable = (date: DateValue) => {
    if (props.isDateUnavailable?.(date))
      return true
    return false
  }

  const weekdays = computed(() => {
    if (!grid.value.length)
      return []
    return grid.value[0].rows[0].map((date) => {
      return formatter.dayOfWeek(toDate(date), props.weekdayFormat.value)
    })
  })

  const nextPage = (nextPageFunc?: (date: DateValue) => DateValue) => {
    const firstDate = grid.value[0].value

    if (!nextPageFunc && !props.nextPage.value) {
      const newDate = firstDate.add({ months: props.pagedNavigation.value ? props.numberOfMonths.value : 1 })

      const newGrid = createMonths({
        dateObj: newDate,
        weekStartsOn: props.weekStartsOn.value,
        locale: props.locale.value,
        fixedWeeks: props.fixedWeeks.value,
        numberOfMonths: props.numberOfMonths.value,
      })

      grid.value = newGrid

      props.placeholder.value = newGrid[0].value.set({ day: 1 })
      return
    }

    const newDate = handleNextPage(firstDate, nextPageFunc || props.nextPage.value!)
    const newGrid = createMonths({
      dateObj: newDate,
      weekStartsOn: props.weekStartsOn.value,
      locale: props.locale.value,
      fixedWeeks: props.fixedWeeks.value,
      numberOfMonths: props.numberOfMonths.value,
    })

    grid.value = newGrid

    const duration: DateFields = {}

    // Do not adjust the placeholder if the nextPageFunc is defined (overwrite)
    if (!nextPageFunc) {
      const diff = getDaysFrom(firstDate, newGrid[0].value)
      if (diff >= getDaysInMonth(firstDate))
        duration.day = 1

      if (isYearApart(firstDate, newGrid[0].value))
        duration.month = 1
    }

    props.placeholder.value = newGrid[0].value.set({ ...duration })
  }

  const prevPage = (prevPageFunc?: (date: DateValue) => DateValue) => {
    const firstDate = grid.value[0].value

    if (!prevPageFunc && !props.prevPage.value) {
      const newDate = firstDate.subtract({ months: props.pagedNavigation.value ? props.numberOfMonths.value : 1 })

      const newGrid = createMonths({
        dateObj: newDate,
        weekStartsOn: props.weekStartsOn.value,
        locale: props.locale.value,
        fixedWeeks: props.fixedWeeks.value,
        numberOfMonths: props.numberOfMonths.value,
      })

      grid.value = newGrid

      props.placeholder.value = newGrid[0].value.set({ day: 1 })
      return
    }

    const newDate = handlePrevPage(firstDate, prevPageFunc || props.prevPage.value!)
    const newGrid = createMonths({
      dateObj: newDate,
      weekStartsOn: props.weekStartsOn.value,
      locale: props.locale.value,
      fixedWeeks: props.fixedWeeks.value,
      numberOfMonths: props.numberOfMonths.value,
    })

    grid.value = newGrid

    const duration: DateFields = {}

    // Do not adjust the placeholder if the prevPageFunc is defined (overwrite)
    if (!prevPageFunc) {
      const diff = getDaysFrom(newGrid[0].value, firstDate)
      if (diff >= getDaysInMonth(firstDate))
        duration.day = 1

      if (isYearApart(newGrid[0].value, firstDate))
        duration.month = 1
    }

    props.placeholder.value = newGrid[0].value.set({ ...duration })
  }

  watch(props.placeholder, (value) => {
    if (visibleView.value.some(month => isEqualMonth(month, value)))
      return
    grid.value = createMonths({
      dateObj: value,
      weekStartsOn: props.weekStartsOn.value,
      locale: props.locale.value,
      fixedWeeks: props.fixedWeeks.value,
      numberOfMonths: props.numberOfMonths.value,
    })
  })

  watch([props.locale, props.weekStartsOn, props.fixedWeeks, props.numberOfMonths], () => {
    grid.value = createMonths({
      dateObj: props.placeholder.value,
      weekStartsOn: props.weekStartsOn.value,
      locale: props.locale.value,
      fixedWeeks: props.fixedWeeks.value,
      numberOfMonths: props.numberOfMonths.value,
    })
  })

  const headingValue = computed(() => {
    if (!grid.value.length)
      return ''

    if (props.locale.value !== formatter.getLocale())
      formatter.setLocale(props.locale.value)

    if (grid.value.length === 1) {
      const month = grid.value[0].value
      return `${formatter.fullMonthAndYear(toDate(month), headingFormatOptions.value)}`
    }

    const startMonth = grid.value[0].value
    const endMonth = grid.value.at(-1)!.value
    const options: DateFormatterOptions = { month: 'long', year: 'numeric', ...headingFormatOptions.value }
    const startParts = formatter.toParts(startMonth, options)
    const endParts = formatter.toParts(endMonth, options)
    const toText = (parts: Intl.DateTimeFormatPart[]) => parts.map(part => part.value).join('')

    // Compared as written: `toParts` uses the time zone of a `ZonedDateTime`, which can be in another year than the local one.
    const toYear = (parts: Intl.DateTimeFormatPart[]) => toText(parts.filter(part => part.type === 'year' || part.type === 'era'))
    if (toYear(startParts) !== toYear(endParts))
      return `${toText(startParts)} - ${toText(endParts)}`

    // Show the shared year once, on the side where the locale writes it:
    // "January - February 2026" in English, "2026. január - február" in Hungarian.
    const isMonth = (part: Intl.DateTimeFormatPart) => part.type === 'month'
    const isYearFirst = endParts.findIndex(part => part.type === 'year') < endParts.findIndex(isMonth)
    return isYearFirst
      ? `${toText(startParts)} - ${toText(endParts.slice(endParts.findIndex(isMonth)))}`
      : `${toText(startParts.slice(0, startParts.findIndex(isMonth) + 1))} - ${toText(endParts)}`
  })

  const fullCalendarLabel = computed(() => `${props.calendarLabel.value ?? t('calendarLabel')}, ${headingValue.value}`)

  const isPlaceholderFocusable = computed(() => {
    return !(isDateDisabled(props.placeholder.value) || isDateUnavailable(props.placeholder.value) || isOutsideVisibleView(props.placeholder.value))
  })

  const firstFocusableDate = computed(() => {
    for (const month of grid.value) {
      const first = month.cells.find(date =>
        isSameMonth(date, month.value) && !isDateDisabled(date) && !isDateUnavailable(date))
      if (first)
        return first
    }
  })

  return {
    isDateDisabled,
    isDateUnavailable,
    isNextButtonDisabled,
    isPrevButtonDisabled,
    grid,
    weekdays,
    visibleView,
    isOutsideVisibleView,
    formatter,
    nextPage,
    prevPage,
    headingValue,
    fullCalendarLabel,
    isPlaceholderFocusable,
    firstFocusableDate,
  }
}
