import type { ComputedRef, MaybeRefOrGetter, Ref } from 'vue'
import type { StepperItemContext, StepperState } from './StepperItem.vue'
import type { StepperRootContext } from './StepperRoot.vue'
import type { BaseChangeReason, ChangeEventDetails, LastChangeDetails, PartSurface } from '@/shared'
import type { Translate } from '@/shared/translations'
import type { DataOrientation, Direction } from '@/shared/types'
import { computed, getCurrentScope, nextTick, onScopeDispose, ref, shallowRef, toValue, watch } from 'vue'
import { createPartSurface, getActiveElement, getterRef, useArrowNavigation, useControllableState, useKbd } from '@/shared'
import { messagesTranslate, stepperMessages } from '@/shared/translations'
import { resolveDirection } from '@/shared/useDirection'

/**
 * Why the step changed; carried as `details.reason` on every change (#2828).
 *
 * - `'trigger-press'`: a `StepperTrigger` was pressed (mousedown) or clicked.
 * - `'trigger-keydown'`: Enter or Space on a `StepperTrigger`.
 * - `'next-step'` / `'prev-step'`: the root's `nextStep()` / `prevStep()`
 *   (slot props and template ref).
 *
 * `goToStep(step)` reports `'imperative-action'`.
 */
export type StepperChangeReason = 'trigger-press' | 'trigger-keydown' | 'next-step' | 'prev-step'

/** Semantic state of the root (`data-linear`, `data-orientation`). */
export type StepperRootState = { linear: boolean, orientation: DataOrientation }
/** Semantic state of an item or trigger (`data-state`, `data-disabled`, `data-orientation`). */
export type StepperItemState = { state: StepperState, disabled: boolean, orientation: DataOrientation }

/** Standalone `useStepper()` calls without a `baseId` draw `reka-stepper-<n>` from here. */
let stepperCount = 0

export interface StepperItemContextOptions {
  step: MaybeRefOrGetter<number>
  disabled?: MaybeRefOrGetter<boolean | undefined>
  completed?: MaybeRefOrGetter<boolean | undefined>
  /** Read on every access, so a getter keeps the id in step with a reactive `step`. */
  titleId: MaybeRefOrGetter<string>
  descriptionId: MaybeRefOrGetter<string>
}

/**
 * The per-item context (state, focusability, ids), derived purely from the
 * root context. `StepperItem` provides it; `useStepper().getItem` builds the
 * same object for standalone use.
 */
export function getStepperItemContext(context: StepperRootContext, options: StepperItemContextOptions): StepperItemContext {
  const step = computed(() => toValue(options.step))
  const disabled = computed(() => toValue(options.disabled) ?? false)
  const completed = computed(() => toValue(options.completed) ?? false)

  const state = computed<StepperState>(() => {
    if (completed.value)
      return 'completed'
    if (context.modelValue.value === step.value)
      return 'current'
    if (context.modelValue.value! > step.value)
      return 'completed'
    return 'upcoming'
  })

  const isFocusable = computed(() => {
    if (disabled.value)
      return false
    if (context.linear.value)
      return step.value <= context.modelValue.value! || step.value === context.modelValue.value! + 1
    return true
  })

  // A getter ref: its two readers track the step and the model directly.
  const isCurrent = getterRef(() => context.modelValue.value === step.value)

  return {
    get titleId() {
      return toValue(options.titleId)
    },
    get descriptionId() {
      return toValue(options.descriptionId)
    },
    step,
    state,
    isCurrent,
    disabled,
    isFocusable,
    parts: shallowRef(0),
  }
}

function itemState(context: StepperRootContext, item: StepperItemContext): StepperItemState {
  return {
    state: item.state.value,
    disabled: item.disabled.value || !item.isFocusable.value,
    orientation: context.orientation.value,
  }
}

/**
 * `StepperItemContext.parts` flags. Until the trigger has mounted (`TRIGGER_MOUNTED`), which
 * parts are rendered is unknown: the title and description usually come after the trigger. The
 * server render and the first client render reference both ids so that the server HTML names the
 * trigger and hydration matches it; an id without an element is ignored.
 *
 * @internal
 */
export const STEPPER_PARTS = { TITLE: 1, DESCRIPTION: 2, TRIGGER_MOUNTED: 4 } as const

/**
 * The `StepperItem` surface: the `'' | undefined` `disabled` shape, and `aria-current` for an item
 * without a trigger. With a trigger, the current step is marked there, on the control, once.
 */
export function getStepperItemSurface(context: StepperRootContext, item: StepperItemContext): PartSurface<StepperItemState> {
  return createPartSurface<StepperItemState>(
    () => ({
      'aria-current': item.isCurrent.value && !(item.parts.value & STEPPER_PARTS.TRIGGER_MOUNTED) ? 'step' : undefined,
      'disabled': item.disabled.value || !item.isFocusable.value ? '' : undefined,
      // A container, not a control: its trigger carries the disabled state, so `Primitive`
      // must not add `aria-disabled` for the `disabled` attribute above.
      'aria-disabled': null,
    }),
    () => itemState(context, item),
  )
}

/**
 * The registered triggers in page order. They register in mount order, which differs once a
 * step is added between others.
 *
 * @internal
 */
export function getOrderedStepperItems(context: Pick<StepperRootContext, 'totalStepperItems'>): HTMLElement[] {
  return [...context.totalStepperItems.value]
    .sort((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)
}

/**
 * The `StepperTrigger` surface: roving `tabindex`, title/description wiring,
 * and the mousedown/click/keydown handlers.
 * Registration in `totalStepperItems` stays with the caller (the SFC does it
 * on mount), since arrow navigation walks the registered elements. Also set
 * `context.itemDisabled.set(el, () => item.disabled.value)` so `goToStep`
 * reads the item's current state instead of the last-rendered attribute.
 */
/**
 * Reports a rendered part (`StepperTitle` / `StepperDescription`) to its item from setup until
 * its scope is disposed.
 *
 * @internal
 * @lifecycle setup
 */
export function useStepperPart(item: StepperItemContext, flag: number) {
  item.parts.value |= flag
  onScopeDispose(() => {
    item.parts.value &= ~flag
  })
}

export interface StepperTriggerNaming {
  /** The trigger's fallthrough attributes: a consumer `aria-label` or `aria-labelledby` names it. */
  attrs: Readonly<Record<string, unknown>>
}

/**
 * The trigger's `aria-labelledby` and `aria-describedby`: named by its title and description so the
 * accessible name matches the visible content, referencing only the parts that are rendered, and
 * leaving the name to a consumer `aria-label` or `aria-labelledby`.
 */
function getTriggerNaming(item: StepperItemContext, naming: StepperTriggerNaming | undefined) {
  const hasConsumerName = !!naming && !!(naming.attrs['aria-label'] || naming.attrs['aria-labelledby'])
  const parts = item.parts.value
  const isMounted = !!naming && !!(parts & STEPPER_PARTS.TRIGGER_MOUNTED)
  const hasTitle = !isMounted || !!(parts & STEPPER_PARTS.TITLE)
  const hasDescription = !isMounted || !!(parts & STEPPER_PARTS.DESCRIPTION)
  if (hasConsumerName) {
    // The description is already part of the name when the trigger names itself by it.
    return {
      'aria-labelledby': undefined,
      'aria-describedby': hasDescription ? item.descriptionId : undefined,
    }
  }
  const ids = [
    hasTitle ? item.titleId : undefined,
    hasDescription ? item.descriptionId : undefined,
  ].filter(Boolean)
  return { 'aria-labelledby': ids.length ? ids.join(' ') : undefined, 'aria-describedby': undefined }
}

export function getStepperTriggerSurface(context: StepperRootContext, item: StepperItemContext, naming?: StepperTriggerNaming): PartSurface<StepperItemState> {
  const kbd = useKbd()

  // A press activates the step on mousedown, so the click that ends it does nothing. A press
  // can also end elsewhere without clicking the trigger: forget it when the next press starts,
  // so a click forwarded by a label can activate the trigger.
  let pressDocument: Document | undefined
  function clearPress() {
    pressDocument?.removeEventListener('mousedown', clearPress, true)
    pressDocument = undefined
  }
  if (getCurrentScope())
    onScopeDispose(clearPress)

  // `@mousedown.left`
  function onMousedown(event: MouseEvent) {
    if (event.button !== 0)
      return
    clearPress()
    pressDocument = (event.currentTarget as HTMLElement | null)?.ownerDocument
    pressDocument?.addEventListener('mousedown', clearPress, true)
    // prevent focus to avoid accidental activation
    if (event.ctrlKey || !item.isFocusable.value)
      event.preventDefault()
    else
      context.changeModelValue(item.step.value, 'trigger-press', event)
  }

  // `@click.left`
  function onClick(event: MouseEvent) {
    if (event.button !== 0)
      return
    const endsPress = !!pressDocument && event.detail > 0
    clearPress()
    if (!endsPress && !event.ctrlKey && item.isFocusable.value)
      context.changeModelValue(item.step.value, 'trigger-press', event)
  }

  // `@keydown.enter.space.left.right.up.down`
  const HANDLED_KEYS = [kbd.ENTER, kbd.SPACE, kbd.ARROW_LEFT, kbd.ARROW_RIGHT, kbd.ARROW_UP, kbd.ARROW_DOWN]
  function onKeydown(event: KeyboardEvent) {
    if (!HANDLED_KEYS.includes(event.key))
      return
    event.preventDefault()

    if (!item.isFocusable.value)
      return

    if ((event.key === kbd.ENTER || event.key === kbd.SPACE) && !event.ctrlKey && !event.shiftKey)
      context.changeModelValue(item.step.value, 'trigger-keydown', event)

    if ([kbd.ARROW_LEFT, kbd.ARROW_RIGHT, kbd.ARROW_UP, kbd.ARROW_DOWN].includes(event.key)) {
      useArrowNavigation(event, getActiveElement() as HTMLElement, undefined, {
        itemsArray: getOrderedStepperItems(context),
        focus: true,
        loop: false,
        arrowKeyOptions: context.orientation.value,
        dir: context.dir.value,
      })
    }
  }

  return createPartSurface<StepperItemState>(
    () => ({
      'disabled': item.disabled.value || !item.isFocusable.value ? '' : undefined,
      'tabindex': item.isFocusable.value ? 0 : -1,
      'aria-current': item.isCurrent.value ? 'step' : undefined,
      ...getTriggerNaming(item, naming),
      onMousedown,
      onClick,
      onKeydown,
    }),
    () => itemState(context, item),
  )
}

/** The `StepperTitle` surface (its id). */
export function getStepperTitleSurface(item: StepperItemContext): PartSurface<Record<string, never>> {
  return createPartSurface<Record<string, never>>(() => ({ id: item.titleId }), () => ({}))
}

/** The `StepperDescription` surface (its id). */
export function getStepperDescriptionSurface(item: StepperItemContext): PartSurface<Record<string, never>> {
  return createPartSurface<Record<string, never>>(() => ({ id: item.descriptionId }), () => ({}))
}

export interface UseStepperProps {
  /**
   * Controlled step. A getter/ref resolving to `undefined` is uncontrolled;
   * a writable `Ref` (with no `emit`/`onUpdate`) is written back ("ref-owned").
   */
  modelValue?: MaybeRefOrGetter<number | undefined>
  /** Initial step when uncontrolled. @defaultValue `1` */
  defaultValue?: number
  /** @defaultValue `'horizontal'` */
  orientation?: MaybeRefOrGetter<DataOrientation | undefined>
  /** Reading direction. Falls back to the nearest `ConfigProvider`, then `'ltr'`. */
  dir?: MaybeRefOrGetter<Direction | undefined>
  /** Whether the steps must be completed in order. @defaultValue `true` */
  linear?: MaybeRefOrGetter<boolean | undefined>
  /**
   * Base id the standalone item title/description ids derive from. Defaults to
   * `reka-stepper-<n>` from a per-call counter, which is NOT stable across
   * server and client: SSR consumers must pass a stable `baseId`.
   */
  baseId?: string
  /** Looks up the built-in labels; `StepperRoot` passes the `ConfigProvider` one. @defaultValue the English labels */
  translate?: Translate
  /** Component `emit`; receives `beforeUpdate:modelValue` then `update:modelValue`. */
  emit?: (event: any, ...args: any[]) => void
  /** Called before a change commits; `details.cancel()` vetoes it. */
  onBeforeUpdate?: (value: number | undefined, details: ChangeEventDetails<StepperChangeReason>) => void
  /** Called after a change commits. */
  onUpdate?: (value: number | undefined, details: ChangeEventDetails<StepperChangeReason>) => void
}

/** Everything a standalone consumer binds for one step. */
export interface StepperItemParts {
  context: StepperItemContext
  item: PartSurface<StepperItemState>
  trigger: PartSurface<StepperItemState>
  title: PartSurface<Record<string, never>>
  description: PartSurface<Record<string, never>>
}

export interface UseStepperReturn {
  modelValue: ComputedRef<number | undefined>
  totalSteps: ComputedRef<number>
  isFirstStep: ComputedRef<boolean>
  isLastStep: ComputedRef<boolean>
  isNextDisabled: ComputedRef<boolean>
  isPrevDisabled: ComputedRef<boolean>
  /** Go to a step, honouring `linear` and the step count. Returns `false` when blocked, unchanged or cancelled. */
  goToStep: (step: number, reason?: StepperChangeReason | BaseChangeReason, event?: Event) => boolean
  nextStep: () => boolean
  prevStep: () => boolean
  hasNext: () => boolean
  hasPrev: () => boolean
  lastChangeDetails: Readonly<Ref<LastChangeDetails<StepperChangeReason>>>
  isControlled: ComputedRef<boolean>
  /** The `role="group"` root surface. */
  root: PartSurface<StepperRootState>
  /**
   * The item/trigger/title/description surfaces of one step. Bind
   * `trigger.attrs` on an element and add it to `context.totalStepperItems`
   * (in DOM order) for arrow navigation and the step count. Also call
   * `context.itemDisabled.set(el, () => parts.context.disabled.value)` so
   * `goToStep` reads the item's current disabled state; without it, a linear
   * stepper falls back to the rendered `disabled` attribute, which lags a
   * render, so a second synchronous `nextStep()` can return `false`. When the
   * triggers are not added in step order, also call
   * `context.stepperItemValues.set(el, parts.context.step)`: a trigger without
   * a registered step stands for its position in `context.totalStepperItems`.
   */
  getItem: (step: MaybeRefOrGetter<number>, options?: { disabled?: MaybeRefOrGetter<boolean | undefined>, completed?: MaybeRefOrGetter<boolean | undefined> }) => StepperItemParts
  context: StepperRootContext
}

/**
 * Headless Stepper logic. The `.vue` shells compose this; a standalone
 * consumer gets the step model, `linear` gating, per-step state and the
 * trigger keyboard handling, but must register each trigger element in
 * `context.totalStepperItems` itself (the `StepperTrigger` SFC does it on mount).
 *
 * Owns the watchers that track the next/previous trigger's disabled state,
 * so call it inside `setup()` (or an effect scope you dispose).
 *
 * @experimental Signatures may change in 3.x minors.
 * @lifecycle setup
 */
export function useStepper(props: UseStepperProps = {}): UseStepperReturn {
  const baseId = props.baseId ?? `reka-stepper-${++stepperCount}`
  const orientation = computed<DataOrientation>(() => toValue(props.orientation) ?? 'horizontal')
  const dir = resolveDirection(props.dir)
  const linear = computed(() => toValue(props.linear) ?? true)

  const { state: modelValue, setState, lastChangeDetails, isControlled } = useControllableState<number | undefined, StepperChangeReason>({
    prop: props.modelValue,
    defaultValue: props.defaultValue ?? 1,
    name: 'modelValue',
    emit: props.emit,
    onBeforeUpdate: props.onBeforeUpdate,
    onUpdate: props.onUpdate,
  })

  const totalStepperItems = ref<Set<HTMLElement>>(new Set())
  const totalStepperItemsArray = computed(() => Array.from(totalStepperItems.value))
  const itemDisabled = new WeakMap<HTMLElement, () => boolean>()
  const stepperItemValues = new Map<HTMLElement, Readonly<Ref<number>>>()
  const t = props.translate ?? messagesTranslate(stepperMessages)

  const isFirstStep = computed(() => modelValue.value === 1)
  const isLastStep = computed(() => modelValue.value === totalStepperItemsArray.value.length)
  const totalSteps = computed(() => totalStepperItems.value.size)

  function changeModelValue(value: number, reason: StepperChangeReason | BaseChangeReason = 'imperative-action', event?: Event) {
    return setState(value, reason, event)
  }

  // Triggers register in mount order, which can differ from their step order, so a step is
  // looked up by its value. A trigger registered without one stands for its position.
  function findStepperItem(step: number) {
    return totalStepperItemsArray.value.find((element, index) => (stepperItemValues.get(element)?.value ?? index + 1) === step)
  }

  // The item's own state where the trigger registered it, else its rendered attribute.
  function isItemDisabled(element: HTMLElement) {
    const registered = itemDisabled.get(element)
    return registered ? registered() : element.hasAttribute('disabled')
  }

  function goToStep(step: number, reason: StepperChangeReason | BaseChangeReason = 'imperative-action', event?: Event) {
    if (step > totalSteps.value)
      return false

    if (step < 1)
      return false

    // Block a step whose item is disabled. This reads the item's own state at
    // call time, not the trigger's `disabled` attribute: that attribute also
    // encodes linear reachability and only updates on the next render, so two
    // synchronous `nextStep()` calls would read it stale.
    const target = findStepperItem(step)
    if (target && isItemDisabled(target))
      return false

    if (linear.value) {
      if (step > (modelValue.value ?? 1) + 1)
        return false
    }

    return changeModelValue(step, reason, event)
  }

  function nextStep() {
    return goToStep((modelValue.value ?? 1) + 1, 'next-step')
  }

  function prevStep() {
    return goToStep((modelValue.value ?? 1) - 1, 'prev-step')
  }

  function hasNext() {
    return (modelValue.value ?? 1) < totalSteps.value
  }

  function hasPrev() {
    return (modelValue.value ?? 1) > 1
  }

  // Read by `isStepDisabled` for a trigger that has not registered its disabled state:
  // its `disabled` attribute is only up to date after the render that follows a change.
  const renderedTick = ref(0)
  function afterRender() {
    nextTick(() => {
      renderedTick.value++
    })
  }
  watch(modelValue, afterRender)
  watch(totalStepperItemsArray, afterRender)

  // A step without a registered trigger cannot be navigated to, so it counts as disabled.
  function isStepDisabled(step: number) {
    const target = findStepperItem(step)
    if (!target)
      return true
    if (!itemDisabled.has(target))
      void renderedTick.value
    return isItemDisabled(target)
  }

  const isNextDisabled = computed(() => isStepDisabled((modelValue.value ?? 1) + 1))
  const isPrevDisabled = computed(() => isStepDisabled((modelValue.value ?? 1) - 1))

  const context: StepperRootContext = {
    modelValue,
    changeModelValue,
    orientation: orientation as Ref<DataOrientation>,
    dir: dir as Ref<Direction>,
    linear: linear as Ref<boolean>,
    totalStepperItems,
    itemDisabled,
    stepperItemValues,
  }

  const root = createPartSurface<StepperRootState>(
    () => ({ 'role': 'group', 'aria-label': t('stepperLabel') }),
    () => ({ linear: linear.value, orientation: orientation.value }),
  )

  function getItem(step: MaybeRefOrGetter<number>, options: { disabled?: MaybeRefOrGetter<boolean | undefined>, completed?: MaybeRefOrGetter<boolean | undefined> } = {}): StepperItemParts {
    const itemContext = getStepperItemContext(context, {
      step,
      disabled: options.disabled,
      completed: options.completed,
      titleId: () => `${baseId}-item-${toValue(step)}-title`,
      descriptionId: () => `${baseId}-item-${toValue(step)}-description`,
    })
    return {
      context: itemContext,
      item: getStepperItemSurface(context, itemContext),
      trigger: getStepperTriggerSurface(context, itemContext),
      title: getStepperTitleSurface(itemContext),
      description: getStepperDescriptionSurface(itemContext),
    }
  }

  return {
    modelValue,
    totalSteps,
    isFirstStep,
    isLastStep,
    isNextDisabled,
    isPrevDisabled,
    goToStep,
    nextStep,
    prevStep,
    hasNext,
    hasPrev,
    lastChangeDetails,
    isControlled,
    root,
    getItem,
    context,
  }
}
