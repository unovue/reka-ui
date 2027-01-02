import type { ComputedRef, MaybeRefOrGetter, Ref } from 'vue'
import type { SegmentFieldChangeReason } from './useDateFieldSegment'
import type { BaseChangeReason, ChangeEventDetails, Formatter, LastChangeDetails, PartSurface } from '@/shared'
import type { DateStep, DateValue, HourCycle, SegmentPart, SegmentValueObj } from '@/shared/date/types'
import type { Direction } from '@/shared/types'
import { computed, getCurrentInstance, nextTick, onMounted, ref, toValue, watch } from 'vue'
import { isSameDateValue } from '@/date/temporal'
import { createPartSurface } from '@/shared/partSurface'
import { useKbd } from '@/shared/useKbd'
import { isSegmentNavigationKey } from './segment'
import { useDateFieldSegment } from './useDateFieldSegment'
import { useSegmentNavigation } from './useSegmentNavigation'
import { useDateTranslations } from './utils'

// =============================================================================
// Internal building blocks shared by the four segmented field composables
// (`useDateField`, `useTimeField`, `useDateRangeField`, `useTimeRangeField`),
// #2723. The segment keyboard / IME logic itself lives in
// `useDateFieldSegment`; this file wraps it into a `PartSurface` and holds the
// root surface and the DOM-bound segment navigation every field repeats.
// =============================================================================

/** Semantic state of a segmented field root (`data-disabled`, `data-readonly`, `data-invalid`). */
export type SegmentFieldRootState = { disabled: boolean, readonly: boolean, invalid: boolean }

/**
 * Semantic state of one segment. `placeholder` is set while an editable segment
 * is empty, `segment` names the non-editable kinds (`literal`, `timeZoneName`, `era`),
 * and `readonly` marks the time zone and era segments, which are never editable.
 */
export type SegmentFieldSegmentState = {
  disabled: boolean
  invalid: boolean
  placeholder: boolean
  segment: 'literal' | 'timeZoneName' | 'era' | undefined
  readonly: boolean
}

const EMPTY_TRACKED_PARTS = ['day', 'month', 'year', 'hour', 'minute', 'second'] as const

/** The context slice a segment reads; every field root context satisfies it. */
export interface SegmentFieldSegmentContext {
  placeholder: Ref<DateValue>
  hourCycle: HourCycle
  step: Ref<DateStep>
  stepSnapping?: Ref<boolean>
  formatter: Formatter
  disabled: Ref<boolean>
  readonly: Ref<boolean>
  isInvalid: Ref<boolean>
  focusNext: () => void
  setFocusedElement: (el: HTMLElement) => void
  /**
   * Date fields: called when a segment loses focus, to snap a typed day the month doesn't
   * have once focus has left the segments. On the segments' own listener, so the root needs none.
   */
  onSegmentFocusout?: (event: FocusEvent) => void
}

export interface CreateSegmentFieldSegmentSurfaceOptions {
  context: SegmentFieldSegmentContext
  /** The segment values this segment edits (a range field passes the start or end values). */
  segmentValues: Ref<SegmentValueObj>
  /** The value this segment edits (a range field passes the start or end value). */
  modelValue: Readonly<Ref<DateValue | undefined>>
  setModelValue: (value: DateValue | undefined, reason: SegmentFieldChangeReason, event?: Event) => void
  part: MaybeRefOrGetter<SegmentPart>
  /**
   * Functional selector attributes (`data-reka-date-field-segment`, …) the
   * field's segment navigation queries. Not semantic state, so they live in `props`.
   */
  selectors: () => Record<string, string>
  /** Snap to `step` when the segment loses focus (`stepSnapping`). @default true */
  snapOnFocusOut?: boolean
}

/**
 * The surface of one segment (`DateFieldInput`, `TimeFieldInput`, …). Holds
 * per-segment typing state, so call it EXACTLY ONCE per rendered segment.
 *
 * @internal
 */
export function createSegmentFieldSegmentSurface(options: CreateSegmentFieldSegmentSurfaceOptions): PartSurface<SegmentFieldSegmentState> {
  const { context, segmentValues, part } = options

  const segment = useDateFieldSegment({
    placeholder: context.placeholder,
    context,
    step: context.step,
    stepSnapping: context.stepSnapping,
    segmentValues,
    formatter: context.formatter,
    part,
    disabled: context.disabled,
    readonly: context.readonly,
    focusNext: context.focusNext,
    modelValue: options.modelValue,
    setModelValue: options.setModelValue,
    translate: useDateTranslations(),
  })

  const snapOnFocusOut = options.snapOnFocusOut ?? true

  // One listener for every event of the segment, created once (not per render).
  const onEvent = (event: Event) => {
    if (event.type === 'focusin') {
      context.setFocusedElement(event.target as HTMLElement)
      return
    }
    if (event.type === 'focusout') {
      segment.hasLeftFocus = true
      if (snapOnFocusOut)
        segment.handleEvent(event)
      context.onSegmentFocusout?.(event as FocusEvent)
      return
    }
    segment.handleEvent(event)
  }
  const handlers = {
    onMousedown: onEvent,
    onKeydown: onEvent,
    onBeforeinput: onEvent,
    onCompositionstart: onEvent,
    onCompositionend: onEvent,
    onFocusout: onEvent,
    onFocusin: onEvent,
  }

  return createPartSurface<SegmentFieldSegmentState>(
    () => {
      const currentPart = toValue(part)
      const disabled = context.disabled.value
      const isReadonlyPart = currentPart === 'timeZoneName' || currentPart === 'era'
      const readonly = context.readonly.value || isReadonlyPart
      const invalid = context.isInvalid.value
      return {
        ...segment.attributes(),
        'contenteditable': disabled || readonly ? false : currentPart !== 'literal',
        ...options.selectors(),
        'aria-disabled': disabled ? true : undefined,
        'aria-readonly': readonly ? true : undefined,
        'aria-invalid': invalid ? true : undefined,
        ...(currentPart === 'literal' ? undefined : handlers),
      }
    },
    () => {
      const currentPart = toValue(part)
      const values = segmentValues.value as Record<string, unknown>
      return {
        disabled: context.disabled.value,
        invalid: context.isInvalid.value,
        placeholder: (EMPTY_TRACKED_PARTS as readonly string[]).includes(currentPart)
          && currentPart in values
          && values[currentPart] === null,
        segment: currentPart === 'literal' || currentPart === 'timeZoneName' || currentPart === 'era' ? currentPart : undefined,
        readonly: currentPart === 'timeZoneName' || currentPart === 'era',
      }
    },
  )
}

export interface SegmentFieldRootSurfaceOptions {
  disabled: Ref<boolean>
  readonly: Ref<boolean>
  isInvalid: Ref<boolean>
  dir: Ref<Direction>
  onKeydown: (event: KeyboardEvent) => void
}

/** The `role="group"` root surface of a segmented field. @internal */
export function createSegmentFieldRootSurface(options: SegmentFieldRootSurfaceOptions): PartSurface<SegmentFieldRootState> {
  return createPartSurface<SegmentFieldRootState>(
    () => ({
      'role': 'group',
      'data-reka-segment-field': '',
      'aria-disabled': options.disabled.value ? true : undefined,
      'dir': options.dir.value,
      'onKeydown': options.onKeydown,
    }),
    () => ({
      disabled: options.disabled.value,
      readonly: options.readonly.value,
      invalid: options.isInvalid.value,
    }),
  )
}

export interface UseSegmentFieldNavigationOptions {
  /** The field's root element; segment elements are queried inside it. */
  parentElement: Ref<HTMLElement | undefined>
  dir: Ref<Direction>
  /** The attribute every segment carries (`data-reka-date-field-segment` / `data-reka-time-field-segment`). */
  segmentAttribute: string
  /** Attributes that together identify a segment (adds the range `…-segment-type`). */
  segmentAttributes: string[]
}

/**
 * The DOM-bound part every field repeats: the ordered set of focusable
 * segments, ArrowLeft / ArrowRight navigation, and auto-advance. Segments are
 * collected on mount; call `refreshSegmentElements()` after the segment order
 * changes (a locale change, a new root element or moving between segments does it for you).
 *
 * @lifecycle setup — collects the segments `onMounted` when called inside a component.
 * @internal
 */
export function useSegmentFieldNavigation(options: UseSegmentFieldNavigationOptions) {
  const segmentElements = ref<Set<HTMLElement>>(new Set())
  const currentFocusedElement = ref<HTMLElement | null>(null)
  const kbd = useKbd()

  function refreshSegmentElements() {
    const found = Array.from(options.parentElement.value?.querySelectorAll<HTMLElement>(`[${options.segmentAttribute}]`) ?? [])
      .filter(item => item.getAttribute(options.segmentAttribute) !== 'literal')
    const current = Array.from(segmentElements.value)
    if (found.length === current.length && found.every((item, index) => item === current[index]))
      return
    segmentElements.value.clear()
    found.forEach(item => segmentElements.value.add(item))
  }

  if (getCurrentInstance())
    onMounted(refreshSegmentElements)

  // A root can render a new element while its component stays (`as` changes, or the child
  // under `asChild` is replaced): the segments inside were rendered again with it, and the
  // collected ones are no longer in the document. The new ones are in place by the time the
  // root's ref is set, so they are collected right then, not a flush later.
  // (The ref is emptied before it gets the new element, so the last element is kept here.)
  let collectedIn: HTMLElement | undefined
  watch(options.parentElement, (element) => {
    if (!element)
      return
    if (collectedIn && element !== collectedIn)
      refreshSegmentElements()
    collectedIn = element
  }, { flush: 'sync', immediate: true })

  const { nextFocusableSegment, prevFocusableSegment, focusNext: focusNextSegment } = useSegmentNavigation({
    segmentElements,
    currentFocusedElement,
    dir: options.dir,
    segmentAttributes: options.segmentAttributes,
  })

  // The granularity, the hour cycle, a hidden time zone and the type of the value add or
  // remove segments, so they are collected again before moving between them.
  function focusNext() {
    refreshSegmentElements()
    focusNextSegment()
  }

  function onKeydown(e: KeyboardEvent) {
    // Don't navigate between segments mid-composition, arrow keys are used for IME candidate navigation
    if (e.isComposing)
      return
    if (!isSegmentNavigationKey(e.key))
      return
    refreshSegmentElements()
    if (e.key === kbd.ARROW_LEFT)
      prevFocusableSegment.value?.focus()
    if (e.key === kbd.ARROW_RIGHT)
      nextFocusableSegment.value?.focus()
  }

  function setFocusedElement(el: HTMLElement) {
    // A segment rendered after the root mounted (re-rendered segments, or segment
    // custom elements, which mount after their root): collect them again.
    if (el.hasAttribute(options.segmentAttribute) && !segmentElements.value.has(el))
      refreshSegmentElements()
    currentFocusedElement.value = el
  }

  /** Focus the first segment (the hidden input's focus handler and `FieldLabel` use this). */
  function focusFirstSegment() {
    if (!segmentElements.value.size)
      refreshSegmentElements()
    Array.from(segmentElements.value)[0]?.focus()
  }

  return { segmentElements, refreshSegmentElements, setFocusedElement, focusNext, focusFirstSegment, onKeydown }
}

/**
 * Keeps the formatter on the current locale; on a change the segment order may
 * differ, so the segment elements are re-collected after the next render.
 * Declared before the segment-value sync watchers, so they format with the new locale.
 *
 * @internal
 */
export function watchSegmentFieldLocale(locale: Ref<string>, formatter: Formatter, refreshSegmentElements: () => void) {
  watch(locale, (value) => {
    if (formatter.getLocale() !== value) {
      formatter.setLocale(value)
      nextTick(refreshSegmentElements)
    }
  })
}

/** `true` when both are empty, or both are the same Temporal value (type, calendar, time and zone included). @internal */
export function isSameTemporalValue(a: DateValue | Temporal.PlainTime | null | undefined, b: DateValue | Temporal.PlainTime | null | undefined): boolean {
  if (a == null || b == null)
    return a == null && b == null
  return isSameDateValue(a, b)
}

/**
 * `true` when the latest `setState` call was cancelled through
 * `beforeUpdate:<name>`; `false` for an applied or an unchanged value.
 *
 * @internal
 */
export function wasCanceled(lastChangeDetails: Readonly<Ref<LastChangeDetails<string>>>, before: LastChangeDetails<string>) {
  return lastChangeDetails.value !== before && lastChangeDetails.value.isCanceled
}

/**
 * Wires a child root's `beforeUpdate:<name>` to the owning parent's model: the
 * parent's `setState` runs during the child's `beforeUpdate` phase (emitting the
 * parent's own `beforeUpdate:` / `update:` pair with the same reason and event),
 * and a parent-side cancel cancels the child's change too. Used by the pickers,
 * whose field and calendar parts are controlled by the picker's models.
 *
 * @internal
 */
export function bridgeChange<T, R extends string>(
  setState: (value: T, reason?: R | BaseChangeReason, event?: Event) => boolean,
  lastChangeDetails: Readonly<Ref<LastChangeDetails<R>>>,
) {
  return (value: T, details: ChangeEventDetails<R>) => {
    const before = lastChangeDetails.value
    setState(value, details.reason, details.event)
    if (wasCanceled(lastChangeDetails, before))
      details.cancel()
  }
}

export type { SegmentFieldChangeReason }

/**
 * Whether a picker's change came from its composed field's segments (a
 * `SegmentFieldChangeReason`), which that field reports to a `FieldRoot`
 * itself: the picker reports only its calendar's.
 * @internal
 */
export function isSegmentFieldChange(reason: string) {
  return reason.startsWith('segment-') || reason === 'step-snap'
}

/** The segment values a field shows, as `{ part, value }` pairs (literals included). */
export type SegmentContents = { part: SegmentPart, value: string }[]

/** @internal */
export function editableSegments(contents: ComputedRef<SegmentContents>) {
  return computed(() => contents.value.filter(({ part }) => part !== 'literal'))
}
