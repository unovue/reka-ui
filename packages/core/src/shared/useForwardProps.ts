import type { MaybeRefOrGetter, ShallowRef } from 'vue'
import { camelize, computed, getCurrentInstance, onBeforeUpdate, shallowRef, toRef } from 'vue'

interface PropOptions {
  type?: any
  required?: boolean
  default?: any
}

/**
 * Vue coerces optional boolean props (e.g. `foo?: boolean`) to non-optional (`foo: boolean`)
 * in the `defineProps` return type. Since `useForwardProps` only returns props that were
 * explicitly assigned, boolean-typed props should remain optional in the return type.
 */
export type WithOptionalBooleans<T> = {
  [K in keyof T as [T[K]] extends [boolean] ? K : never]?: T[K]
} & {
  [K in keyof T as [T[K]] extends [boolean] ? never : K]: T[K]
}

/**
 * The `useForwardProps` function in TypeScript takes in a set of props and returns a computed value
 * that combines default props with assigned props from the current instance.
 * @param {T} props - The `props` parameter is an object that represents the props passed to a
 * component.
 * @returns computed value that combines the default props, preserved props, and assigned props.
 */
export function useForwardProps<T extends Record<string, any>>(props: MaybeRefOrGetter<T>) {
  const vm = getCurrentInstance()
  // Default value for declared props
  const defaultProps = Object.keys(vm?.type.props ?? {}).reduce((prev, curr) => {
    const defaultValue = (vm?.type.props[curr] as PropOptions).default
    if (defaultValue !== undefined)
      prev[curr as keyof T] = defaultValue
    return prev
  }, {} as T)

  // `vnode.props` is not reactive, and the computed only tracks the keys it read. A key the parent
  // stops passing (a chained forward drops `undefined`) is no longer tracked, so its return would
  // go unnoticed. Re-run the computed whenever the set of assigned keys changes.
  const assignedKeys: string[] = []
  let version: ShallowRef<number> | undefined
  if (vm) {
    const counter = version = shallowRef(0)
    // Runs after the new vnode and props are in place, before render, with recursion disabled.
    onBeforeUpdate(() => {
      let i = 0
      for (const raw in vm.vnode.props) {
        if (assignedKeys[i++] !== raw) {
          counter.value++
          return
        }
      }
      if (i !== assignedKeys.length)
        counter.value++
    })
  }

  const refProps = toRef(props)
  return computed(() => {
    version?.value // tracked so a change of assigned keys re-runs this
    const preservedProps = {} as T
    const assignedProps = vm?.vnode.props ?? {}

    assignedKeys.length = 0
    Object.keys(assignedProps).forEach((key) => {
      assignedKeys.push(key)
      preservedProps[camelize(key) as keyof T] = assignedProps[key]
    })

    // Only return value from the props parameter
    return Object.keys({ ...defaultProps, ...preservedProps }).reduce((prev, curr) => {
      if (refProps.value[curr] !== undefined)
        (prev as Record<string, any>)[curr] = refProps.value[curr]
      return prev
    }, {} as WithOptionalBooleans<T>)
  })
}
