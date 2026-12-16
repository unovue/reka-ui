<script setup lang="ts">
import type { DateValue } from '@internationalized/date'
import type { DateRange } from '@/shared'
import { CalendarDate, isSameDay } from '@internationalized/date'
import { computed, ref, shallowRef, watch } from 'vue'
import Calendar from './_DummyCalendar.vue'

const january31 = new CalendarDate(2025, 1, 31)
const january29 = new CalendarDate(2025, 1, 29)
const february1 = new CalendarDate(2025, 2, 1)

const numberOfMonths = ref(2)
const locale = ref('en-GB')
const weekStartsOn = ref<'locale' | 0 | 1>('locale')
const disableDaysOutsideCurrentView = ref(true)
const multipleWeeks = ref(true)
const preventDeselect = ref(false)
const dateRestriction = ref<'none' | 'min' | 'max' | 'disabled' | 'unavailable'>('none')
const selection = shallowRef<DateRange | DateRange[] | null>([])
const calendarKey = ref(0)

function formatWeek(week: DateRange) {
  return { start: week.start?.toString(), end: week.end?.toString() }
}

const displayedModel = computed(() => {
  const value = selection.value
  return Array.isArray(value) ? value.map(formatWeek) : value && formatWeek(value)
})

function isJanuary29(date: DateValue) {
  return isSameDay(date, january29)
}

function resetCalendar() {
  selection.value = multipleWeeks.value ? [] : null
  calendarKey.value++
}

watch([numberOfMonths, locale, weekStartsOn, multipleWeeks], resetCalendar)
</script>

<template>
  <div class="w-fit rounded-xl bg-white p-4 text-sm text-gray-900">
    <div class="flex flex-wrap items-end gap-4">
      <label
        for="displayed-months"
        class="grid gap-1"
      >
        Displayed months
        <select
          id="displayed-months"
          v-model="numberOfMonths"
          class="rounded border border-gray-300 px-2 py-1 text-black"
        >
          <option :value="1">1</option>
          <option :value="2">2</option>
        </select>
      </label>
      <label
        for="week-locale"
        class="grid gap-1"
      >
        Locale
        <select
          id="week-locale"
          v-model="locale"
          class="rounded border border-gray-300 px-2 py-1 text-black"
        >
          <option value="en-GB">English (UK)</option>
          <option value="en-US">English (US)</option>
        </select>
      </label>
      <label
        for="week-start"
        class="grid gap-1"
      >
        First day of week
        <select
          id="week-start"
          v-model="weekStartsOn"
          class="rounded border border-gray-300 px-2 py-1 text-black"
        >
          <option value="locale">From locale</option>
          <option :value="1">Monday</option>
          <option :value="0">Sunday</option>
        </select>
      </label>
      <label
        for="date-restriction"
        class="grid gap-1"
      >
        Date restriction
        <select
          id="date-restriction"
          v-model="dateRestriction"
          class="rounded border border-gray-300 px-2 py-1 text-black"
        >
          <option value="none">None</option>
          <option value="min">Minimum: January 29</option>
          <option value="max">Maximum: February 1</option>
          <option value="disabled">Disable January 29</option>
          <option value="unavailable">Make January 29 unavailable</option>
        </select>
      </label>
    </div>

    <div class="mt-4 flex flex-wrap items-center gap-4">
      <label
        for="multiple-weeks"
        class="flex items-center gap-2"
      >
        <input
          id="multiple-weeks"
          v-model="multipleWeeks"
          type="checkbox"
        >
        Allow multiple weeks
      </label>
      <label
        for="disable-outside-dates"
        class="flex items-center gap-2"
      >
        <input
          id="disable-outside-dates"
          v-model="disableDaysOutsideCurrentView"
          type="checkbox"
        >
        Disable dates outside displayed months
      </label>
      <label
        for="prevent-deselection"
        class="flex items-center gap-2"
      >
        <input
          id="prevent-deselection"
          v-model="preventDeselect"
          type="checkbox"
        >
        Prevent deselection
      </label>
      <button
        type="button"
        class="rounded border border-gray-300 px-2 py-1"
        @click="resetCalendar"
      >
        Reset calendar
      </button>
    </div>

    <Calendar
      :key="calendarKey"
      v-model="selection"
      :multiple="multipleWeeks"
      class="[&_[data-reka-calendar-cell-trigger][data-disabled]]:opacity-40"
      selection-mode="week"
      :default-placeholder="january31"
      :locale="locale"
      :week-starts-on="weekStartsOn === 'locale' ? undefined : weekStartsOn"
      :number-of-months="numberOfMonths"
      :disable-days-outside-current-view="disableDaysOutsideCurrentView"
      :prevent-deselect="preventDeselect"
      :min-value="dateRestriction === 'min' ? january29 : undefined"
      :max-value="dateRestriction === 'max' ? february1 : undefined"
      :is-date-disabled="dateRestriction === 'disabled' ? isJanuary29 : undefined"
      :is-date-unavailable="dateRestriction === 'unavailable' ? isJanuary29 : undefined"
    />

    <p
      id="selected-week-label"
      class="font-medium"
    >
      Selected weeks (v-model)
    </p>
    <output
      aria-labelledby="selected-week-label"
      class="mt-1 block whitespace-pre font-mono"
    >
      {{ JSON.stringify(displayedModel, null, 2) }}
    </output>
  </div>
</template>
