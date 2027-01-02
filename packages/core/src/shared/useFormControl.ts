import type { MaybeElementRef } from '@vueuse/core'
import type { ComputedRef, EffectScope, Ref } from 'vue'
import type { FormOwnerProps } from './formReset'
import { unrefElement } from '@vueuse/core'
import { computed, getCurrentScope, toValue } from 'vue'

/**
 * Whether a control sits in a form: the readonly ref `useFormControl` returns. Its
 * computed is created on the first read, since a control without a `name` never reads
 * it (templates test `name` first).
 */
class FormControlRef {
  // Ref markers as prototype getters: no per-instance slots.
  get __v_isRef(): true { return true }
  get __v_isReadonly(): true { return true }
  private c: ComputedRef<boolean> | undefined = undefined
  // The component's scope, so a computed created after setup still stops on unmount.
  private readonly scope: EffectScope | undefined = getCurrentScope()

  constructor(private readonly el: MaybeElementRef, private readonly props: FormOwnerProps | undefined) {}

  get value(): boolean {
    // `run` returns nothing once the scope has stopped: a read after unmount.
    return (this.c ??= this.scope?.run(() => this.create()) ?? this.create()).value
  }

  private create(): ComputedRef<boolean> {
    const { el, props } = this
    // We set this to true by default so that events bubble to forms without JS (SSR)
    return computed(() => {
      // The `form` prop associates the hidden input itself, wherever the control is.
      if (props?.form || !toValue(el))
        return true
      const element = unrefElement(el) as (HTMLElement & { form?: HTMLFormElement | null }) | null | undefined
      // `form`: a control associated with a form it is not inside (`form="id"` on a
      // form-associated custom element, see `reka-ui/elements`).
      return Boolean(element?.closest('form') || element?.form)
    })
  }
}

/**
 * The `form` attribute of a control's visible input, from its root's `form` prop. No key
 * when unset: merged into an input that has one (`as-child`), it would clear it.
 */
export function formAttrs(form: Readonly<Ref<string | undefined>> | undefined): { form?: string } {
  return form?.value ? { form: form.value } : {}
}

/** `props`: the control's props, read for its `form`. */
export function useFormControl(el: MaybeElementRef, props?: FormOwnerProps): Readonly<Ref<boolean>> {
  return new FormControlRef(el, props) as unknown as Readonly<Ref<boolean>>
}
