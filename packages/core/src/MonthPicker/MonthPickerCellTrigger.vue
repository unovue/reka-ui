<script lang="ts">
import type { DateValue } from '@internationalized/date'
import type { PrimitiveProps } from '@/Primitive'
import { endOfMonth, getLocalTimeZone, toCalendar, today } from '@internationalized/date'
import { computed, nextTick } from 'vue'
import { isSameYearMonth, toDate } from '@/date'
import { getCalendarCellTabindex, getCalendarKey, getRowBoundaryCell, useKbd } from '@/shared'
import { getMonthCellLabel } from '@/shared/date'

export interface MonthPickerCellTriggerProps extends PrimitiveProps {
  /** The date value provided to the cell trigger */
  month: DateValue
}

export interface MonthPickerCellTriggerSlot {
  default?: (props: {
    /** Current month value (short name) */
    monthValue: string
    /** Current disable state */
    disabled: boolean
    /** Current selected state */
    selected: boolean
    /** Current month/year is today state */
    today: boolean
    /** Current unavailable state */
    unavailable: boolean
  }) => any
}
</script>

<script setup lang="ts">
import { Primitive, usePrimitiveElement } from '@/Primitive'
import { injectMonthPickerRootContext } from './MonthPickerRoot.vue'

const props = withDefaults(defineProps<MonthPickerCellTriggerProps>(), { as: 'div' })

defineSlots<MonthPickerCellTriggerSlot>()

const kbd = useKbd()
const rootContext = injectMonthPickerRootContext()

const { primitiveElement } = usePrimitiveElement()

const shortMonthValue = computed(() => {
  rootContext.locale.value
  return rootContext.formatter.custom(toDate(props.month), { month: 'short' })
})

const labelText = computed(() => {
  rootContext.locale.value
  return getMonthCellLabel(
    rootContext.formatter.toParts(props.month, { month: 'long', year: 'numeric' }),
    shortMonthValue.value,
  )
})

const isUnavailable = computed(() => rootContext.isMonthUnavailable?.(props.month) ?? false)

const isCurrentMonth = computed(() => {
  const todayDate = toCalendar(today(getLocalTimeZone()), props.month.calendar)
  return isSameYearMonth(props.month, todayDate)
})

const isDisabled = computed(() => rootContext.isMonthDisabled(props.month))

const isFocusedMonth = computed(() => {
  const focusableMonth = rootContext.focusableMonth.value
  return !!focusableMonth && isSameYearMonth(props.month, focusableMonth)
})

const isSelectedMonth = computed(() => rootContext.isMonthSelected(props.month))

function changeMonth(date: DateValue) {
  if (rootContext.readonly.value)
    return
  if (rootContext.isMonthDisabled(date) || rootContext.isMonthUnavailable?.(date))
    return

  rootContext.onMonthChange(date)
}

function handleClick() {
  if (isDisabled.value)
    return
  changeMonth(props.month)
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
  const sign = rootContext.dir.value === 'rtl' ? -1 : 1

  switch (key) {
    case kbd.ARROW_RIGHT:
      shiftFocus(props.month, sign)
      break
    case kbd.ARROW_LEFT:
      shiftFocus(props.month, -sign)
      break
    case kbd.ARROW_UP:
      shiftFocus(props.month, -4)
      break
    case kbd.ARROW_DOWN:
      shiftFocus(props.month, 4)
      break
    case kbd.HOME:
      focusRowBoundary('start')
      break
    case kbd.END:
      focusRowBoundary('end')
      break
    case kbd.PAGE_UP:
      shiftFocusYear(-1)
      break
    case kbd.PAGE_DOWN:
      shiftFocusYear(1)
      break
    case kbd.ENTER:
    case kbd.SPACE_CODE:
      changeMonth(props.month)
  }

  // Home and End go to the first and last enabled month of the row.
  function focusRowBoundary(boundary: 'start' | 'end') {
    const target = getRowBoundaryCell(e.currentTarget as HTMLElement, boundary, '[data-reka-month-picker-cell-trigger]')
    if (!target || target.offset === 0)
      return
    rootContext.onPlaceholderChange(props.month.add({ months: target.offset }))
    target.element.focus()
  }

  function shiftFocus(currentMonth: DateValue, add: number, depth = 0) {
    if (depth > 48)
      return
    const candidateMonthValue = currentMonth.add({ months: add })

    if ((rootContext.minValue.value && endOfMonth(candidateMonthValue).compare(rootContext.minValue.value) < 0)
      || (rootContext.maxValue.value && candidateMonthValue.set({ day: 1 }).compare(rootContext.maxValue.value) > 0)) {
      return
    }

    const candidateMonth = parentElement.querySelector<HTMLElement>(`[data-value='${candidateMonthValue.toString()}']`)

    if (!candidateMonth) {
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
        // Custom paging can skip the month, paging again would not bring it back.
        if (parentElement.querySelector(`[data-value='${candidateMonthValue.toString()}']`))
          shiftFocus(currentMonth, add, depth + 1)
      })
      return
    }

    if (candidateMonth && candidateMonth.hasAttribute('data-disabled'))
      return shiftFocus(candidateMonthValue, add, depth + 1)

    rootContext.onPlaceholderChange(candidateMonthValue)
    candidateMonth?.focus()
  }

  function shiftFocusYear(years: number) {
    const candidateMonthValue = props.month.add({ years })

    if ((rootContext.minValue.value && endOfMonth(candidateMonthValue).compare(rootContext.minValue.value) < 0)
      || (rootContext.maxValue.value && candidateMonthValue.set({ day: 1 }).compare(rootContext.maxValue.value) > 0)) {
      return
    }

    if (years > 0) {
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
      const candidateMonth = parentElement.querySelector<HTMLElement>(`[data-value='${candidateMonthValue.toString()}']`)
      if (!candidateMonth)
        return

      if (!candidateMonth.hasAttribute('data-disabled')) {
        rootContext.onPlaceholderChange(candidateMonthValue)
        candidateMonth.focus()
        return
      }

      shiftFocus(candidateMonthValue, years > 0 ? 1 : -1, 1)
    })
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
    data-reka-month-picker-cell-trigger
    :aria-disabled="isDisabled || isUnavailable ? true : undefined"
    :data-selected="isSelectedMonth ? true : undefined"
    :data-value="month.toString()"
    :data-disabled="isDisabled ? '' : undefined"
    :data-unavailable="isUnavailable ? '' : undefined"
    :data-today="isCurrentMonth ? '' : undefined"
    :data-focused="isFocusedMonth ? '' : undefined"
    :tabindex="getCalendarCellTabindex(isFocusedMonth, isDisabled, props)"
    @click="handleClick"
    @keydown.up.down.left.right.space.enter.home.end.page-up.page-down="handleArrowKey"
  >
    <slot
      :month-value="shortMonthValue"
      :disabled="isDisabled"
      :today="isCurrentMonth"
      :selected="isSelectedMonth"
      :unavailable="isUnavailable"
    >
      {{ shortMonthValue }}
    </slot>
  </Primitive>
</template>
