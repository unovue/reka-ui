import type { Ref } from 'vue'
import type { AcceptableValue, SingleOrMultipleProps } from './types'
import { isEqual } from 'ohash'
import { computed, ref, watch } from 'vue'
import { isValueEqualOrExist } from './isValueEqualOrExist'

/**
 * Validates the props and it makes sure that the types are coherent with each other
 *
 * 1. If type, defaultValue, and modelValue are all undefined, throw an error.
 * 2. If modelValue and defaultValue are defined and not of the same type, throw an error.
 * 3. If type is defined:
 *    a. If type is 'single' and either modelValue or defaultValue is an array, log an error and return 'multiple'.
 *    b. If type is 'multiple' and neither modelValue nor defaultValue is an array, log an error and return 'single'.
 * 4. Return 'multiple' if modelValue is an array, else return 'single'.
 */
function validateProps({ type, defaultValue, modelValue }: SingleOrMultipleProps) {
  const value = modelValue || defaultValue
  const canTypeBeInferred = modelValue !== undefined || defaultValue !== undefined

  if (canTypeBeInferred)
    return Array.isArray(value) ? 'multiple' : 'single'
  else
    return type ?? 'single' // always fallback to `single`
}

function getDefaultType({ type, defaultValue, modelValue }: SingleOrMultipleProps) {
  if (type)
    return type

  return validateProps({ type, defaultValue, modelValue })
}

function getDefaultValue({ type, defaultValue }: SingleOrMultipleProps) {
  if (defaultValue !== undefined)
    return defaultValue

  return (type === 'single') ? undefined : []
}

export function useSingleOrMultipleValue<P extends SingleOrMultipleProps, Name extends string>(
  props: P,
  emits: (name: Name, ...args: any[]) => void,
) {
  const type = computed(() => getDefaultType(props))
  // A root that mounts without a value keeps its own state, and follows the parent's `modelValue`
  // whenever there is one, so an update the parent refuses doesn't change the UI. A root that
  // mounts with a value stays controlled, also when the parent resets that value to `undefined`.
  const startsControlled = props.modelValue !== undefined
  const internal = ref(startsControlled ? props.modelValue : getDefaultValue(props))
  watch(() => props.modelValue, v => internal.value = v)
  // A value mutated in place still emits. A replaced value has been emitted by the setter.
  if (!startsControlled) {
    watch(internal, (v, previous) => {
      if (v === previous)
        emits('update:modelValue' as Name, v)
    }, { deep: true })
  }
  const modelValue = computed({
    get: () => (startsControlled || props.modelValue !== undefined) ? props.modelValue : internal.value,
    set: (v) => {
      internal.value = v
      emits('update:modelValue' as Name, v)
    },
  }) as Ref<AcceptableValue | AcceptableValue[] | undefined>

  function changeModelValue(value: AcceptableValue) {
    if (type.value === 'single') {
      modelValue.value = isEqual(value, modelValue.value) ? undefined : value
    }
    else {
      const modelValueArray = Array.isArray(modelValue.value) ? [...(modelValue.value as AcceptableValue[] || [])] : [modelValue.value].filter(Boolean)
      if (isValueEqualOrExist(modelValueArray, value)) {
        const index = modelValueArray.findIndex(i => isEqual(i, value))
        modelValueArray.splice(index, 1)
      }
      else {
        modelValueArray.push(value)
      }
      modelValue.value = modelValueArray
    }
  }

  const isSingle = computed(() => type.value === 'single')

  return {
    modelValue,
    changeModelValue,
    isSingle,
  }
}
