import type { ComputedRef, HTMLAttributes, MaybeRefOrGetter, Ref } from 'vue'
import type { NumberFieldRootContext } from './NumberFieldRoot.vue'
import type { BaseChangeReason, ChangeEventDetails, LastChangeDetails, PartSurface } from '@/shared'
import { computed, mergeProps, ref, shallowRef, toValue, watch } from 'vue'
import { clamp, createPartSurface, getActiveElement, getterRef, isNullish, snapValueToStep, useComposing, useControllableState, useTranslations } from '@/shared'
import { numberFieldMessages } from '@/shared/translations'
import { resetControllableState } from '@/shared/useControllableState'
import { handleDecimalOperation, useNumberFormatter, useNumberParser } from './utils'

/**
 * Why the value changed; carried as `details.reason` on every change (#2828).
 * - `'increment-press'` / `'decrement-press'`: a `NumberFieldIncrement` / `NumberFieldDecrement` press (tap, click or hold-repeat).
 * - `'keyboard'`: ArrowUp/ArrowDown, PageUp/PageDown, Home/End, or Enter committing the typed text.
 * - `'wheel'`: a wheel step on the focused input.
 * - `'blur'`: the input lost focus and committed its typed text.
 * - `'input-change'`: the user typed or pasted text that parses as a number.
 * - `'input-clear'`: the user emptied the input.
 */
export type NumberFieldChangeReason = 'increment-press' | 'decrement-press' | 'keyboard' | 'wheel' | 'blur' | 'input-change' | 'input-clear'

type Reason = NumberFieldChangeReason | BaseChangeReason

// Decimal digits of every script, plus the Han decimal numerals (`hanidec`), which Unicode does not class as digits.
const NUMERAL_REGEX = /[\p{Decimal_Number}〇一二三四五六七八九]/u

// v2 rendered `data-pressed="true"` (not the boolean `""`); kept.
const buttonStateMapping = {
  pressed: (pressed: boolean) => ({ 'data-pressed': pressed ? 'true' : undefined }),
}

export type NumberFieldRootState = { disabled: boolean, readonly: boolean }
export type NumberFieldInputState = { disabled: boolean, readonly: boolean }
export type NumberFieldButtonState = { disabled: boolean, pressed: boolean }

export interface UseNumberFieldProps {
  /**
   * Controlled value. A getter/ref resolving to `undefined` is uncontrolled;
   * a writable `Ref` (with no `emit`/`onUpdate`) is written back ("ref-owned").
   */
  modelValue?: MaybeRefOrGetter<number | null | undefined>
  defaultValue?: number
  min?: MaybeRefOrGetter<number | undefined>
  max?: MaybeRefOrGetter<number | undefined>
  /** @defaultValue `1` */
  step?: MaybeRefOrGetter<number | undefined>
  /** @defaultValue `true` */
  stepSnapping?: MaybeRefOrGetter<boolean | undefined>
  allowInvalid?: MaybeRefOrGetter<boolean | undefined>
  /** When `true`, committing text that cannot be parsed keeps the current value instead of clearing it. */
  keepValueOnUnparsableInput?: MaybeRefOrGetter<boolean | undefined>
  /** @defaultValue `true` */
  focusOnChange?: MaybeRefOrGetter<boolean | undefined>
  formatOptions?: MaybeRefOrGetter<Intl.NumberFormatOptions | undefined>
  /** The resolved locale. The `NumberFieldRoot` shell resolves it through `ConfigProvider`. @defaultValue `'en'` */
  locale?: MaybeRefOrGetter<string | undefined>
  disabled?: MaybeRefOrGetter<boolean | undefined>
  readonly?: MaybeRefOrGetter<boolean | undefined>
  disableWheelChange?: MaybeRefOrGetter<boolean | undefined>
  invertWheelChange?: MaybeRefOrGetter<boolean | undefined>
  id?: MaybeRefOrGetter<string | undefined>
  startingValue?: MaybeRefOrGetter<number | undefined>
  /** Component `emit`; receives `beforeUpdate:modelValue`, `update:modelValue` and `valueCommit`. */
  emit?: (event: any, ...args: any[]) => void
  /** Called before a change commits; `details.cancel()` vetoes it. */
  onBeforeUpdate?: (value: number | undefined, details: ChangeEventDetails<NumberFieldChangeReason>) => void
  /** Called after a change commits. */
  onUpdate?: (value: number | undefined, details: ChangeEventDetails<NumberFieldChangeReason>) => void
  /**
   * Called when the user finishes a change: on blur or Enter after
   * typing, on release after pressing a step button, and together with the change for keyboard
   * and wheel steps.
   */
  onValueCommit?: (value: number | undefined) => void
}

export interface UseNumberFieldReturn {
  modelValue: ComputedRef<number | undefined>
  /** The formatted value (`''` when empty). */
  textValue: ComputedRef<string>
  disabled: ComputedRef<boolean>
  readonly: ComputedRef<boolean>
  isIncreaseDisabled: ComputedRef<boolean>
  isDecreaseDisabled: ComputedRef<boolean>
  isControlled: ComputedRef<boolean>
  lastChangeDetails: Readonly<Ref<LastChangeDetails<NumberFieldChangeReason>>>
  /** Writes the model as given (no clamping). Returns `false` when unchanged or cancelled. */
  setModelValue: (value: number | undefined, reason?: Reason, event?: Event) => boolean
  /**
   * Puts the value back to `defaultValue` and drops text typed without committing, as a native form reset does.
   * A change like any other (cancellable, emitted when controlled), with `reason: 'none'`. Returns `false` when
   * unchanged or cancelled.
   */
  resetValue: (event?: Event) => boolean
  /** One step up (or `multiplier` steps), clamped and snapped like an increment press. */
  increment: (multiplier?: number, reason?: Reason, event?: Event) => void
  /** One step down (or `multiplier` steps), clamped and snapped like a decrement press. */
  decrement: (multiplier?: number, reason?: Reason, event?: Event) => void
  /** Parses typed text and commits it (clamped unless `allowInvalid`, snapped when `stepSnapping`). Returns `false` when cancelled or unchanged. */
  applyInputValue: (value: string, reason?: Reason, event?: Event) => boolean
  /** Emits `valueCommit` when a change has not been committed yet (e.g. after a button press is released). */
  commitValue: (force?: boolean) => void
  /** Registers the input element; a standalone consumer binds it as the input's `ref`. */
  setInputElement: (el: HTMLInputElement | undefined | null) => void
  /** The `role="group"` surface. */
  root: PartSurface<NumberFieldRootState>
  /**
   * Creates the `role="spinbutton"` input surface. Once per input; it owns the
   * displayed text and IME state, and starts a watcher, so call it in `setup()`
   * or an effect scope.
   */
  createInputSurface: () => PartSurface<NumberFieldInputState>
  /** Increment button surface, with an `onClick` that steps up. */
  incrementButton: PartSurface<NumberFieldButtonState>
  /** Decrement button surface, with an `onClick` that steps down. */
  decrementButton: PartSurface<NumberFieldButtonState>
  context: NumberFieldRootContext
}

/**
 * Headless NumberField logic. The `.vue` shells compose this; a standalone
 * consumer gets the model, formatting, clamping/snapping, the group, input and
 * button surfaces. Press-and-hold repeat on the buttons stays in the
 * `NumberFieldIncrement` / `NumberFieldDecrement` shells (pointer listeners on
 * `window`); the standalone button surfaces step once per click.
 *
 * SSR-safe (no `document`/`window` at call scope) and callable outside
 * `setup()` (computed-only). `createInputSurface()` starts a watcher and needs a
 * scope. The locale is an input: the shell resolves it through `ConfigProvider`.
 *
 * @experimental Signatures may change in 3.x minors.
 * @lifecycle pure
 */
export function useNumberField(props: UseNumberFieldProps = {}): UseNumberFieldReturn {
  // Getter refs, not computeds: each is one prop read, tracked by the reader.
  const disabled = getterRef(() => toValue(props.disabled) ?? false)
  const readonly = getterRef(() => toValue(props.readonly) ?? false)
  const disableWheelChange = getterRef(() => toValue(props.disableWheelChange) ?? false)
  const invertWheelChange = getterRef(() => toValue(props.invertWheelChange) ?? false)
  const min = getterRef(() => toValue(props.min))
  const max = getterRef(() => toValue(props.max))
  const step = getterRef(() => toValue(props.step) ?? 1)
  const stepSnapping = getterRef(() => toValue(props.stepSnapping) ?? true)
  const allowInvalid = getterRef(() => toValue(props.allowInvalid) ?? false)
  const keepValueOnUnparsableInput = getterRef(() => toValue(props.keepValueOnUnparsableInput) ?? false)
  const focusOnChange = getterRef(() => toValue(props.focusOnChange) ?? true)
  const id = getterRef(() => toValue(props.id))
  const locale = getterRef(() => toValue(props.locale) || 'en')
  const formatOptions = getterRef(() => toValue(props.formatOptions))

  const { state, setState, lastChangeDetails, isControlled } = useControllableState<number | undefined, NumberFieldChangeReason>({
    prop: props.modelValue as MaybeRefOrGetter<number | undefined>,
    defaultValue: () => props.defaultValue,
    name: 'modelValue',
    emit: props.emit,
    onBeforeUpdate: props.onBeforeUpdate,
    onUpdate: props.onUpdate,
  })
  const modelValue = state

  // A change that has not been reported through `valueCommit` yet (Base UI's pending commit).
  let pendingCommit = false
  // The value of the last applied change. A controlled model only reflects it after the parent
  // re-renders, so a commit in the same tick reports this one (Base UI's `lastChangedValueRef`).
  let lastChangedValue: number | undefined
  // The input holds text the user typed and has not committed yet. While set, model updates
  // don't overwrite the typed text (typing "1." would otherwise reformat to "1").
  const isEditing = ref(false)
  // The value when the current edit started: typing updates the model live, so this is what
  // `keepValueOnUnparsableInput` restores when the edit ends on text that cannot be parsed.
  let valueBeforeEdit: number | undefined

  // `step`: a keyboard or wheel step is a discrete, final change, so it commits right away,
  // together with a typed change still pending when the step lands on the same value.
  function change(value: number | undefined, reason: Reason, event?: Event, step?: boolean) {
    const applied = setState(value, reason, event)
    if (applied) {
      pendingCommit = true
      lastChangedValue = value
    }
    if (step && (reason === 'keyboard' || reason === 'wheel'))
      commitValue()
    return applied
  }

  function commitValue(force?: boolean) {
    if (!force && !pendingCommit)
      return
    const value = pendingCommit ? lastChangedValue : modelValue.value
    pendingCommit = false
    props.emit?.('valueCommit', value)
    props.onValueCommit?.(value)
  }

  function setModelValue(value: number | undefined, reason: Reason = 'imperative-action', event?: Event) {
    return change(value, reason, event)
  }

  const inputEl = shallowRef<HTMLInputElement>()

  // Formatter
  const numberFormatter = useNumberFormatter(locale, formatOptions)
  const numberParser = useNumberParser(locale, formatOptions)

  function clampInputValue(val: number) {
    // Clamp to min and max, round to the nearest step, and round to specified number of digits
    let clampedValue: number
    if (step.value === undefined || isNaN(step.value) || !stepSnapping.value)
      clampedValue = clamp(val, min.value, max.value)
    else
      clampedValue = snapValueToStep(val, min.value, max.value, step.value)

    clampedValue = numberParser.parse(numberFormatter.format(clampedValue))
    return clampedValue
  }

  // Compute the clamped value a single increment/decrement (or multi-step key) would land on.
  // When snapping is enabled and `from` is off the step grid, a tick snaps to the nearest grid
  // line in the requested direction (HTML stepUp/stepDown semantics), instead of adding a whole
  // step and rounding to nearest — which overshoots (e.g. 18.98 + step 1 -> 19.98 -> 20 not 19).
  function getNextValue(type: 'increase' | 'decrease', from: number, multiplier = 1): number {
    const stepValue = step.value ?? 1
    const operator = type === 'increase' ? '+' : '-'
    let nextValue: number

    if (stepSnapping.value && !isNaN(stepValue)) {
      const snapped = snapValueToStep(from, min.value, max.value, stepValue)
      if (snapped === from) {
        nextValue = handleDecimalOperation(operator, from, stepValue * multiplier)
      }
      else {
        // Align to the grid line in the requested direction first…
        const aligned = type === 'increase'
          ? (snapped > from ? snapped : handleDecimalOperation('+', snapped, stepValue))
          : (snapped < from ? snapped : handleDecimalOperation('-', snapped, stepValue))
        // …then apply any remaining steps for multi-step keys (PageUp/PageDown).
        nextValue = multiplier > 1
          ? handleDecimalOperation(operator, aligned, stepValue * (multiplier - 1))
          : aligned
      }
    }
    else {
      nextValue = handleDecimalOperation(operator, from, stepValue * multiplier)
    }

    return clampInputValue(nextValue)
  }

  const isDecreaseDisabled = computed(() => {
    if (isNullish(modelValue.value) || isNaN(modelValue.value))
      return false
    // Disabled when a decrement can't produce a smaller in-range value.
    return getNextValue('decrease', modelValue.value) >= modelValue.value
  })
  const isIncreaseDisabled = computed(() => {
    if (isNullish(modelValue.value) || isNaN(modelValue.value))
      return false
    // Disabled when an increment can't produce a larger in-range value.
    return getNextValue('increase', modelValue.value) <= modelValue.value
  })

  const inputMode = computed<HTMLAttributes['inputmode']>(() => {
    // The inputMode attribute influences the software keyboard that is shown on touch devices.
    // Browsers and operating systems are quite inconsistent about what keys are available, however.
    // We choose between numeric and decimal based on whether we allow negative and fractional numbers,
    // and based on testing on various devices to determine what keys are available in each inputMode.
    const hasDecimals = numberFormatter.resolvedOptions().maximumFractionDigits! > 0

    return hasDecimals ? 'decimal' : 'numeric'
  })
  // The same locale and options as `numberFormatter`, so the same formatter.
  const textValue = computed(() => isNullish(modelValue.value) || isNaN(modelValue.value) ? '' : numberFormatter.format(modelValue.value))

  function handleChangingValue(type: 'increase' | 'decrease', multiplier: number, reason: Reason, event?: Event) {
    if (focusOnChange.value)
      inputEl.value?.focus()
    if (disabled.value || readonly.value)
      return
    // A step replaces the typed text with the formatted result.
    isEditing.value = false
    // Without a registered input (a standalone consumer that binds none) the model's text is the source.
    const currentInputValue = numberParser.parse(inputEl.value ? inputEl.value.value : textValue.value)
    if (isNaN(currentInputValue)) {
      // Route the fallback through clampInputValue so the min/max contract still holds
      // (e.g. a negative max would otherwise be violated by the bare 0 fallback).
      // `startingValue` is used as given: kept within min/max, but not snapped to the step grid
      // (a starting price of 40 with step 3 stays 40). The next tick aligns it via getNextValue.
      const startingValue = toValue(props.startingValue)
      change(startingValue === undefined
        ? clampInputValue(min.value ?? 0)
        : numberParser.parse(numberFormatter.format(clamp(startingValue, min.value, max.value))), reason, event, true)
      return
    }

    const nextValue = getNextValue(type, currentInputValue, multiplier)
    // An out-of-range value (e.g. typed with `allowInvalid`) would be clamped against the requested
    // direction — ArrowUp above `max` would lower it. Do nothing instead, like HTML stepUp/stepDown.
    if (type === 'increase' ? nextValue < currentInputValue : nextValue > currentInputValue)
      return
    change(nextValue, reason, event, true)
  }

  function handleIncrease(multiplier = 1, reason: Reason = 'imperative-action', event?: Event) {
    handleChangingValue('increase', multiplier, reason, event)
  }
  function handleDecrease(multiplier = 1, reason: Reason = 'imperative-action', event?: Event) {
    handleChangingValue('decrease', multiplier, reason, event)
  }

  function handleMinMaxValue(type: 'min' | 'max', reason: Reason = 'imperative-action', event?: Event) {
    if (disabled.value || readonly.value)
      return
    const bound = type === 'min' ? min.value : max.value
    if (bound === undefined)
      return
    isEditing.value = false
    change(clampInputValue(bound), reason, event, true)
  }

  function validate(val: string) {
    // `allowInvalid` lets out-of-range values be typed, so the bounds are skipped here — they
    // would otherwise reject a leading minus sign whenever `min >= 0`. The value still has to
    // parse as a number, so non-numeric input stays rejected.
    if (allowInvalid.value)
      return numberParser.isValidPartialNumber(val)
    return numberParser.isValidPartialNumber(val, min.value, max.value)
  }

  function setInputValue(val: string) {
    if (inputEl.value)
      inputEl.value.value = val
  }

  // The value typed text commits to: clamped unless `allowInvalid`, snapped when `stepSnapping`, `NaN` when it does not parse.
  function parseInputValue(val: string) {
    // The parser reads empty and numeral-free percent text (``, `%`, `-`) as zero, so both are decided before parsing:
    // text without any numeral is unparsable.
    if (!NUMERAL_REGEX.test(val))
      return Number.NaN
    const parsedValue = numberParser.parse(val)
    if (isNaN(parsedValue))
      return parsedValue
    // With `allowInvalid`, keep the typed value as-is, only normalize formatting precision
    return allowInvalid.value
      ? numberParser.parse(numberFormatter.format(parsedValue))
      : clampInputValue(parsedValue)
  }

  /**
   * Live update while typing (#1720): the model follows the typed text when it
   * parses, as the value a commit would produce, but the text itself is left alone until blur
   * or Enter formats it.
   */
  function handleInputText(val: string, event?: Event) {
    if (!isEditing.value)
      valueBeforeEdit = modelValue.value
    isEditing.value = true
    if (!val.trim().length) {
      change(undefined, 'input-clear', event)
      return
    }
    const nextValue = parseInputValue(val)
    if (!isNaN(nextValue))
      change(nextValue, 'input-change', event)
  }

  function applyInputValue(val: string, reason: Reason = 'imperative-action', event?: Event): boolean {
    const wasEditing = isEditing.value
    isEditing.value = false
    // Blur and Enter also commit on a readonly input, where clamping or snapping would change the value.
    if (readonly.value) {
      setInputValue(textValue.value)
      // Reports what was typed before the field became readonly.
      if (reason === 'blur' || reason === 'keyboard')
        commitValue()
      return false
    }
    const nextValue = parseInputValue(val)
    // Text that cannot be parsed clears the value, unless `keepValueOnUnparsableInput` asks to keep it
    // (blank text always clears).
    const keep = isNaN(nextValue) && keepValueOnUnparsableInput.value && !!val.trim().length
    const applied = keep
      ? (wasEditing ? change(valueBeforeEdit, reason, event) : false)
      : change(isNaN(nextValue) ? undefined : nextValue, reason, event)
    // Blur and Enter end the user's edit: report it when they typed or anything changed since
    // the last commit (Base UI's `onValueCommitted` on blur).
    if (reason === 'blur' || reason === 'keyboard')
      commitValue(wasEditing)
    // Keep the input empty when the clear went through (or the model was already empty); a
    // cancelled clear falls through and shows the current number again.
    if (!val.length && (applied || modelValue.value === undefined))
      setInputValue(val)
    // Otherwise (including a failed parse or a cancelled change) show the formatted current number.
    else
      setInputValue(textValue.value)
    return applied
  }

  function resetValue(event?: Event) {
    // The text follows the model again, whether or not the model moves.
    isEditing.value = false
    return resetControllableState(isControlled, event)
  }

  // A writable view for the context: custom parts that assign `modelValue.value`
  // (v2) still go through `setState`, so `beforeUpdate` can cancel them.
  const contextModelValue = computed<number | undefined>({
    get: () => modelValue.value,
    set: value => setModelValue(value),
  })

  const t = useTranslations(numberFieldMessages)
  const context: NumberFieldRootContext = {
    modelValue: contextModelValue,
    t,
    handleDecrease,
    handleIncrease,
    handleMinMaxValue,
    inputMode,
    inputEl,
    onInputElement: (el) => { inputEl.value = el },
    textValue,
    readonly,
    validate,
    applyInputValue,
    handleInputText,
    isEditing,
    commitValue,
    disabled,
    disableWheelChange,
    invertWheelChange,
    max,
    min,
    isDecreaseDisabled,
    isIncreaseDisabled,
    id,
  }

  const root = createPartSurface<NumberFieldRootState>(
    () => ({ role: 'group' }),
    () => ({ disabled: disabled.value, readonly: readonly.value }),
  )

  function withClick(surface: PartSurface<NumberFieldButtonState>, onClick: (event: MouseEvent) => void) {
    return createPartSurface<NumberFieldButtonState>(
      () => mergeProps(surface.props.value, { onClick }),
      surface.state,
      buttonStateMapping,
    )
  }
  // The button surfaces are built on first read: the Root SFC never reads them
  // (the Increment / Decrement SFCs build their own).
  let incrementButton: PartSurface<NumberFieldButtonState> | undefined
  let decrementButton: PartSurface<NumberFieldButtonState> | undefined

  return {
    modelValue,
    textValue,
    disabled,
    readonly,
    isIncreaseDisabled,
    isDecreaseDisabled,
    isControlled,
    lastChangeDetails,
    setModelValue,
    resetValue,
    increment: handleIncrease,
    decrement: handleDecrease,
    applyInputValue,
    commitValue,
    setInputElement: (el) => { inputEl.value = el ?? undefined },
    root,
    createInputSurface: () => createNumberFieldInputSurface(context),
    get incrementButton() {
      return incrementButton ??= withClick(
        getNumberFieldButtonSurface(context, 'increase'),
        (event) => {
          handleIncrease(1, 'increment-press', event)
          commitValue()
        },
      )
    },
    get decrementButton() {
      return decrementButton ??= withClick(
        getNumberFieldButtonSurface(context, 'decrease'),
        (event) => {
          handleDecrease(1, 'decrement-press', event)
          commitValue()
        },
      )
    },
    context,
  }
}

/**
 * Once per input: owns the displayed text and IME composition state. The
 * `NumberFieldInput` shell and `useNumberField().createInputSurface()` share it.
 * Starts a watcher, so call it in `setup()` or an effect scope.
 * @internal
 */
export function createNumberFieldInputSurface(rootContext: NumberFieldRootContext): PartSurface<NumberFieldInputState> {
  // Mid-composition text is provisional; the composed text is applied once composition ends.
  const { isComposing, handleCompositionStart, handleCompositionEnd } = useComposing((event) => {
    const target = event.target as HTMLInputElement | null
    if (target)
      rootContext.handleInputText(target.value, event)
  })

  function handleKeydown(event: KeyboardEvent) {
    // Don't step/apply mid-composition, keys are used for IME candidate navigation and commit.
    // `isComposing` stays true until the tick after `compositionend`, so the commit keydown
    // (which can report `event.isComposing === false`) is still skipped.
    if (isComposing.value || event.isComposing)
      return

    switch (event.key) {
      case 'ArrowUp':
        event.preventDefault()
        rootContext.handleIncrease(1, 'keyboard', event)
        break
      case 'ArrowDown':
        event.preventDefault()
        rootContext.handleDecrease(1, 'keyboard', event)
        break
      case 'PageUp':
        event.preventDefault()
        rootContext.handleIncrease(10, 'keyboard', event)
        break
      case 'PageDown':
        event.preventDefault()
        rootContext.handleDecrease(10, 'keyboard', event)
        break
      case 'Home':
        event.preventDefault()
        rootContext.handleMinMaxValue('min', 'keyboard', event)
        break
      case 'End':
        event.preventDefault()
        rootContext.handleMinMaxValue('max', 'keyboard', event)
        break
      case 'Enter':
        commitText(event, 'keyboard')
        break
    }
  }

  function handleWheel(event: WheelEvent) {
    if (rootContext.disableWheelChange.value)
      return

    // only handle when in focus
    if (event.target !== getActiveElement())
      return

    // if on a trackpad, users can scroll in both X and Y at once, check the magnitude of the change
    // if it's mostly in the X direction, then just return, the user probably doesn't mean to inc/dec
    // this isn't perfect, events come in fast with small deltas and a part of the scroll may give a false indication
    // especially if the user is scrolling near 45deg
    if (Math.abs(event.deltaY) <= Math.abs(event.deltaX))
      return

    event.preventDefault()
    const increase = event.deltaY > 0 ? !rootContext.invertWheelChange.value : event.deltaY < 0 ? rootContext.invertWheelChange.value : undefined
    if (increase === true)
      rootContext.handleIncrease(1, 'wheel', event)
    else if (increase === false)
      rootContext.handleDecrease(1, 'wheel', event)
  }

  function handleBeforeInput(event: InputEvent) {
    if (event.isComposing)
      return
    // A collapsed deletion carries no data, so nextValue would repeat the current value; undo and redo read the same
    // Every deletion is skipped so they stay consistent, and applyInputValue reformats on blur
    if (event.inputType.startsWith('delete') || event.inputType.startsWith('history'))
      return
    const target = event.target as HTMLInputElement
    const nextValue
      = target.value.slice(0, target.selectionStart ?? undefined)
        + (event.data ?? '')
        + target.value.slice(target.selectionEnd ?? undefined)

    // validate
    if (!rootContext.validate(nextValue))
      event.preventDefault()
  }

  const inputValue = ref(rootContext.textValue.value)
  // While the user is editing, the model follows the typed text but must not reformat it.
  watch(() => rootContext.isEditing.value ? null : rootContext.textValue.value, (text) => {
    if (text !== null)
      inputValue.value = text
  }, { immediate: true })

  function handleInput(event: Event) {
    const text = (event.target as HTMLInputElement).value
    inputValue.value = text
    if (!(event as InputEvent).isComposing && !isComposing.value)
      rootContext.handleInputText(text, event)
  }

  function handleChange() {
    requestAnimationFrame(() => {
      inputValue.value = rootContext.textValue.value
    })
  }

  /**
   * Commits the typed text, then mirrors what `applyInputValue` showed into `inputValue`: the
   * bound `value` would otherwise keep the typed text after a cancelled or unchanged commit
   * (the model, and so `textValue`, did not move) and put it back on the next re-render.
   */
  function commitText(event: Event, reason: 'keyboard' | 'blur') {
    const text = ((event.target as HTMLInputElement | null)?.value ?? '') as string
    const applied = rootContext.applyInputValue(text, reason, event)
    const showEmpty = !text.length && (applied || rootContext.modelValue.value === undefined)
    inputValue.value = showEmpty ? '' : rootContext.textValue.value
  }

  function handleBlur(event: FocusEvent) {
    commitText(event, 'blur')
  }

  return createPartSurface<NumberFieldInputState>(
    () => ({
      'id': rootContext.id.value,
      'value': inputValue.value,
      'role': 'spinbutton',
      'type': 'text',
      'tabindex': '0',
      'inputmode': rootContext.inputMode.value,
      'disabled': rootContext.disabled.value ? '' : undefined,
      'readonly': rootContext.readonly.value ? '' : undefined,
      'autocomplete': 'off',
      'autocorrect': 'off',
      'spellcheck': 'false',
      'aria-roledescription': rootContext.t('numberFieldRoleDescription'),
      'aria-valuenow': rootContext.modelValue.value,
      'aria-valuemin': rootContext.min.value,
      'aria-valuemax': rootContext.max.value,
      'onKeydown': handleKeydown,
      'onWheel': handleWheel,
      'onBeforeinput': handleBeforeInput,
      'onInput': handleInput,
      'onChange': handleChange,
      'onBlur': handleBlur,
      'onCompositionstart': handleCompositionStart,
      'onCompositionend': handleCompositionEnd,
    }),
    () => ({ disabled: rootContext.disabled.value, readonly: rootContext.readonly.value }),
  )
}

/**
 * Increment/decrement button attrs, derived from the root context. Shared by the
 * `NumberFieldIncrement` / `NumberFieldDecrement` shells (which add the
 * press-and-hold activation) and `useNumberField()`'s button surfaces (which add
 * `onClick`). No handlers here.
 * @internal
 */
export function getNumberFieldButtonSurface(
  rootContext: NumberFieldRootContext,
  direction: 'increase' | 'decrease',
  options: { disabled?: MaybeRefOrGetter<boolean | undefined>, pressed?: MaybeRefOrGetter<boolean | undefined> } = {},
): PartSurface<NumberFieldButtonState> {
  // Plain reads of the root's cached state, not computeds.
  const isDisabled = () => isNumberFieldButtonDisabled(rootContext, direction, toValue(options.disabled))
  const isPressed = () => toValue(options.pressed) ?? false
  return createPartSurface<NumberFieldButtonState>(
    () => ({
      'tabindex': '-1',
      'aria-label': rootContext.t(direction === 'increase' ? 'numberFieldIncrement' : 'numberFieldDecrement'),
      'style': { userSelect: isPressed() ? 'none' : undefined },
      'disabled': isDisabled() ? '' : undefined,
      'onContextmenu': preventDefault,
    }),
    () => ({ disabled: isDisabled(), pressed: isPressed() }),
    buttonStateMapping,
  )
}

function preventDefault(event: Event) {
  event.preventDefault()
}

/** Root disabled/readonly, the part's own `disabled`, or no further step in that direction. @internal */
export function isNumberFieldButtonDisabled(rootContext: NumberFieldRootContext, direction: 'increase' | 'decrease', disabled?: boolean) {
  return Boolean(rootContext.disabled?.value || rootContext.readonly.value || disabled
    || (direction === 'increase' ? rootContext.isIncreaseDisabled.value : rootContext.isDecreaseDisabled.value))
}
