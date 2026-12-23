import type { ComponentInternalInstance, ComponentPublicInstance } from 'vue'
// reference: https://github.com/vuejs/rfcs/issues/258#issuecomment-1068697672
import { isClient } from '@vueuse/shared'
import { computed, getCurrentInstance, onUpdated, ref, triggerRef } from 'vue'
import { Primitive } from '@/Primitive'
import { resolveElement } from './resolveElement'

/**
 * Expose this component's props and a forwarded child's public values and root node.
 *
 * `$el` preserves Vue's native root node. For text and comment roots,
 * `currentElement` resolves the first element inside the forwarded child, or `undefined`.
 *
 * @returns An object with `forwardRef`, `currentRef`, and `currentElement`.
 */
export function useForwardExpose<T extends ComponentPublicInstance>() {
  const instance = getCurrentInstance()!

  const currentRef = ref<Element | T | null>()
  const currentElement = computed(() => resolveCurrentElement())

  // When using as-child with conditional rendering (v-if/v-else), the underlying
  // DOM element ($el) changes but currentRef (component instance) stays the same.
  // Since $el is not reactive, we sync currentElement after DOM updates.
  function syncCurrentElement() {
    followRoot((currentRef.value as T | null | undefined)?.$)
    if (currentElement.value !== resolveCurrentElement()) {
      triggerRef(currentRef)
    }
  }
  onUpdated(syncCurrentElement)

  // Such a swap only updates the component that renders the slot (the innermost `Primitive`), not
  // this one. So sync after an update of the forwarded component and of each component at its root.
  // The hooks live on those instances and go away with them. The set keeps it to one hook each.
  let followed: WeakSet<ComponentInternalInstance> | undefined
  function followRoot(component: ComponentInternalInstance | null | undefined) {
    for (; component; component = component.subTree?.component) {
      // Without as-child, a `Primitive` only gets a new root with new props, so when the component
      // that renders it updates. Most parts are just that and need no hook.
      if (component.type === Primitive && !component.props.asChild && component.props.as !== 'template')
        continue
      followed ??= new WeakSet()
      if (!followed.has(component)) {
        followed.add(component)
        onUpdated(syncCurrentElement, component)
      }
    }
  }

  function resolveCurrentElement() {
    return resolveElement(currentRef.value)
  }

  // Template refs are never set during SSR, so nothing reads `exposed` there.
  // Skip building it to save a getter per prop on every instance.
  if (!isClient) {
    return {
      forwardRef: (ref: Element | T | null) => { currentRef.value = ref },
      currentRef,
      currentElement,
    }
  }

  // Do give us credit if you reference our code :D
  // localExpose should only be assigned once else will create infinite loop
  const localExpose: Record<string, any> | null = Object.assign({}, instance.exposed)
  const ret: Record<string, any> = {}

  // retrieve props for current instance
  for (const key in instance.props) {
    Object.defineProperty(ret, key, {
      enumerable: true,
      configurable: true,
      get: () => instance.props[key],
    })
  }

  // retrieve default exposed value
  if (Object.keys(localExpose).length > 0) {
    for (const key in localExpose) {
      Object.defineProperty(ret, key, {
        enumerable: true,
        configurable: true,
        get: () => localExpose![key],
      })
    }
  }

  // Fall back to the root element when no ref is forwarded.
  Object.defineProperty(ret, '$el', {
    enumerable: true,
    configurable: true,
    get: () => {
      const ref = currentRef.value
      return ref ? (ref instanceof Element ? ref : ref.$el) : instance.vnode.el
    },
  })
  instance.exposed = ret

  // The component the exposed object was last merged for, and the exposed object it had then
  let mergedRef: T | undefined
  let mergedChildExposed: Record<string, any> | null | undefined
  // The keys that object had then: a child may add or remove a key of its exposed object in place
  let mergedChildKeys: string[] = []

  function hasMergedKeys(childExposed: Record<string, any> | null | undefined) {
    let count = 0
    for (const key in childExposed) {
      if (mergedChildKeys[count++] !== key)
        return false
    }
    return count === mergedChildKeys.length
  }

  /**
   * Set the forwarded ref and merge the child's exposed values.
   *
   * Null refs and wrapped refs without an element clear forwarded state and the
   * cached element so detached content can be collected.
   *
   * Vue calls a function ref on every patch of the node it sits on, so a call with the
   * component that is already forwarded, whose own exposed object has not been replaced and
   * still has the same keys, keeps the merged object instead of building it again.
   *
   * @param ref - The current DOM element, component instance, or null on removal.
   */
  function forwardRef(ref: Element | T | null) {
    // Vue calls this during the render of the owner. Reading `currentRef`, or the `$el` a child
    // part exposes, would make that render depend on it and run again after every sync.
    if (ref && ref === mergedRef && ref.$.exposed === mergedChildExposed && ref.$.vnode.el && hasMergedKeys(mergedChildExposed)) {
      currentRef.value = ref
      return
    }

    // A wrapped null element is still a ref clear.
    const isCleared = !ref || ('$el' in ref && !(ref.$ ? ref.$.vnode.el : ref.$el))
    currentRef.value = isCleared ? null : ref
    mergedRef = undefined
    mergedChildExposed = undefined
    mergedChildKeys = []

    if (isCleared) {
      instance.exposed = ret
      // Drop the cached element even if currentElement is no longer read.
      void currentElement.value
      return
    }

    // An element and a wrapped `$el` have no instance to follow
    followRoot((ref as T).$)

    // ref not is Element
    // and `useForwardExpose.test.ts > useForwardRef > should forward plain DOM element ref - 2` Passing in `$el`
    if (!(ref instanceof Element) && !Object.hasOwn(ref, '$el')) {
      // Retrieves the `exposed` data that has not been unwrapped by `vue` from `$.exposed`.
      const childExposed = ref.$.exposed
      // A child that exposes nothing (a `Primitive`) adds no key, so `ret` already is the merged object
      let merged = ret

      for (const key in childExposed) {
        mergedChildKeys.push(key)
        if (merged === ret)
          merged = Object.defineProperties({}, Object.getOwnPropertyDescriptors(ret))
        // Vue caches its expose proxy on first read, so a later `instance.exposed = ret` never
        // reaches it. Fall back to this component's own value when the forwarded child is gone.
        const own = Object.getOwnPropertyDescriptor(ret, key)
        Object.defineProperty(merged, key, {
          enumerable: true,
          configurable: true,
          get: () => {
            const forwarded = currentRef.value
            const forwardedExposed = forwarded instanceof Element ? undefined : forwarded?.$?.exposed
            return forwardedExposed && key in forwardedExposed ? forwardedExposed[key] : own?.get?.()
          },
        })
      }

      instance.exposed = merged
      mergedRef = ref
      mergedChildExposed = childExposed
    }
  }

  return { forwardRef, currentRef, currentElement }
}
