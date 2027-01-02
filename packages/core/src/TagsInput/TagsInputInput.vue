<script lang="ts">
import type { PrimitiveProps } from '@/Primitive'
import { ariaDisabledAttr, isPlainTag, useForwardElement } from '@/shared'

export interface TagsInputInputProps extends PrimitiveProps {
  /** The placeholder character to use for empty tags input. */
  placeholder?: string
  /** Focus on element when mounted. */
  autoFocus?: boolean
  /** Maximum number of character allowed. */
  maxLength?: number
}
</script>

<script setup lang="ts">
import { mergeProps, onBeforeUnmount, onMounted, onUpdated, watch } from 'vue'
import { renderAsEmpty, rendersChildren } from '@/Primitive/renderAs'
import { formAttrs } from '@/shared/useFormControl'
import { injectTagsInputFieldContext, injectTagsInputRootContext } from './TagsInputRoot.vue'
import { createTagsInputInputSurface } from './useTagsInput'

// `$attrs` are merged in the render (as the fall-through did) so the Field's
// aria ids can be merged with the consumer's.
defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<TagsInputInputProps>(), {
  as: 'input',
})

const context = injectTagsInputRootContext()
const fieldContext = injectTagsInputFieldContext(null)
const { forwardRef, currentElement, expose } = useForwardElement()
defineExpose(expose)

// Add-on-enter/tab/blur/delimiter/paste handling and the IME composition state
// live in the surface; consumer listeners in `$attrs` fall through after them.
const input = createTagsInputInputSurface(context, {
  placeholder: () => props.placeholder,
  maxLength: () => props.maxLength,
})

onMounted(() => {
  // `null` for an as-child input that rendered no element (#3223).
  const element = currentElement.value as HTMLElement | null
  const inputEl = element?.nodeName === 'INPUT'
    ? element
    : element?.querySelector?.('input')

  if (!inputEl)
    return

  setTimeout(() => {
    // make sure all DOM was flush then only capture the focus
    if (props.autoFocus)
      inputEl?.focus()
  }, 1)
})

if (fieldContext) {
  // Followed, not read once: an as-child change swaps the element. The root
  // resolves the input inside it on each read, as slot content can replace it.
  watch(currentElement, (element) => {
    fieldContext.inputElement.value = (element ?? undefined) as HTMLElement | undefined
  }, { immediate: true })
  onBeforeUnmount(() => {
    fieldContext.inputElement.value = undefined
  })
  // A wrapper isn't labelable: the field's id goes on the input inside it
  // (unless that input has an id of its own), so the label's `for` focuses it.
  // Re-applied on update, as slot content can replace that input.
  let assignedId: string | undefined
  const labelWrappedInput = () => {
    const element = currentElement.value
    if (!element || element.nodeName === 'INPUT')
      return
    const inner = element.querySelector('input')
    const id = context.id?.value
    if (inner && id && (!inner.id || inner.id === assignedId)) {
      inner.id = id
      assignedId = id
    }
  }
  onMounted(labelWrappedInput)
  onUpdated(labelWrappedInput)
}

// Rendered as a plain non-control tag (a wrapper `div`), the element has no `disabled` property:
// drop `disabled: false` (it would render `disabled="false"`) and expose the disabled state with
// `aria-disabled`, as `Primitive` does. `asChild` renders `Slot`, which does the same for its child.
function controlAttrs(attrs: Record<string, unknown>) {
  const tag = props.asChild ? undefined : props.as
  if (!isPlainTag(tag) || tag === 'template')
    return attrs
  const ariaDisabled = ariaDisabledAttr(tag, attrs)
  if (attrs.disabled !== false && !ariaDisabled)
    return attrs
  return { ...attrs, 'disabled': attrs.disabled || undefined, 'aria-disabled': ariaDisabled ?? attrs['aria-disabled'] }
}

// The Field's state attributes fill in what the input leaves unset; its
// aria ids are merged with the consumer's.
function fieldAttrs(attrs: Record<string, unknown>) {
  const { field } = fieldContext!
  // A wrapper keeps only a consumer's id: the field's goes on the input inside.
  const element = currentElement.value
  const isWrapper = element ? element.nodeName !== 'INPUT' : (!props.asChild && props.as !== 'input')
  return field.fillDataAttributes(mergeProps(
    formAttrs(context.form),
    input.attrs.value,
    attrs,
    { ...field.ariaAttrs(attrs, context.disabled.value) },
    isWrapper ? { id: attrs.id as string | undefined } : {},
  ))
}
</script>

<template>
  <component
    :is="renderAsEmpty(as, asChild)"
    :ref="forwardRef"
    v-bind="controlAttrs(fieldContext ? fieldAttrs($attrs) : mergeProps(formAttrs(context.form), input.attrs.value, $attrs))"
  >
    <template
      v-if="rendersChildren(as, asChild)"
      #default
    >
      <slot />
    </template>
  </component>
</template>
