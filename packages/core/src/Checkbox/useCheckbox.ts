import type { ComputedRef, MaybeRefOrGetter, Ref } from 'vue'
import type { CheckboxGroupItem, CheckboxGroupRootContext } from './CheckboxGroupRoot.vue'
import type { CheckboxRootContext } from './CheckboxRoot.vue'
import type { CheckboxGroupChangeReason } from './useCheckboxGroup'
import type { CheckedState } from './utils'
import type { BaseChangeReason, ChangeEventDetails, LastChangeDetails, PartSurface, TriSelectionState, UseControllableStateOptions } from '@/shared'
import type { AcceptableValue } from '@/shared/types'
import { computed, toValue } from 'vue'
import { createPartSurface, isNullish, isValueEqualOrExist, selectionState, useControllableState } from '@/shared'
import { isEqual } from '@/shared/compare'
import { getParentCheckedValue, getParentState, getParentToggleValue, getParentUncheckedValue, isIndeterminate, toggleArrayValue } from './utils'

/** Why the checkbox value changed; carried as `details.reason` on every change (#2828). */
export type CheckboxChangeReason = 'trigger-press'

export type CheckboxState = { state: TriSelectionState, disabled: boolean }

export interface UseCheckboxProps<T = boolean> {
  /**
   * Controlled value. A getter/ref resolving to `undefined` is uncontrolled; a
   * writable `Ref` (with no `emit`/`onUpdate`) is written back ("ref-owned").
   */
  modelValue?: MaybeRefOrGetter<T | 'indeterminate' | null | undefined>
  /** Initial value when uncontrolled, default `falseValue`. */
  defaultValue?: T | 'indeterminate'
  /**
   * When `true`, the checkbox is disabled (a disabled `group` also disables it).
   * A checkbox blocked only by its group's `max` is not `disabled`; see `isMaxReached`.
   */
  disabled?: MaybeRefOrGetter<boolean | undefined>
  required?: MaybeRefOrGetter<boolean | undefined>
  /**
   * When `true` inside a group with `allValues`, the checkbox is the group's parent: it shows
   * the combined state of those values and checks or unchecks them all. Outside a group it is
   * a regular checkbox.
   */
  parent?: MaybeRefOrGetter<boolean | undefined>
  /** Form submission value and group membership token, default `'on'`. */
  value?: MaybeRefOrGetter<AcceptableValue | undefined>
  /** Value when checked, default `true`. */
  trueValue?: MaybeRefOrGetter<T>
  /** Value when unchecked, default `false`. */
  falseValue?: MaybeRefOrGetter<T>
  /** Component `emit`; receives `beforeUpdate:modelValue` then `update:modelValue`. */
  emit?: (event: any, ...args: any[]) => void
  /** Called before a change commits; `details.cancel()` vetoes it. */
  onBeforeUpdate?: (value: T | 'indeterminate', details: ChangeEventDetails<CheckboxChangeReason>) => void
  /** Called after a change commits. */
  onUpdate?: (value: T | 'indeterminate', details: ChangeEventDetails<CheckboxChangeReason>) => void
  /**
   * The enclosing `useCheckboxGroup()` context, if any. While the group holds a
   * non-nullish value the checkbox reads its checked state from membership of
   * `value` in the group and a press toggles that membership (through
   * `group.changeModelValue`) instead of the local model.
   */
  group?: CheckboxGroupRootContext | null
}

export interface UseCheckboxReturn<T = boolean> {
  /** The raw model: a controlled `null` / `undefined` passes through; `checked` / `checkedState` normalise it. */
  modelValue: ComputedRef<T | 'indeterminate' | null | undefined>
  /** `true` when `modelValue` equals `trueValue` (structural `isEqual`). */
  checked: ComputedRef<boolean>
  /** Group membership when grouped, else `'indeterminate'` or `checked`. */
  checkedState: ComputedRef<CheckedState>
  disabled: ComputedRef<boolean>
  /**
   * `true` while this unchecked checkbox cannot be added because its group has
   * reached `max`. It stays focusable and is exposed through `aria-disabled`
   * alone (no native `disabled`, no `data-disabled`), so it remains discoverable.
   */
  isMaxReached: ComputedRef<boolean>
  /** Press semantics: indeterminate → checked, otherwise flip; returns `false` when unchanged or cancelled. */
  toggle: (reason?: CheckboxChangeReason | BaseChangeReason, event?: Event) => boolean
  /** Set the checked state explicitly; returns `false` when unchanged or cancelled. */
  setChecked: (checked: CheckedState, reason?: CheckboxChangeReason | BaseChangeReason, event?: Event) => boolean
  /** Details of the last local change attempt; initially `{ reason: 'none' }`. Group-mode changes are recorded on the group. */
  lastChangeDetails: Readonly<Ref<LastChangeDetails<CheckboxChangeReason>>>
  isControlled: ComputedRef<boolean>
  root: PartSurface<CheckboxState>
  indicator: PartSurface<CheckboxState>
  context: CheckboxRootContext
}

function checkboxStateOf(context: CheckboxRootContext): CheckboxState {
  return { state: selectionState(context.state.value), disabled: context.disabled.value }
}

/**
 * Indicator surface derived from the root context — the single derivation shared
 * by `useCheckbox().indicator` and `CheckboxIndicator.vue` (recipe rule: one
 * derivation, two callers). State only: the `Presence` wrapper and the
 * `pointer-events` style stay in the SFC.
 */
export function getCheckboxIndicatorSurface(context: CheckboxRootContext): PartSurface<CheckboxState> {
  return createPartSurface<CheckboxState>(() => ({}), () => checkboxStateOf(context))
}

function groupAllValues(group: CheckboxGroupRootContext): AcceptableValue[] {
  return group.allValues.value ?? []
}

/**
 * The checkboxes a parent checkbox controls: the group's other checkboxes whose value is in
 * `allValues`.
 *
 * @internal
 */
export function controlledCheckboxes(group: CheckboxGroupRootContext): CheckboxGroupItem[] {
  const allValues = group.allValues.value
  if (!allValues)
    return []
  return [...group.items].filter(item => !item.isParent() && isValueEqualOrExist(allValues, item.value()))
}

// Disabled checkboxes keep their value when the parent checks or unchecks the others.
function disabledValueTest(group: CheckboxGroupRootContext): (value: AcceptableValue) => boolean {
  const disabledItems = controlledCheckboxes(group).filter(item => item.disabled())
  return value => disabledItems.some(item => isEqual(item.value(), value))
}

/** A press on a grouped checkbox reaches the group as an item press. */
function toGroupReason(reason: CheckboxChangeReason | BaseChangeReason): CheckboxGroupChangeReason | BaseChangeReason {
  return reason === 'trigger-press' ? 'item-press' : reason
}

type CheckboxModelOptions<T> = UseControllableStateOptions<T | 'indeterminate' | null | undefined, CheckboxChangeReason>

/**
 * Headless Checkbox logic. The `.vue` shell composes this; standalone consumers
 * can drive a checkbox entirely from JS, optionally inside a
 * `useCheckboxGroup()` via the `group` option. Keep this SSR-safe (no
 * `document` at call scope) and reactive — read props with `toValue`.
 *
 * @experimental Signatures may change in 3.x minors.
 * @lifecycle pure
 */
export function useCheckbox<T = boolean>(props: UseCheckboxProps<T> = {}): UseCheckboxReturn<T> {
  const group = props.group ?? null
  const trueValue = () => (props.trueValue !== undefined ? toValue(props.trueValue) : (true as unknown as T))
  const falseValue = () => (props.falseValue !== undefined ? toValue(props.falseValue) : (false as unknown as T))
  // `null` is a legitimate form value (`AcceptableValue`); only `undefined` falls back to `'on'`.
  const value = () => {
    const resolved = toValue(props.value)
    return resolved === undefined ? 'on' : resolved
  }

  const { state: modelValue, setState, lastChangeDetails, isControlled } = useControllableState<T | 'indeterminate' | null | undefined, CheckboxChangeReason>({
    // Passed as-is (not wrapped in a getter) so a writable `Ref` keeps ref-owned mode.
    prop: props.modelValue,
    defaultValue: () => props.defaultValue ?? falseValue(),
    name: 'modelValue',
    emit: props.emit,
    // Every internal write is `T | 'indeterminate'`, so the narrower callbacks are safe.
    onBeforeUpdate: props.onBeforeUpdate as CheckboxModelOptions<T>['onBeforeUpdate'],
    onUpdate: props.onUpdate as CheckboxModelOptions<T>['onUpdate'],
  })
  const disabled = computed(() => (group?.disabled.value || toValue(props.disabled)) ?? false)
  // A parent checkbox only means something inside a group. A getter: free for a regular checkbox.
  const isParent = () => !!group && !!toValue(props.parent)
  const checked = computed(() => isEqual(modelValue.value, trueValue()))
  // An unchecked checkbox can't be added once its group has reached `max`.
  const isMaxReached = computed(() => {
    const max = group?.max.value
    // A parent can always uncheck, and checks only up to `max`.
    if (isNullish(max) || isParent())
      return false
    const values = group!.modelValue.value ?? []
    return !isValueEqualOrExist(values, value()) && values.length >= max
  })

  const checkedState = computed<CheckedState>(() => {
    if (!isNullish(group?.modelValue.value)) {
      if (isParent())
        return getParentState(groupAllValues(group), group.modelValue.value)
      return isValueEqualOrExist(group.modelValue.value, value())
    }
    else {
      if (modelValue.value === 'indeterminate')
        return 'indeterminate'
      return checked.value
    }
  })

  function toggle(reason: CheckboxChangeReason | BaseChangeReason = 'imperative-action', event?: Event) {
    // Ported verbatim from CheckboxRoot.vue's `handleClick` — the disabled guard
    // sits on the click handler, not here. Group writes go through the group's
    // `changeModelValue` so its `beforeUpdate` can veto them.
    if (!isNullish(group?.modelValue.value)) {
      const next = isParent()
        ? getParentToggleValue(groupAllValues(group), group.modelValue.value, disabledValueTest(group), group.max.value)
        : toggleArrayValue(group.modelValue.value, value())
      return group.changeModelValue(next, toGroupReason(reason), event)
    }

    if (modelValue.value === 'indeterminate')
      return setState(trueValue(), reason, event)
    return setState(checked.value ? falseValue() : trueValue(), reason, event)
  }

  function setChecked(next: CheckedState, reason: CheckboxChangeReason | BaseChangeReason = 'imperative-action', event?: Event) {
    if (!isNullish(group?.modelValue.value) && isParent()) {
      // A parent is indeterminate only through its group; setting it checks or unchecks every
      // enabled value, and changes nothing when that leaves the model as it is.
      if (next === 'indeterminate')
        return false
      const selected = group.modelValue.value
      const target = next
        ? getParentCheckedValue(groupAllValues(group), selected, disabledValueTest(group), group.max.value)
        : getParentUncheckedValue(groupAllValues(group), selected, disabledValueTest(group))
      if (target.length === selected.length)
        return false
      return group.changeModelValue(target, toGroupReason(reason), event)
    }
    if (!isNullish(group?.modelValue.value)) {
      // A group has no indeterminate member; only a membership change is a change.
      if (next === 'indeterminate' || isValueEqualOrExist(group.modelValue.value, value()) === next)
        return false
      return group.changeModelValue(toggleArrayValue(group.modelValue.value, value()), toGroupReason(reason), event)
    }
    return setState(next === 'indeterminate' ? 'indeterminate' : next ? trueValue() : falseValue(), reason, event)
  }

  function onKeydown(event: KeyboardEvent) {
    // Ported verbatim from CheckboxRoot.vue's `@keydown.enter.prevent`:
    // according to WAI ARIA, Checkboxes don't activate on enter keypress.
    if (event.key === 'Enter')
      event.preventDefault()
  }

  const context: CheckboxRootContext = {
    disabled,
    state: checkedState,
  }

  const root = createPartSurface<CheckboxState>(
    () => ({
      'role': 'checkbox',
      'aria-checked': isIndeterminate(checkedState.value) ? 'mixed' : checkedState.value,
      // Pass-through (not `|| undefined`) to match CheckboxRoot's `:aria-required`
      // exactly: undefined omits, `false` renders "false".
      'aria-required': toValue(props.required),
      'aria-disabled': disabled.value || isMaxReached.value ? 'true' : undefined,
      // Boolean pass-through, like CheckboxRoot's `:disabled="disabled"`.
      'disabled': disabled.value,
      // Guarded here (not in `toggle`): a native `disabled` button never fires
      // the click, but an `asChild` non-native element does, and so does a
      // checkbox that is only blocked by the group's `max`.
      'onClick': (event: MouseEvent) => {
        if (disabled.value || isMaxReached.value)
          return
        toggle('trigger-press', event)
      },
      'onKeydown': onKeydown,
    }),
    () => checkboxStateOf(context),
  )
  const indicator = getCheckboxIndicatorSurface(context)

  return { modelValue, checked, checkedState, disabled, isMaxReached, toggle, setChecked, lastChangeDetails, isControlled, root, indicator, context }
}
