import type { Ref } from 'vue'
import { useVModel } from '@vueuse/core'
import { computed, toRaw, watch } from 'vue'

/**
 * A root's `modelValue` as a writable ref: the parent's value when there is one, the root's own
 * state otherwise.
 *
 * A root that mounts with a value is controlled, also after the parent resets that value to
 * `undefined`. A root that mounts without one keeps its own state and emits from it, as before,
 * and shows the parent's `modelValue` whenever the parent holds one: an update the parent refuses
 * then doesn't change what the root shows, and the next request emits again.
 */
export function useControllableModel<T>(
  props: { modelValue?: unknown },
  emit: (name: 'update:modelValue', ...args: any[]) => void,
  defaultValue: unknown,
): Ref<T> {
  const startsControlled = props.modelValue !== undefined
  let takingBack = false
  const model = useVModel(props, 'modelValue', emit, {
    defaultValue,
    passive: !startsControlled as false,
    shouldEmit: () => !takingBack,
  }) as Ref<T>
  if (startsControlled)
    return model

  // After the flush that emitted a change, the parent has re-rendered if it took it. A change it
  // didn't take is taken back, without an emit, so the same request can be made and emitted again.
  watch(model, (value) => {
    takingBack = false
    if (props.modelValue !== undefined && toRaw(value) !== toRaw(props.modelValue)) {
      takingBack = true
      model.value = props.modelValue as T
    }
  }, { flush: 'post' })

  return computed({
    get: () => props.modelValue !== undefined ? props.modelValue as T : model.value,
    set: value => model.value = value,
  })
}
