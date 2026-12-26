import type { Ref } from 'vue'
import type { DateTimeField } from '@/date/temporal'
import type { DateValue } from '@/date/types'
import type { Formatter } from '@/shared'
import type { DateSegmentPart, Granularity, HourCycle, SegmentContentObj, SegmentPart, SegmentValueObj, TimeSegmentPart } from '@/shared/date'
import { getFieldValue, isZonedDateTime, setFields } from '@/date/temporal'
import { DATE_SEGMENT_PARTS, EDITABLE_SEGMENT_PARTS, getOptsByGranularity, getPlaceholder, isDateSegmentPart, isSegmentPart, normalizeHourCycle, TIME_SEGMENT_PARTS } from '@/shared/date'

const calendarDateTimeGranularities = ['hour', 'minute', 'second']

type SyncDateSegmentValuesProps = {
  value: DateValue
  formatter: Formatter
}

type SyncTimeSegmentValuesProps = {
  value: DateValue
  formatter: Formatter
}

export function syncTimeSegmentValues(props: SyncTimeSegmentValuesProps) {
  return Object.fromEntries(TIME_SEGMENT_PARTS.map((part) => {
    if (part === 'dayPeriod')
      return [part, props.formatter.dayPeriod(props.value)]
    return [part, getFieldValue(props.value, part)]
  })) as SegmentValueObj
}

export function syncSegmentValues(props: SyncDateSegmentValuesProps) {
  const { formatter } = props

  const dateValues = DATE_SEGMENT_PARTS.map((part) => {
    return [part, getFieldValue(props.value, part)]
  })
  if ('hour' in props.value) {
    const timeValues = syncTimeSegmentValues({ value: props.value, formatter })

    return { ...Object.fromEntries(dateValues), ...timeValues } as SegmentValueObj
  }

  return Object.fromEntries(dateValues) as SegmentValueObj
}

/**
 * Whether the month and year in the segments have the day in the segments (31 November
 * doesn't exist). Empty segments are read from `dateRef`; `true` without a day segment.
 */
export function isSegmentDayValid(dateRef: DateValue, segmentValues: SegmentValueObj) {
  return !('day' in segmentValues) || segmentValues.day === null || setFields(dateRef, segmentValues).day === segmentValues.day
}

/**
 * The date to commit for filled segments whose day the month doesn't have (31 November):
 * the same date on the month's last day. `undefined` when there is nothing to snap,
 * that is while a segment is empty or when the segments already form a date.
 */
export function getSnappedSegmentDate(dateRef: DateValue, segmentValues: SegmentValueObj) {
  if (Object.values(segmentValues).includes(null) || isSegmentDayValid(dateRef, segmentValues))
    return undefined
  return setFields(dateRef, segmentValues)
}

export function initializeTimeSegmentValues(granularity: 'hour' | 'minute' | 'second'): SegmentValueObj {
  return Object.fromEntries(
    TIME_SEGMENT_PARTS.map((part) => {
      if (part === 'dayPeriod')
        return [part, 'AM']
      return [part, null]
    }).filter(([key]) => {
      if (key === 'literal' || key === null)
        return false
      if (granularity === 'minute' && key === 'second')
        return false
      if (granularity === 'hour' && (key === 'second' || key === 'minute'))
        return false
      else return true
    }),
  )
}

export function initializeSegmentValues(granularity: Granularity): SegmentValueObj {
  const initialParts = EDITABLE_SEGMENT_PARTS.map((part) => {
    if (part === 'dayPeriod')
      return [part, 'AM']

    return [part, null]
  }).filter(([key]) => {
    if (key === 'literal' || key === null)
      return false
    if (granularity === 'minute' && key === 'second')
      return false
    if (granularity === 'hour' && (key === 'second' || key === 'minute'))
      return false
    if (granularity === 'day')
      return !calendarDateTimeGranularities.includes(key) && key !== 'dayPeriod'
    else return true
  })

  return Object.fromEntries(initialParts)
}

type SharedContentProps = {
  granularity: Granularity
  dateRef: DateValue
  formatter: Formatter
  hideTimeZone: boolean
  hourCycle: HourCycle
  isTimeValue?: boolean
}

type CreateContentObjProps = SharedContentProps & {
  segmentValues: SegmentValueObj
  locale: Ref<string>
}

type CreateContentArrProps = SharedContentProps & {
  contentObj: SegmentContentObj
}

const padsOnlyMonth = new Map<string, boolean>()

/**
 * Some locales pad the month of a numeric date but not the day (`1.05.2016` in Polish), so the width
 * of the field would change with the day. The day is padded there too. Where neither or both are
 * padded, the locale's own format is kept.
 */
function getDayOptions(locale: string): Intl.DateTimeFormatOptions {
  let isMixed = padsOnlyMonth.get(locale)
  if (isMixed === undefined) {
    const formatter = new Intl.DateTimeFormat(locale, { numberingSystem: 'latn', day: 'numeric', month: 'numeric', year: 'numeric' })
    const parts = formatter.formatToParts(new Date(2016, 4, 1))
    const get = (type: string) => parts.find(part => part.type === type)?.value ?? ''
    // 1 May is only a one-digit day and month in the Gregorian calendar.
    isMixed = formatter.resolvedOptions().calendar === 'gregory' && get('month').length === 2 && get('day').length === 1
    padsOnlyMonth.set(locale, isMixed)
  }
  return isMixed ? { day: '2-digit' } : {}
}

function createContentObj(props: CreateContentObjProps) {
  const { segmentValues, formatter, locale } = props
  function getPartContent(part: DateSegmentPart | TimeSegmentPart) {
    if ('hour' in segmentValues) {
      const value = segmentValues[part]
      if (value !== null) {
        if (part === 'day') {
          return formatter.part(setFields(props.dateRef, {
            [part]: value,
            /**
             * Edge case for the day field:
             *
             * 1. If the month is filled and has the typed day, we use that month.
             * 2. Otherwise,
             *   we default to the month with the maximum number of days (here just using January, 31 days),
             *   so that the typed day is shown as is.
             */
            month: isSegmentDayValid(props.dateRef, segmentValues) ? segmentValues.month ?? 1 : 1,
            year: segmentValues.year,
          }), part, { hourCycle: normalizeHourCycle(props.hourCycle), ...getDayOptions(locale.value) })
        }
        return formatter.part(setFields(props.dateRef, { [part as DateTimeField]: value }), part, {
          hourCycle: normalizeHourCycle(props.hourCycle),
        })
      }
      else {
        return getPlaceholder(part, '', locale.value)
      }
    }
    else {
      if (isDateSegmentPart(part)) {
        const value = segmentValues[part]
        if (value !== null) {
          if (part === 'day') {
            return formatter.part(setFields(props.dateRef, {
              [part]: value,
              // Same logic as above for the day field
              month: isSegmentDayValid(props.dateRef, segmentValues) ? segmentValues.month ?? 1 : 1,
              year: segmentValues.year,
            }), part, getDayOptions(locale.value))
          }

          return formatter.part(setFields(props.dateRef, { [part]: value }), part)
        }

        else {
          return getPlaceholder(part, '', locale.value)
        }
      }
      return ''
    }
  }

  const content = Object.keys(segmentValues).reduce((obj, part) => {
    if (!isSegmentPart(part))
      return obj
    if ('hour' in segmentValues && part === 'dayPeriod') {
      const value = segmentValues[part]

      if (value !== null)
        obj[part] = value

      else
        obj[part] = getPlaceholder(part, 'AM', locale.value)
    }
    else {
      obj[part] = getPartContent(part)
    }

    return obj
  }, {} as SegmentContentObj)

  return content
}

function createContentArr(props: CreateContentArrProps) {
  const { granularity, formatter, contentObj, hideTimeZone, hourCycle, isTimeValue } = props
  const parts = formatter.toParts(props.dateRef, getOptsByGranularity(granularity, hourCycle, isTimeValue))

  const segmentContentArr = parts
    .map((part) => {
      const defaultParts = ['literal', 'timeZoneName', null]

      if (defaultParts.includes(part.type) || !isSegmentPart(part.type)) {
        return {
          part: part.type,
          value: part.value,
        }
      }

      return {
        part: part.type,
        value: contentObj[part.type],
      }
    })
    .filter((segment): segment is { part: SegmentPart, value: string } => {
      if (segment.part === null || segment.value === null)
        return false
      if (segment.part === 'timeZoneName' && (!isZonedDateTime(props.dateRef) || hideTimeZone))
        return false

      // In some locales (e.g., zh-TW), the time zone is represented with square brackets.
      // We also filter out these literals that are just brackets.
      // @see https://github.com/unovue/reka-ui/issues/1670
      if (
        (!isZonedDateTime(props.dateRef) || hideTimeZone)
        && segment.part === 'literal' && ['[', ']'].includes(segment.value.trim())
      ) {
        return false
      }

      return true
    })

  return segmentContentArr
}

type CreateContentProps = CreateContentObjProps

export function createContent(props: CreateContentProps) {
  const contentObj = createContentObj(props)

  const contentArr = createContentArr({
    contentObj,
    ...props,
  })

  return {
    obj: contentObj,
    arr: contentArr,
  }
}
