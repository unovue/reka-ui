<script lang="ts">
import type { Direction } from '@/shared/types'
import { createRekaContext, getActiveElement, useDirection, useSelectionBehavior, useTypeahead } from '@/shared'
import { getDescendants } from './utils'

export interface TreeRootProps<T = Record<string, any>, U extends Record<string, any> = Record<string, any>, M extends boolean = false> extends PrimitiveProps {
  /** The controlled value of the tree. Can be binded with `v-model`. */
  modelValue?: M extends true ? U[] : U
  /** The value of the tree when initially rendered. Use when you do not need to control the state of the tree */
  defaultValue?: M extends true ? U[] : U
  /** List of items */
  items?: T[]
  /** The controlled value of the expanded item. Can be binded with `v-model`. */
  expanded?: string[]
  /** The value of the expanded tree when initially rendered. Use when you do not need to control the state of the expanded tree */
  defaultExpanded?: string[]
  /** This function is passed the index of each item and should return a unique key for that item */
  getKey: (val: T) => string
  /** This function is passed the index of each item and should return a list of children for that item */
  getChildren?: (val: T) => T[] | undefined
  /** How multiple selection should behave in the collection. */
  selectionBehavior?: 'toggle' | 'replace'
  /** Whether multiple options can be selected or not.  */
  multiple?: M | boolean
  /** The reading direction of the listbox when applicable. <br> If omitted, inherits globally from `ConfigProvider` or assumes LTR (left-to-right) reading mode. */
  dir?: Direction
  /** When `true`, prevents the user from interacting with tree  */
  disabled?: boolean
  /** When `true`, selecting parent will select the descendants. Requires `multiple` to be `true`. */
  propagateSelect?: boolean
  /** When `true`, selecting children will update the parent state. Requires `multiple` to be `true`. */
  bubbleSelect?: boolean
  /** When `true`, keyboard navigation will loop from last item to first, and vice versa. */
  loop?: boolean
}

export type TreeRootEmits<T = Record<string, any>, M extends boolean = false> = {
  'update:modelValue': [val: M extends true ? T[] : T]
  'update:expanded': [val: string[]]
}

interface TreeRootContext<T = Record<string, any>> {
  modelValue: Ref<T | T[]>
  selectedKeys: Ref<string[]>
  /** The selected keys as a `Set`, so a lookup does not search every selected key */
  selectedKeySet: Ref<Set<string>>
  onSelect: (val: T) => void
  expanded: Ref<string[]>
  /** The expanded keys as a `Set`, so a lookup does not search every expanded key */
  expandedKeys: Ref<Set<string>>
  onToggle: (val: T) => void
  items: Ref<T[]>
  expandedItems: Ref<T[]>
  getKey: (val: T) => string
  getChildren: (val: T) => T[] | undefined
  multiple: Ref<boolean>
  disabled: Ref<boolean>
  dir: Ref<Direction>
  propagateSelect: Ref<boolean>
  bubbleSelect: Ref<boolean>
  loop: Ref<boolean>
  isVirtual: Ref<boolean>
  virtualKeydownHook: EventHook<KeyboardEvent>

  handleMultipleReplace: ReturnType<typeof useSelectionBehavior>['handleMultipleReplace']
}

export type FlattenedItem<T> = {
  _id: string
  index: number
  value: T
  level: number
  hasChildren: boolean
  parentItem?: T
  bind: {
    value: T
    level: number
    [key: string]: any
  }
}

export const [injectTreeRootContext, provideTreeRootContext] = createRekaContext<TreeRootContext<any>>('TreeRoot')
</script>

<script setup lang="ts" generic="T extends Record<string, any>, U extends Record<string, any>, M extends boolean = false">
import type { EventHook } from '@vueuse/core'
import type { Ref } from 'vue'
import type { PrimitiveProps } from '@/Primitive'
import { createEventHook, useVModel } from '@vueuse/core'
import { computed, nextTick, ref, toRefs } from 'vue'
import { Primitive } from '@/Primitive'
import { RovingFocusGroup } from '@/RovingFocus'
import { provideRovingFocusNoActiveItem } from '@/RovingFocus/RovingFocusGroup.vue'
import { MAP_KEY_TO_FOCUS_INTENT } from '@/RovingFocus/utils'

const props = withDefaults(defineProps<TreeRootProps<T, U, M>>(), {
  as: 'ul',
  selectionBehavior: 'toggle',
  getChildren: (val: T) => val.children,
})
const emits = defineEmits<TreeRootEmits<U, M>>()

defineSlots<{
  default?: (props: {
    flattenItems: FlattenedItem<T>[]
    modelValue: M extends true ? U[] : U
    expanded: typeof expanded.value
  }) => any
}>()

const { items, multiple, disabled, propagateSelect, dir: propDir, bubbleSelect, loop } = toRefs(props)
const { handleTypeaheadSearch } = useTypeahead()
const dir = useDirection(propDir)
const rovingFocusGroupRef = ref<InstanceType<typeof RovingFocusGroup>>()

// Virtualizer
const isVirtual = ref(false)
const virtualKeydownHook = createEventHook<KeyboardEvent>()

const modelValue = useVModel(props, 'modelValue', emits, {
  // @ts-expect-error idk
  defaultValue: props.defaultValue ?? (multiple.value ? [] : undefined),
  passive: true,
  // Emit when the selection is changed in place (`push`, `splice`, a field of a selected item), without
  // walking the selected items' own `children`: a selected item carries its whole subtree, and a full
  // deep watch visits every node of it on each selection. One level reaches the fields of a single
  // selected item, two the fields of each item in a selection array.
  deep: (multiple.value ? 2 : 1) as unknown as boolean,
}) as Ref<U | U[]>

const expanded = useVModel(props, 'expanded', emits, {
  // @ts-expect-error idk
  defaultValue: props.defaultExpanded ?? [],
  passive: (props.expanded === undefined) as false,
  deep: true,
}) as Ref<string[]>

const { onSelectItem, handleMultipleReplace } = useSelectionBehavior(modelValue, props)

const selectedKeys = computed(() => {
  if (modelValue.value == null)
    return []
  if (multiple.value && Array.isArray(modelValue.value))
    return modelValue.value.map(i => props.getKey(i as any))
  return [props.getKey(modelValue.value as any)]
})

const selectedKeySet = computed(() => new Set(selectedKeys.value))

function flattenItems(items: T[], expandedKeys: Set<string>, level: number = 1, parentItem?: T): FlattenedItem<T>[] {
  return items.reduce((acc: FlattenedItem<T>[], item: T, index: number) => {
    const key = props.getKey(item)
    const children = props.getChildren(item)
    const isExpanded = expandedKeys.has(key)

    const flattenedItem: FlattenedItem<T> = {
      _id: key,
      value: item,
      index,
      level,
      parentItem,
      hasChildren: !!children,
      bind: {
        'value': item,
        level,
        'aria-setsize': items.length,
        'aria-posinset': index + 1,
      },
    }
    acc.push(flattenedItem)

    if (children && isExpanded)
      acc.push(...flattenItems(children, expandedKeys, level + 1, item))

    return acc
  }, [])
}

// a Set, so the lookup for each item does not search every expanded key
const expandedKeys = computed(() => new Set(expanded.value))

const expandedItems = computed(() => {
  const items = props.items
  return flattenItems(items ?? [], expandedKeys.value)
})

/**
 * A form control rendered inside a tree item — an inline rename, a per-row
 * filter or picker — owns its own keys. Without this, typing into it drives
 * tree typeahead and selection, moving focus to another row mid-edit. `select`
 * counts too: it consumes character keys for its own option typeahead and
 * Shift+Arrow to extend a multiple selection.
 *
 * Same idea as the guard in `MenuContentImpl`, widened past `input`/`textarea`.
 */
const KEY_OWNING_TAGS = ['input', 'textarea', 'select']

function isKeyDownInFormField(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null
  if (!target)
    return false
  return KEY_OWNING_TAGS.includes(target.tagName.toLowerCase()) || target.isContentEditable
}

function handleKeydown(event: KeyboardEvent) {
  if (isKeyDownInFormField(event))
    return

  const isMetaKey = event.altKey || event.ctrlKey || event.metaKey

  if (isVirtual.value) {
    virtualKeydownHook.trigger(event)
  }
  else if (!isMetaKey && event.key.length === 1) {
    const collections = rovingFocusGroupRef.value?.getItems() ?? []
    handleTypeaheadSearch(event.key, collections)
  }
}

function handleKeydownNavigation(event: KeyboardEvent) {
  if (isVirtual.value || isKeyDownInFormField(event))
    return

  const intent = MAP_KEY_TO_FOCUS_INTENT[event.key]
  nextTick(() => {
    handleMultipleReplace(
      intent,
      getActiveElement(),
      rovingFocusGroupRef.value?.getItems!,
      expandedItems.value.map(i => i.value),
    )
  })
}

function handleBubbleSelect(item: FlattenedItem<T>) {
  if (item.parentItem != null && Array.isArray(modelValue.value) && props.multiple) {
    const parentItem = expandedItems.value.find((i) => {
      return item.parentItem != null && props.getKey(i.value) === props.getKey(item.parentItem)
    })

    if (parentItem != null) {
      const areAllChilredOfParentSelected = props.getChildren(parentItem.value)?.every(i => modelValue.value.find((v: any) => props.getKey(v) === props.getKey(i)))

      if (areAllChilredOfParentSelected) {
        if (!selectedKeySet.value.has(props.getKey(parentItem.value)))
          modelValue.value = [...modelValue.value, parentItem.value as any]
      }
      else {
        modelValue.value = modelValue.value.filter((v: any) => props.getKey(v) !== props.getKey(parentItem.value))
      }

      handleBubbleSelect(parentItem)
    }
  }
}

provideTreeRootContext({
  modelValue,
  selectedKeys,
  selectedKeySet,
  onSelect: (val) => {
    const condition = (baseValue: U) => baseValue != null && props.getKey(baseValue as any) === props.getKey(val)
    const exist = props.multiple && Array.isArray(modelValue.value) ? modelValue.value?.findIndex(condition) !== -1 : undefined
    onSelectItem(val, condition)

    if (props.bubbleSelect && props.multiple && Array.isArray(modelValue.value)) {
      const item = expandedItems.value.find((i) => {
        return props.getKey(i.value) === props.getKey(val)
      })
      if (item != null) {
        handleBubbleSelect(item)
      }
    }

    if (props.propagateSelect && props.multiple && Array.isArray(modelValue.value)) {
      const children = getDescendants(val, props.getChildren)

      if (exist) {
        // remove all child
        modelValue.value = [...modelValue.value]
          .filter(i => !children.some(child => props.getKey(i as any) === props.getKey(child)))
      }
      else {
        // select all child
        const unselectedChildren = children.filter(child => !selectedKeySet.value.has(props.getKey(child)))
        modelValue.value = [...modelValue.value, ...unselectedChildren] as U[]
      }
    }
  },
  expanded,
  expandedKeys,
  onToggle(val) {
    const children = val ? props.getChildren(val) : undefined
    if (!children)
      return

    const key = props.getKey(val) ?? val
    if (expanded.value.includes(key))
      expanded.value = expanded.value.filter(val => val !== key)
    else
      expanded.value = [...expanded.value, key]
  },
  getKey: props.getKey,
  getChildren: props.getChildren,
  items,
  expandedItems,
  disabled,
  multiple,
  dir,
  propagateSelect,
  bubbleSelect,
  loop,

  isVirtual,
  virtualKeydownHook,
  handleMultipleReplace,
})

// Tree items are never active.
provideRovingFocusNoActiveItem(() => true)
</script>

<template>
  <RovingFocusGroup
    ref="rovingFocusGroupRef"
    as-child
    orientation="vertical"
    :dir="dir"
    :loop="loop && !isVirtual"
  >
    <Primitive
      role="tree"
      :as="as"
      :as-child="asChild"
      :aria-multiselectable="multiple ? true : undefined"
      @keydown="handleKeydown"
      @keydown.up.down.shift="handleKeydownNavigation"
    >
      <slot
        :flatten-items="expandedItems"
        :model-value="modelValue as M extends true ? U[] : U"
        :expanded="expanded"
      />
    </Primitive>
  </RovingFocusGroup>
</template>
