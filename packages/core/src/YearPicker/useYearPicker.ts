import type { DateValue } from '@internationalized/date'
import type { Ref } from 'vue'
import type { Grid, Matcher } from '@/date'
import type { DateFormatterOptions } from '@/shared/useDateFormatter'
import { endOfYear, startOfYear } from '@internationalized/date'
import { computed, ref, watch } from 'vue'
import { createYearGrid, isAfter, isBefore, isSameYear, toDate } from '@/date'
import { useDateFormatter, useTranslations } from '@/shared'

export type UseYearPickerProps = {
  locale: Ref<string>
  placeholder: Ref<DateValue>
  minValue: Ref<DateValue | undefined>
  maxValue: Ref<DateValue | undefined>
  disabled: Ref<boolean>
  yearsPerPage: Ref<number>
  isYearDisabled?: Matcher | Ref<Matcher | undefined>
  isYearUnavailable?: Matcher | Ref<Matcher | undefined>
  calendarLabel: Ref<string | undefined>
  nextPage: Ref<((placeholder: DateValue) => DateValue) | undefined>
  prevPage: Ref<((placeholder: DateValue) => DateValue) | undefined>
}

export type UseYearPickerStateProps = {
  isYearDisabled: Matcher
  isYearUnavailable: Matcher
  date: Ref<DateValue | DateValue[] | undefined>
}

export function useYearPickerState(props: UseYearPickerStateProps) {
  function isYearSelected(dateObj: DateValue) {
    if (Array.isArray(props.date.value))
      return props.date.value.some(d => isSameYear(d, dateObj))
    else if (!props.date.value)
      return false
    else
      return isSameYear(props.date.value, dateObj)
  }

  const isInvalid = computed(() => {
    if (Array.isArray(props.date.value)) {
      if (!props.date.value.length)
        return false
      for (const dateObj of props.date.value) {
        if (props.isYearDisabled?.(dateObj))
          return true
        if (props.isYearUnavailable?.(dateObj))
          return true
      }
    }
    else {
      if (!props.date.value)
        return false
      if (props.isYearDisabled?.(props.date.value))
        return true
      if (props.isYearUnavailable?.(props.date.value))
        return true
    }
    return false
  })

  return { isYearSelected, isInvalid }
}

export function useYearPicker(props: UseYearPickerProps) {
  const t = useTranslations()
  const formatter = useDateFormatter(props.locale.value)

  const resolveMatcher = (matcher?: Matcher | Ref<Matcher | undefined>) =>
    typeof matcher === 'function' ? matcher : matcher?.value

  const headingFormatOptions = computed(() => {
    const options: DateFormatterOptions = {
      calendar: props.placeholder.value.calendar.identifier,
    }

    if (props.placeholder.value.calendar.identifier === 'gregory' && props.placeholder.value.era === 'BC')
      options.era = 'short'

    return options
  })

  const grid = ref<Grid<DateValue>>(createYearGrid({
    dateObj: props.placeholder.value,
    yearsPerPage: props.yearsPerPage.value,
  })) as Ref<Grid<DateValue>>

  function isYearDisabled(dateObj: DateValue) {
    if (resolveMatcher(props.isYearDisabled)?.(dateObj) || props.disabled.value)
      return true
    if (props.maxValue.value && isAfter(startOfYear(dateObj), props.maxValue.value))
      return true
    if (props.minValue.value && isBefore(endOfYear(dateObj), props.minValue.value))
      return true
    return false
  }

  const isYearUnavailable = (date: DateValue) => {
    if (resolveMatcher(props.isYearUnavailable)?.(date))
      return true
    return false
  }

  const isNextButtonDisabled = (nextPageFunc?: (date: DateValue) => DateValue) => {
    if (!props.maxValue.value)
      return false
    if (props.disabled.value)
      return true

    const lastYearInView = grid.value.cells.at(-1)!
    // The first year that is not in view yet
    let firstNewYear = lastYearInView.add({ years: 1 })
    const getNextPage = nextPageFunc || props.nextPage.value
    if (getNextPage) {
      const firstYearOfNextPage = getNextPage(grid.value.value)
      if (isAfter(firstYearOfNextPage, firstNewYear))
        firstNewYear = firstYearOfNextPage
    }

    return isAfter(startOfYear(firstNewYear), props.maxValue.value)
  }

  const isPrevButtonDisabled = (prevPageFunc?: (date: DateValue) => DateValue) => {
    if (!props.minValue.value)
      return false
    if (props.disabled.value)
      return true

    const firstYearInView = grid.value.value
    // The last year that is not in view yet
    let lastNewYear = firstYearInView.subtract({ years: 1 })
    const getPrevPage = prevPageFunc || props.prevPage.value
    if (getPrevPage) {
      const lastYearOfPrevPage = getPrevPage(firstYearInView).add({ years: props.yearsPerPage.value - 1 })
      if (isBefore(lastYearOfPrevPage, lastNewYear))
        lastNewYear = lastYearOfPrevPage
    }

    return isBefore(endOfYear(lastNewYear), props.minValue.value)
  }

  const nextPage = (nextPageFunc?: (date: DateValue) => DateValue) => {
    const firstYearInGrid = grid.value.value

    if (nextPageFunc || props.nextPage.value) {
      const newDate = (nextPageFunc || props.nextPage.value)!(firstYearInGrid)
      grid.value = createYearGrid({ dateObj: newDate, yearsPerPage: props.yearsPerPage.value, decadeAligned: false })
      props.placeholder.value = newDate.set({ month: props.placeholder.value.month, day: props.placeholder.value.day })
      return
    }

    const newDate = firstYearInGrid.add({ years: props.yearsPerPage.value })
    grid.value = createYearGrid({ dateObj: newDate, yearsPerPage: props.yearsPerPage.value, decadeAligned: false })
    props.placeholder.value = newDate.set({ month: props.placeholder.value.month, day: props.placeholder.value.day })
  }

  const prevPage = (prevPageFunc?: (date: DateValue) => DateValue) => {
    const firstYearInGrid = grid.value.value

    if (prevPageFunc || props.prevPage.value) {
      const newDate = (prevPageFunc || props.prevPage.value)!(firstYearInGrid)
      grid.value = createYearGrid({ dateObj: newDate, yearsPerPage: props.yearsPerPage.value, decadeAligned: false })
      props.placeholder.value = newDate.set({ month: props.placeholder.value.month, day: props.placeholder.value.day })
      return
    }

    const newDate = firstYearInGrid.subtract({ years: props.yearsPerPage.value })
    grid.value = createYearGrid({ dateObj: newDate, yearsPerPage: props.yearsPerPage.value, decadeAligned: false })
    props.placeholder.value = newDate.set({ month: props.placeholder.value.month, day: props.placeholder.value.day })
  }

  watch(props.placeholder, (value) => {
    const firstYearInGrid = grid.value.value
    const lastYearInGrid = grid.value.cells.at(-1)!
    if (value.year >= firstYearInGrid.year && value.year <= lastYearInGrid.year)
      return
    grid.value = createYearGrid({ dateObj: value, yearsPerPage: props.yearsPerPage.value })
  })

  watch([props.locale, props.yearsPerPage], () => {
    formatter.setLocale(props.locale.value)
    grid.value = createYearGrid({ dateObj: props.placeholder.value, yearsPerPage: props.yearsPerPage.value })
  })

  const headingValue = computed(() => {
    if (props.locale.value !== formatter.getLocale())
      formatter.setLocale(props.locale.value)

    const firstYear = grid.value.cells[0]
    const lastYear = grid.value.cells.at(-1)!

    return `${formatter.fullYear(toDate(firstYear), headingFormatOptions.value)} - ${formatter.fullYear(toDate(lastYear), headingFormatOptions.value)}`
  })

  const fullCalendarLabel = computed(() => `${props.calendarLabel.value ?? t('yearPickerLabel')}, ${headingValue.value}`)

  return {
    isYearDisabled,
    isYearUnavailable,
    isNextButtonDisabled,
    isPrevButtonDisabled,
    grid,
    formatter,
    nextPage,
    prevPage,
    headingValue,
    fullCalendarLabel,
  }
}
