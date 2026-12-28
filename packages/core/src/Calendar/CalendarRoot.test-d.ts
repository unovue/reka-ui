import type { DateRange, DateValue } from '@/shared'
import { expectTypeOf } from 'vitest'
import { h } from 'vue'
import { CalendarRoot } from '.'

export function _calendarRootTypeTests(day: DateValue, week: DateRange) {
  const onUpdateDay = (value: DateValue | undefined) => {
    expectTypeOf(value).toEqualTypeOf<DateValue | undefined>()
  }

  h(CalendarRoot, { 'modelValue': day, 'onUpdate:modelValue': onUpdateDay })
  CalendarRoot({
    'selectionMode': 'week',
    'modelValue': week,
    'onUpdate:modelValue': (value) => {
      expectTypeOf(value).toEqualTypeOf<DateRange | null>()
    },
  })

  CalendarRoot({
    'selectionMode': 'week',
    'multiple': true,
    'defaultValue': [week],
    'modelValue': [week],
    'onUpdate:modelValue': (value) => {
      expectTypeOf(value).toEqualTypeOf<DateRange[]>()
    },
  })

  // @ts-expect-error multiple week selection requires a range array
  CalendarRoot({ selectionMode: 'week', multiple: true, modelValue: week })

  // @ts-expect-error a range array requires multiple week selection
  CalendarRoot({ selectionMode: 'week', modelValue: [week] })

  // @ts-expect-error supplying a range does not opt into week selection
  CalendarRoot({ modelValue: week })
}
