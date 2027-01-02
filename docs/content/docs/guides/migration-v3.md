---
title: Migration - v2 to v3
description: This guide collects the breaking changes between Reka UI v2 and v3, with search-and-replace instructions for each of them.
---

# Migration - v2 to v3

<Description>
This guide collects the breaking changes between Reka UI v2 and v3, with search-and-replace instructions for each of them.
</Description>

Reka UI v3 is still in progress. This page collects the breaking changes as they land on the `v3` branch, so it will keep growing until the release is finalized. Each section describes what changed and the mechanical rewrite needed to move an existing v2 codebase over.

The `--reka-*` CSS custom properties (`--reka-popover-content-available-height`, `--reka-accordion-content-height`, …) are unchanged.

Prefer to hand the mechanical work to an AI agent? [Migrating with an AI agent](./migration-v3-agent) is this guide rewritten as instructions for one: point your agent at it, let it apply the rewrites, and review the diff.

## `data-state` vocabulary

In v3, `data-state` answers exactly one of two questions: disclosure ("is this surface revealed?") is reported as `open` or `closed`, and selection ("is this control in its affirmative state?") is reported as `checked` or `unchecked`, with `indeterminate` reserved for tri-state controls that also emit `aria-checked="mixed"`. Both values are always emitted—`data-state` is never absent—and qualifiers such as *how* a surface came to be open live in their own `data-*` attribute rather than in `data-state`.

Parts that were already on `open` / `closed` or `checked` / `unchecked` / `indeterminate` are unchanged. Genuine multi-value machines keep a vocabulary of their own: [Progress](../components/progress) (`indeterminate` / `loading` / `complete`) and the [Splitter](../components/splitter) resize handle (`drag` / `hover` / `inactive`) are untouched, while [Stepper](../components/stepper) keeps `completed` but renames `active` / `inactive` to `current` / `upcoming`, so that its words are neither synonyms of the two axes nor the same as Tabs' old `active` / `inactive`.

| Part | v2 | v3 |
| --- | --- | --- |
| `Toggle`, `ToggleGroupItem`, `ToolbarToggleItem` | `on` / `off` | `checked` / `unchecked` |
| `TabsTrigger`, `TabsContent` | `active` / `inactive` | `checked` / `unchecked` |
| `TagsInputItem`, `TagsInputItemDelete` | `active` / `inactive` | `checked` / `unchecked` |
| `RatingItemIndicator` | `active` / (absent) | `checked` / `unchecked` |
| `StepperItem`, `StepperTrigger`, `StepperSeparator` | `completed` / `active` / `inactive` | `completed` / `current` / `upcoming` |
| `ScrollAreaScrollbar`, `ScrollAreaThumb`, `NavigationMenuIndicator` | `visible` / `hidden` | `open` / `closed` |
| `SplitterPanel` | `expanded` / `collapsed` / (absent when not collapsible) | `open` / `closed` (non-collapsible panels are always `open`) |
| `CollapsibleContent` | `open` / `closed` / (absent on the initial animated mount) | `open` / `closed` |
| `TooltipContent` | `closed` / `delayed-open` / `instant-open` | `open` / `closed`, plus a boolean `data-delayed` attribute present while open when the open was delayed |
| `TooltipTrigger` | `closed` / `delayed-open` / `instant-open` | no `data-state`: `data-popup-open` while open, plus `data-delayed` (see [Popup triggers use `data-popup-open`](#popup-triggers-use-data-popup-open)) |
| Everything already on `open` / `closed` or `checked` / `unchecked` / `indeterminate` | unchanged | unchanged |

### Search and replace

The rewrites are mechanical. In Tailwind variants:

- `data-[state=on]:` → `data-[state=checked]:`, `data-[state=off]:` → `data-[state=unchecked]:`
- `data-[state=active]:` → `data-[state=checked]:`, `data-[state=inactive]:` → `data-[state=unchecked]:` — for **Tabs, TagsInput and Rating only**.
- `data-[state=active]:` → `data-[state=current]:`, `data-[state=inactive]:` → `data-[state=upcoming]:` — for **Stepper only** (`data-[state=completed]:` is unchanged). Only the Splitter resize handle still emits `inactive`, so leave selectors on `SplitterResizeHandle` alone.
- `data-[state=visible]:` → `data-[state=open]:`, `data-[state=hidden]:` → `data-[state=closed]:`
- `data-[state=expanded]:` → `data-[state=open]:`, `data-[state=collapsed]:` → `data-[state=closed]:`
- `data-[state=delayed-open]:` → `data-[state=open]:data-[delayed]:`
- `data-[state=instant-open]:` → `data-[state=open]:` (combine with `:not([data-delayed])` in plain CSS if you need to target instant opens specifically)

In plain CSS the same rewrites apply to attribute selectors:

- `[data-state='on']` → `[data-state='checked']`, `[data-state='off']` → `[data-state='unchecked']`
- `[data-state='active']` → `[data-state='checked']`, `[data-state='inactive']` → `[data-state='unchecked']` — Tabs, TagsInput and Rating only.
- `[data-state='active']` → `[data-state='current']`, `[data-state='inactive']` → `[data-state='upcoming']` — Stepper only; `[data-state='completed']` is unchanged and the Splitter resize handle keeps `inactive`.
- `[data-state='visible']` → `[data-state='open']`, `[data-state='hidden']` → `[data-state='closed']`
- `[data-state='expanded']` → `[data-state='open']`, `[data-state='collapsed']` → `[data-state='closed']`
- `[data-state='delayed-open']` → `[data-state='open'][data-delayed]`
- `[data-state='instant-open']` → `[data-state='open']:not([data-delayed])`

Because both values are now always emitted, any styles that relied on the attribute being *absent* (for example `.RatingItemIndicator:not([data-state])`, or a `SplitterPanel` without `data-state` because it is not collapsible) should target the explicit `unchecked` / `open` value instead.

```css
.Toggle[data-state='on'] { /* [!code --] */
.Toggle[data-state='checked'] { /* [!code ++] */
  background-color: var(--green-5);
}

.TabsTrigger[data-state='active'] { /* [!code --] */
.TabsTrigger[data-state='checked'] { /* [!code ++] */
  color: var(--grass-11);
}

.StepperItem[data-state='active'] .StepperIndicator { /* [!code --] */
.StepperItem[data-state='current'] .StepperIndicator { /* [!code ++] */
  background-color: var(--mauve-12);
}

.TooltipContent[data-state='delayed-open'][data-side='top'] { /* [!code --] */
.TooltipContent[data-state='open'][data-delayed][data-side='top'] { /* [!code ++] */
  animation-name: slideDownAndFade;
}
```

The same values reach your code in two other places that a selector search does not find:

- **Slot props.** The `state` slot prop of `Toggle` is `checked` / `unchecked` (v2: `on` / `off`), and the `state` slot prop of `StepperItem` is `current` / `upcoming` (v2: `active` / `inactive`; `completed` is unchanged). Comparisons such as `v-if="state === 'active'"` fail the type-check.
- **Custom variants and shortcuts.** A Tailwind `@custom-variant` or `addVariant`, a UnoCSS shortcut or a Sass mixin that wraps `[data-state=active]` keeps compiling, but no longer matches a Reka UI part. Rewrite the value inside it. If the same variant also styles components outside Reka UI that still emit the old value, split it into two variants first, so each keeps its own value.

## Popup triggers use `data-popup-open`

A popup trigger no longer renders `data-state`. While its popup is open it carries an empty `data-popup-open` attribute, and while the popup is closed the attribute is absent. In v2 the trigger wrote `data-state="open"` / `"closed"`, which overwrote the `data-state` of a stateful control it was rendered `asChild` onto: a `TooltipTrigger` on a `Toggle` replaced the toggle's `checked` / `unchecked` with `open` / `closed`. In v3 the control keeps its own `data-state`.

The affected parts are `DialogTrigger`, `AlertDialogTrigger`, `DrawerTrigger`, `PopoverTrigger`, `TooltipTrigger`, `HoverCardTrigger`, `DropdownMenuTrigger`, `DropdownMenuSubTrigger`, `ContextMenuTrigger`, `ContextMenuSubTrigger`, `MenubarTrigger`, `MenubarSubTrigger`, `SelectTrigger`, `ComboboxTrigger`, `NavigationMenuTrigger`, `DatePickerTrigger` and `DateRangePickerTrigger`, and their custom elements (`<reka-dialog-trigger>`, …). The popup content, overlay and viewport parts keep `data-state="open"` / `"closed"`, and so do triggers that describe their own state: `AccordionTrigger`, `CollapsibleTrigger`, `TabsTrigger` and `StepperTrigger` are unchanged. The other attributes on the triggers stay as they were, including `data-delayed` on `TooltipTrigger`, `data-highlighted` on menu and menubar triggers, and `data-disabled` and `data-placeholder`. Triggers that render `aria-expanded` also report the open state there, if you prefer to style on that. `TooltipTrigger` and `HoverCardTrigger` don't render it, so use `data-popup-open` on them.

The headless composables change the same way: the trigger state of `useDialog()`, `usePopover()`, `useTooltip()` and the other families above is `{ popupOpen: boolean }` instead of `{ state: 'open' | 'closed' }` (`TooltipTrigger` keeps `delayed`). Code that reads `trigger.state.value.state` fails type-checking; read `popupOpen` instead.

### Search and replace

Find selectors that may target a trigger. The first search lists every open or closed selector, the second narrows it to lines that name a trigger:

```sh
grep -rnE "data-\[state=['\"]?(open|closed)['\"]?\]|\[data-state=['\"]?(open|closed)['\"]?\]" src
grep -rnE "Trigger[^>]*data-\[state=|trigger[^>]*data-\[state=|Trigger\[data-state" src
```

Only rewrite a selector whose element is one of the triggers above, either the trigger itself or the element it renders `asChild` onto. A `group-data-[state=open]:` variant counts when its `group` is the trigger. Leave selectors on content, overlay and viewport parts alone.

- `data-[state=open]:` → `data-[popup-open]:`, and `group-data-[state=open]:` → `group-data-[popup-open]:` when the group is the trigger.
- `data-[state=closed]:` → `[&:not([data-popup-open])]:`
- `[data-state='open']` → `[data-popup-open]`, `[data-state='closed']` → `:not([data-popup-open])`
- On `TooltipTrigger`, `data-[state=delayed-open]:` → `data-[popup-open]:data-[delayed]:`.
- In scripts and tests, `getAttribute('data-state') === 'open'` → `hasAttribute('data-popup-open')`.
- In composable code, a trigger's `state.value.state === 'open'` → `state.value.popupOpen`.

```vue
<template>
  <DropdownMenuTrigger class="[&[data-state=open]>svg]:rotate-180" /> <!-- [!code --] -->
  <DropdownMenuTrigger class="[&[data-popup-open]>svg]:rotate-180" /> <!-- [!code ++] -->
</template>
```

```css
.MenubarTrigger[data-state='open'] { /* [!code --] */
.MenubarTrigger[data-popup-open] { /* [!code ++] */
  background-color: var(--grass-4);
}
```

## Change events carry details

`update:*` events on stateful roots now receive a second argument, a `ChangeEventDetails` object, and a cancellable `beforeUpdate:*` event fires before every change. `v-model` keeps working unchanged. The details tell you *why* the state changed (`details.reason`) and which native event caused it (`details.event`), and `details.cancel()` inside `beforeUpdate:*` keeps the current state.

Converted so far: `SwitchRoot`, `TabsRoot`, `Toggle`, `ToggleGroupRoot`, `CheckboxRoot`, `CheckboxGroupRoot`, `RadioGroupRoot`, `ListboxRoot`, `AccordionRoot` (`modelValue`), `DropdownMenuRoot`, `DropdownMenuSub`, `ContextMenuRoot`, `ContextMenuSub`, `MenubarRoot` (`modelValue`), `MenubarSub`, `DialogRoot`, `AlertDialogRoot`, `PopoverRoot`, `TooltipRoot`, `HoverCardRoot`, `CollapsibleRoot`, `DateFieldRoot`, `TimeFieldRoot`, `DateRangeFieldRoot` and `TimeRangeFieldRoot` (`modelValue`, `placeholder`), `DatePickerRoot` and `DateRangePickerRoot` (`modelValue`, `placeholder`, `open`, `view`, and `startValue` on `DateRangePickerRoot`), `CalendarRoot` and `RangeCalendarRoot` (`modelValue`, `placeholder`, `view`), `ColorAreaRoot`, `ColorFieldRoot`, `ColorSliderRoot` and `ColorSwatchPickerRoot` (`modelValue`), `ComboboxRoot` and `AutocompleteRoot` (`modelValue`, `open`), `NumberFieldRoot`, `PinInputRoot`, `RatingRoot`, `SliderRoot`, `SliderAreaRoot`, `TagsInputRoot`, `TagGroupRoot` and `EditableRoot` (`modelValue`), `SelectRoot` (`modelValue`, `open`), `TreeRoot` (`modelValue`, `expanded`), `PaginationRoot` (`page`), `StepperRoot` (`modelValue`), `ToolbarToggleGroup` (through the `ToggleGroupRoot` it wraps), `SplitterGroup` (`layout`), `NavigationMenuRoot` and `NavigationMenuSub` (`modelValue`), `ToastRoot` (`open`), `DrawerRoot` (`open`, `snapPoint`; see [Drawer, Tree and Combobox corrections](#drawer-tree-and-combobox-corrections)), `CarouselRoot` (`modelValue`, `playing`), and the `CheckboxItem` and `RadioGroup` parts of `DropdownMenu`, `ContextMenu` and `Menubar` (`modelValue`). The parts that keep a single-argument `update:*` on purpose are listed in [Change details coverage](#change-details-coverage).

`DrawerRoot` joins the contract too. Its `update:open` used to fire before the change, so `details.cancel()` inside it kept the drawer as it was (except under `v-model:open`, which wrote the value anyway). Cancel in `beforeUpdate:open` now; `update:open` fires after the change.

A change to a value that is already current no longer emits: `update:modelValue` fires only when the value actually changes, so re-pressing the checked radio or the selected single-mode toggle emits nothing (the `select` event on `RadioGroupItem` still fires). A multiple selection follows the same rule, compared entry by entry: a `ListboxRoot` with `multiple` and `selection-behavior="replace"` no longer emits a fresh `[value]` array when the selected item is pressed again. `TreeRoot` compares selections with `getKey`, so re-pressing the selected item with `selection-behavior="replace"` emits nothing either, and pressing the current page or step on `PaginationRoot` or `StepperRoot` emits nothing.

`ColorAreaRoot` now emits `change`, which v2 declared but never fired, on every pointer move and arrow-key step that changes the color. It also emits `changeEnd` after each keyboard step, not only when the pointer is released. A listener on either event that assumed it never fired, or fired only once per drag, runs more often. Both events carry a `Color` object, see [Color values are `Color` objects](#color-values-are-color-objects).

Each family exports its reason union, for example `DialogOpenChangeReason` (`'trigger-press' | 'close-press' | 'escape-key' | 'outside-press' | 'focus-outside'`), `TooltipOpenChangeReason` (`'trigger-hover' | 'trigger-leave' | 'trigger-focus' | 'trigger-blur' | 'trigger-press' | 'content-leave' | 'escape-key' | 'outside-press'`) or `ListboxChangeReason` (`'item-press' | 'item-keydown' | 'select-all' | 'range-select'` — an Enter selection synthesizes a click on the highlighted item, so it reports `'item-press'`). `ComboboxChangeReason` is `'clear-press'` (`ComboboxCancel` clearing the value), `'input-clear'` (emptying the input of a single combobox clears the value), `'escape-key'` (Escape on a closed combobox clears the value), plus the `ListboxChangeReason` members (`'item-press'` for a click or Enter on an item, and `'item-keydown'`, `'select-all'`, `'range-select'` in a `multiple` combobox), `AutocompleteChangeReason` adds `'input-change'` for typed text, and both roots report `open` changes as `ComboboxOpenChangeReason` (`'trigger-press' | 'input-change' | 'input-press' | 'input-focus' | 'list-navigation' | 'item-press' | 'escape-key' | 'outside-press' | 'focus-outside'`). `SelectChangeReason` is `'item-press' | 'item-keydown' | 'typeahead' | 'autofill'` (`typeahead` for typing on the closed trigger, `autofill` for the browser filling the hidden native `<select>`), and `SelectOpenChangeReason` is `'trigger-press' | 'list-navigation' | 'item-press' | 'item-keydown' | 'escape-key' | 'outside-press' | 'focus-outside'` (`list-navigation` for ArrowDown or ArrowUp on the trigger, `focus-outside` for Tab or Shift+Tab out of the open content; see [Select closes on Tab](#select-closes-on-tab)). `AccordionChangeReason` and `CollapsibleChangeReason` are both `'trigger-press' | 'content-found'`, where `content-found` is the browser's find-in-page revealing content kept in the DOM with `:unmount-on-hide="false"`. `TreeChangeReason` is `'item-press' | 'item-keydown' | 'range-select'` (a click, Enter or Space on an item, and Shift+ArrowUp/ArrowDown extending a `multiple` selection, plus Shift+Home/End, Shift+PageUp/PageDown and Shift+ArrowLeft/ArrowRight inside a `TreeVirtualizer`), and `TreeExpandedChangeReason` is `'item-press' | 'item-keydown'` (a click, or ArrowRight/ArrowLeft). `PaginationChangeReason` is `'next-press' | 'prev-press' | 'first-press' | 'last-press' | 'item-press'`. `StepperChangeReason` is `'trigger-press' | 'trigger-keydown' | 'next-step' | 'prev-step'`, where the last two come from the root's `nextStep()` and `prevStep()`; `goToStep()` reports `'imperative-action'`. `NavigationMenuChangeReason` is `'trigger-press' | 'trigger-hover' | 'pointer-leave' | 'escape-key' | 'outside-press' | 'focus-outside' | 'link-press'` (on `NavigationMenuRoot` and `NavigationMenuSub`), `MenuCheckboxItemChangeReason` and `MenuRadioGroupChangeReason` are `'item-press'` (the menu checkbox items and radio groups), and `ToastOpenChangeReason` is `'timeout' | 'close-press' | 'action-press' | 'swipe' | 'escape-key'`. Those unions only list the interaction reasons: `details.reason` is typed as the family union plus the shared `BaseChangeReason`, so every family also reports `'imperative-action'` for programmatic changes such as the slot's `close()`, and a `switch` written against the family union alone misses it. A delayed hover open on Tooltip, HoverCard and NavigationMenu reports `trigger-hover` with the pointer event that armed the timer.

The form-input families report these reasons:

- `NumberFieldChangeReason`: `'increment-press' | 'decrement-press' | 'keyboard' | 'wheel' | 'blur' | 'input-change' | 'input-clear'`. `keyboard` covers the arrow, Page and Home/End keys and Enter committing typed text; `blur` is typed text committed on blur; `input-change` / `input-clear` are live updates while typing (see [NumberField updates while typing](#numberfield-updates-while-typing)). A held button repeats with `increment-press` / `decrement-press` and no event.
- `PinInputChangeReason`: `'input' | 'paste' | 'backspace-key' | 'delete-key'`. `input` also covers an IME commit and autofill.
- `RatingChangeReason`: `'item-press'`, for a pointer or keyboard selection (both reach the rating as a click on the item) and for a clearable reset to `0`.
- `SliderChangeReason`: `'track-press' | 'drag' | 'keyboard'`. On keyboard steps `valueCommit` still fires before `update:modelValue`; a step cancelled in `beforeUpdate:modelValue` emits no `valueCommit`.
- `SliderAreaChangeReason`: `'track-press' | 'drag' | 'keyboard'`, as on the Slider: `track-press` for a press on the area away from a thumb, `drag` for a pointer move while pressed, and `keyboard` for the arrow, Page and Home/End keys. `valueCommit` fires before `update:modelValue` on keyboard steps, and not at all for a cancelled step.
- `TagsInputChangeReason`: `'enter-key' | 'tab-key' | 'blur' | 'delimiter' | 'paste' | 'backspace-key' | 'delete-key' | 'item-delete-press' | 'clear-press'`.
- `TagGroupChangeReason`: `'item-press' | 'item-keydown' | 'escape-key' | 'delete-press' | 'delete-key'`. Removing a selected tag deselects it with `delete-press` (its delete button) or `delete-key` (Backspace or Delete).
- `EditableChangeReason`: `'submit-press' | 'enter-key' | 'outside-press' | 'focus-outside'`. Typing does not change the model; only a submit does. `update:state` stays a single-argument event.

`SplitterLayoutChangeReason` is `'drag' | 'keyboard' | 'panel-change' | 'group-resize'` (see [Splitter layout model](#splitter-layout-model)).

`CarouselChangeReason` is `'next-press' | 'prev-press' | 'indicator-press' | 'keyboard' | 'drag' | 'swipe' | 'wheel' | 'scroll' | 'autoplay' | 'auto-scroll' | 'missing'` on `CarouselRoot`'s `modelValue`: `keyboard` covers the arrow keys, Home and End on the viewport, `drag` a mouse or pen drag and the momentum after a `dragFree` release, `swipe` a swipe in `fade` mode, `scroll` a native scroll of the track (touch, trackpad or scrollbar), `auto-scroll` the `autoScroll` track passing a snap, and `missing` the current snap going away so the last one takes over. `CarouselPlayingChangeReason` is `'toggle-press' | 'interaction' | 'keyboard-focus' | 'reduced-motion' | 'end-reached'` on `playing`: `interaction` is a press, drag, key or wheel gesture stopping rotation with `stopOnInteraction`, and `end-reached` is `stopOnLastSnap` or `autoScroll` reaching the end of a track that does not loop. The slot's `scrollTo`, `scrollPrev`, `scrollNext`, `play` and `stop` report `'imperative-action'`. A cancelled `beforeUpdate:*` keeps the current snap or rotation state: the track scrolls back to the current snap after a cancelled drag or scroll, and `autoplay` keeps its interval after a cancelled step. In a controlled carousel, a step back to the current index before the parent has written back an earlier step from the same tick still emits, because it undoes that pending step.

Wrapper families reuse the union of the family they wrap. `AlertDialogOpenChangeReason` is `DialogOpenChangeReason`. `DropdownMenuOpenChangeReason`, `ContextMenuOpenChangeReason` and `MenubarChangeReason` are `MenuOpenChangeReason` (`'trigger-press' | 'trigger-hover' | 'item-press' | 'list-navigation' | 'sibling-open' | 'escape-key' | 'outside-press' | 'focus-outside'`). On `MenubarRoot`:

- a press or Enter, Space or ArrowDown on a trigger reports `trigger-press`;
- moving the pointer to another trigger while a menu is open reports `trigger-hover`;
- ArrowLeft or ArrowRight inside a menu reports `list-navigation`;
- a close reports the menu's reason (`item-press`, `escape-key`, `outside-press` or `focus-outside`).

The four segmented fields share one union, exported as `DateFieldChangeReason`, `TimeFieldChangeReason`, `DateRangeFieldChangeReason` and `TimeRangeFieldChangeReason`: `'segment-input'` (a typed digit, or `a` / `p` on the day period), `'segment-increment'` and `'segment-decrement'` (ArrowUp and ArrowDown), `'segment-clear'` (Backspace, or `0` typed over the month or day) and `'step-snap'` (`stepSnapping` rounding a segment when it loses focus). The pickers report the reason of whichever part made the change: `DatePickerChangeReason` is `DateFieldChangeReason | CalendarChangeReason` and `DateRangePickerChangeReason` is `DateRangeFieldChangeReason | RangeCalendarChangeReason`, so a typed date reports `'segment-input'` and a picked day `'cell-press'` or `'cell-keydown'`. A placeholder that follows a new value reports `'imperative-action'`.

What to check in your code:

- Explicit `@update:open` / `@update:model-value` listeners receive an extra argument. Handlers that only read the first argument keep working; handlers typed with a single-parameter signature still type-check.
- Custom parts built on `injectAccordionRootContext()` or `injectCollapsibleRootContext()`: the Accordion root context's `modelValue` is now a readonly `ComputedRef`, so call `changeModelValue` instead of assigning it, and `changeModelValue(value, reason?, event?)` now takes an optional reason and native event and returns a boolean (`false` when the change was cancelled or did not change the value). On the Collapsible root context, `onOpenToggle(event?)` accepts the native event, `onContentFound(event)` is new, and `contentId` is backed by a ref, so assigning it also updates the trigger's `aria-controls`. For the Tree, Pagination and Stepper contexts, see [Tree, Pagination and Stepper](#tree-pagination-and-stepper).
- Wrappers that re-declare the emit types need the new tuple shape:

  ```ts
  type Emits = {
    'update:open': [value: boolean] // [!code --]
    'update:open': [value: boolean, details: ChangeEventDetails<DialogOpenChangeReason>] // [!code ++]
  }
  ```

- Uncontrolled components emit synchronously from the interaction instead of from a watcher on the next tick. Code that relied on the old timing may observe the difference.
- A component that mounts uncontrolled and later receives a defined model value becomes controlled at that point and stays controlled, even if the model is later cleared to `undefined`.

```vue
<DialogRoot
  v-model:open="open"
  @before-update:open="(value, details) => {
    // keep the dialog open while the form is dirty, but let the close button through
    if (!value && isDirty && details.reason !== 'close-press')
      details.cancel()
  }"
/>
```

Two consequences of the second argument:

- **Listeners bound as a function reference.** `@update:model-value="handleChange"` passes the details object as the function's second argument. When that function takes a second parameter, optional or not, such as vee-validate's `handleChange(value, shouldValidate)` or TanStack Form's `field.handleChange(updater, options)`, wrap it: `@update:model-value="(value) => handleChange(value)"`. Don't wrap a handler whose second parameter is meant for the details (it reads `details.reason` or calls `details.cancel()`): wrapping it would drop them.
- **`CalendarRoot`'s `update:modelValue` type.** It is declared `DateValue | DateValue[] | undefined`, which covers `multiple` (v2 declared `DateValue | undefined`). A handler typed for a single value needs its parameter widened to `DateValue | DateValue[] | undefined`; an `Array.isArray` check inside the handler then narrows it where the calendar can be `multiple`.

## Tree, Pagination and Stepper

`TreeRoot`, `PaginationRoot` and `StepperRoot` are built on `useTree()`, `usePagination()` and `useStepper()`, and `ToolbarRoot` on `useToolbar()`. The DOM is unchanged, apart from the two Stepper parts listed below. Their models follow the [details contract](#change-events-carry-details). These changes need attention:

- **No duplicate keys with `propagate-select` or `bubble-select`.** v2 added a parent or a child again when it was already selected: pressing a child, its parent, then the last child left the parent in the selection twice, and pressing a parent whose child was already selected listed that child twice. The next press then removed only one copy, so the item stayed selected. A key that is already selected is no longer added a second time. A press still emits `update:modelValue` once with the final selection, as in v2; it now emits synchronously, carries the details and is preceded by one cancellable `beforeUpdate:modelValue`.
- **A bound `model-value` on `TreeRoot` controls the selection.** v2 kept a local copy of the selection, so `:model-value="x"` without an `@update:model-value` listener still changed on click. The selection now stays at `x` until the parent updates it, like every other converted root. Use `v-model`, or `default-value` for an uncontrolled tree. `expanded` already behaved this way. Mutating the selection or expanded array in place (for example pushing onto the slot's `modelValue`) no longer emits either; assign a new array instead.
- **Context changes for custom parts.** On `injectTreeRootContext()`, `modelValue` and `expanded` are read-only; `onSelect(value, reason?, event?)` and `onToggle(value, reason?, event?)` take an optional reason and native event and return `false` when nothing changed or the change was cancelled, and `handleMultipleReplace` takes the keyboard event as a fifth argument. `setModelValue(value, reason?, event?)` and `setExpanded(keys, reason?, event?)` are new: they write the whole selection or the expanded keys in one change, for custom select-all or expand-all parts that assigned `modelValue.value` or `expanded.value`. The context's `items` is typed `T[] | undefined`, as the prop is optional. On `injectPaginationRootContext()`, `page` is read-only and `onPageChange(value, reason?, event?)` returns a boolean. On `injectStepperRootContext()`, `modelValue` is read-only and `changeModelValue(value, reason?, event?)` returns a boolean; the `StepperItem` context's refs are read-only.
- **Stepper navigation returns a boolean.** `goToStep(step)`, `nextStep()` and `prevStep()` on the `StepperRoot` slot and template ref return `false` when the step is blocked (out of range, disabled, or past the next step of a `linear` stepper), unchanged or cancelled. They returned nothing in v2.
- **`goToStep()` no longer moves onto a disabled step.** v2 meant to block it, but checked the wrong trigger and read the empty `disabled` attribute as false, so the check never fired. A step whose trigger is disabled (`disabled` on its `StepperItem`) is now skipped: `goToStep()` returns `false` and nothing is emitted.
- **`aria-current` is on one element per stepper.** The current step's `StepperTrigger` carries `aria-current="step"`, and its `StepperItem` no longer adds `aria-current="true"` next to it. An item without a trigger marks itself with `aria-current="step"`. Replace an `[aria-current='true']` selector on the item with `:is([aria-current='step'], :has([aria-current='step']))`, which matches the current item with or without a trigger. `[data-state='current']` also works, except for a current step that is `completed`: it reports `data-state="completed"`.
- **`StepperTitle` renders a `div`.** v2 rendered an `h4`, which put every step title in the heading outline of the page at a fixed level. Pass `as="h4"` to keep the heading, or the level that fits the page.
- **Wrappers that re-declare the emits** need the new tuples: `'update:modelValue': [value, details: ChangeEventDetails<TreeChangeReason>]` and `'update:expanded': [value: string[], details: ChangeEventDetails<TreeExpandedChangeReason>]` on Tree, `'update:page': [value: number, details: ChangeEventDetails<PaginationChangeReason>]` on Pagination, and `'update:modelValue': [value: number | undefined, details: ChangeEventDetails<StepperChangeReason>]` on Stepper.

The composables are new and additive. A standalone `useTree()` returns the selection and expanded models, the flattened visible items and per-item surfaces, but arrow-key focus still comes from `RovingFocusGroup` / `RovingFocusItem`, and `TreeVirtualizer` stays a component. `TreeRoot` has no `getNavigationIntent` yet; arrow keys go through `RovingFocus` as in v2.

## Vue 3.5 and Node 22

v3 requires Vue 3.5.22 or later (the `vue` peer range is now `>= 3.5.22`) and Node 22 or later wherever the package runs on the server. v3 depends on VueUse 15, which already requires Vue 3.5 and Node 22; its type declarations need the directive types of Vue 3.5.22.

Generated ids now always come from Vue's own [`useId()`](https://vuejs.org/api/composition-api-helpers.html#useid), unless you pass an `id` or give `ConfigProvider` a `useId` function. The module counter v2 used on Vue 3.4 is gone. Importing `useId` by name, instead of reading it from the whole `vue` module, lets your bundler drop the parts of Vue you don't use, such as the Vapor runtime in Vue 3.6.

What to check in your code:

- Upgrade `vue` to 3.5.22 or later. With Nuxt, also check that the installed `vue` is at least 3.5.22.
- Run SSR, prerendering and build scripts on Node 22 or later.
- A `ConfigProvider` `use-id` you added only to work around Vue 3.4 hydration mismatches can be removed. Keep it if your framework prerenders with a different Vue app id prefix than the client hydrates with.

## ESM only

v3 ships ES modules only. The CommonJS build and the `require` export conditions are gone, so `require('reka-ui')` no longer resolves.

What to check in your code:

- Replace `require()` calls with `import`, or with a dynamic `import()` inside files that must stay CommonJS.
- Vite, Nuxt and Vitest need no change.
- Jest must run in ESM mode (`--experimental-vm-modules`). The package's `exports` only have an `import` condition, so a CommonJS Jest cannot resolve `reka-ui` at all, and `transformIgnorePatterns` does not help. Moving the tests to Vitest also works.

## Auto-imports use per-component entry points

Every component family now has its own entry point, named after it in kebab-case (`reka-ui/dialog`, `reka-ui/alert-dialog`, …). It exports the very same components as the package root, so `import { DialogRoot } from 'reka-ui'` keeps working, and parts from both can be mixed in one component tree. See [Importing components](../overview/installation#importing-components).

The [Nuxt module](../overview/installation#nuxt-modules) now imports each component from its entry point instead of from `reka-ui`. It also adds `reka-ui` and those entry points to Vite's `optimizeDeps.include`, so layers and libraries that import from `reka-ui` share the same components. Most apps need no change. Check:

- Configuration that matches the exact specifier `reka-ui` does not match `reka-ui/dialog`. Examples are an `alias` entry, a regular expression in `vite.optimizeDeps` or `vite.ssr.noExternal` that ends at `reka-ui`, and a Vitest or Jest mapping keyed on `^reka-ui$`. Extend these to the subpaths.
- To keep the v2 imports, set `reka: { subpaths: false }` in `nuxt.config.ts`.

The [`unplugin-vue-components` resolver](../overview/installation#unplugin-vue-components) still imports from `reka-ui` by default. `RekaResolver({ subpaths: true })` switches it to the entry points. That option also needs `reka-ui` and the entry points in Vite's `optimizeDeps.include`; see [Per-component entry points](../overview/installation#per-component-entry-points).

## Generated ids

The ids Reka UI generates for overlay parts are now derived from the root. This covers the Dialog and AlertDialog content, title and description, the Drawer content, title and description, the Popover trigger and content, the DropdownMenu trigger and content, and the Tooltip label that the trigger's `aria-describedby` points at. Their shape differs from v2, for example `reka-tooltip-<n>-content` instead of `reka-tooltip-content-<n>`. A `MenubarMenu` now allocates its content id when the menu is set up instead of when its content first renders.

Only code that hard-coded the shape of a generated id is affected. In tests, select by role, label or text, or compare the attribute with the id read from the other element. In CSS, style by data attribute or class. An `id` you pass to a part yourself is unchanged.

### Part `id` props

The trigger and content of Collapsible, Accordion, Popover and Tabs, and the trigger, content, title and description of Dialog, AlertDialog and Drawer, take an `id` prop. The part renders it, and the attribute that points at the part (`aria-controls`, `aria-labelledby` or `aria-describedby`) follows it, also when the prop changes. In v2 such an `id` was a plain attribute: the paired attribute kept the generated id, and `CollapsibleContent` and `AccordionContent` dropped it for their generated id. In Tabs, a `TabsTrigger` or `TabsContent` `id` replaces only that part's id; the paired part with the same `value` points at it, and the other values keep the ids derived from the root and `value`.

Remove workarounds that copied a custom id into `aria-controls`, `aria-labelledby` or `aria-describedby` by hand.

## Disabled triggers rendered `asChild`

A disabled `Toggle`, `ToggleGroupItem` or `CheckboxRoot` now ignores a user click even when it renders `asChild` onto an element that has no native `disabled` behaviour, such as a `div` or a link. In v2 only the native `disabled` attribute blocked the click, so those elements still toggled.

If you relied on a disabled `asChild` control still reacting to clicks, drop `disabled` and express the state another way. Programmatic changes through the composables (`toggle()`, `setChecked()`) are not guarded by `disabled`.

## Calendar views

`MonthPicker`, `MonthRangePicker`, `YearPicker` and `YearRangePicker` are gone. `Calendar` and `RangeCalendar` now carry a `view` (`day` | `month` | `year`, bindable as `v-model:view`) and a `granularity` that fixes what a selection means. A month picker is `<CalendarRoot granularity="month">`, a year range picker is `<RangeCalendarRoot granularity="year">`, and a day calendar can drill up to its month and year grids through the new `CalendarView` / `CalendarViewTrigger` parts (and their `RangeCalendar*`, `DatePicker*`, `DateRangePicker*` equivalents). Selecting a cell in a view coarser than the granularity moves the placeholder and drills down; selecting at the granularity commits.

| v2 | v3 |
| --- | --- |
| `MonthPickerRoot` | `CalendarRoot granularity="month"` |
| `YearPickerRoot` | `CalendarRoot granularity="year"` |
| `MonthRangePickerRoot`, `YearRangePickerRoot` | `RangeCalendarRoot granularity="month"` / `"year"` |
| `MonthPicker<Part>`, `YearPicker<Part>` | `Calendar<Part>` |
| `MonthRangePicker<Part>`, `YearRangePicker<Part>` | `RangeCalendar<Part>` |
| `isMonthDisabled`, `isYearDisabled` | `isDateDisabled` (called only for cells at the `granularity`, with that unit as its second argument) |
| `isMonthUnavailable`, `isYearUnavailable` | `isDateUnavailable` |
| `maximumDays`, `maximumMonths`, `maximumYears` | `maximumLength` (counted in units of `granularity`: `:maximum-days="7"` on a day calendar becomes `:maximum-length="7"`). `maximumDays` is removed from `RangeCalendarRoot`, `DateRangePickerRoot` and `useDateRangePicker()` |
| `CalendarCell :date`, `RangeCalendarCell :date` | `:value` |
| `CalendarCellTrigger :day :month`, `RangeCalendarCellTrigger :day :month` | `CalendarCellTrigger :value` + `CalendarGrid :value="page.value"` |
| `MonthPickerCellTrigger :month`, `YearPickerCellTrigger :year` | `CalendarCellTrigger :value` |
| cell trigger slot `dayValue` / `monthValue` / `yearValue` | `cellValue` |
| `grid` slot prop as a single object (month and year pickers) | `grid` is always an array of pages; iterate it |
| `nextPage` / `prevPage` `(placeholder) => DateValue` | unchanged signature, with the view as an additive second argument; the root function is used only in the `granularity` view |
| `data-selected="true"`, `data-selection-start="true"` … | emitted as empty strings; presence selectors (`[data-selected]`, `data-[selected]:`) are unaffected |

The `DatePicker` and `DateRangePicker` roots forward `view`, `defaultView`, `maxView`, `yearsPerPage` and `columns` and emit `beforeUpdate:view` / `update:view` with the calendar's change details; they do not expose the calendar `granularity` (that name already belongs to the field's time granularity, and a field edits full dates), so month or year pickers use `Calendar` / `RangeCalendar` directly.

Every `CalendarGrid` (and `RangeCalendarGrid`, `DatePickerGrid`, `DateRangePickerGrid`) in the day view needs the page it renders as `:value="page.value"`. The cell triggers no longer receive the month themselves, so a grid without `value` cannot mark the leading and trailing days of the neighbouring months as `data-outside-view`.

Type and import names follow the same mapping as the parts: `MonthPickerRootProps` becomes `CalendarRootProps`, `YearRangePickerRootEmits` becomes `RangeCalendarRootEmits`, and so on. The namespaced `MonthPicker.*`, `MonthRangePicker.*`, `YearPicker.*` and `YearRangePicker.*` objects from `reka-ui/namespaced` are gone too; use `Calendar.*` and `RangeCalendar.*`.

The keyboard shortcuts are unchanged: in the day view Home / End move within the week, PageUp / PageDown by a month and Shift+PageUp / Shift+PageDown by a year; in the month and year views PageUp / PageDown move by a page, as they did in the month and year pickers.

Change events on these roots now follow the [details contract](#change-events-carry-details): `update:modelValue`, `update:placeholder` and `update:view` receive a `ChangeEventDetails<CalendarChangeReason>` second argument (reasons: `cell-press`, `cell-keydown`, `view-drill`, `view-trigger`, `page-navigation`, `focus-navigation`; `escape-key` on ranges) and are preceded by a cancellable `beforeUpdate:*` emit.

```vue
<MonthPickerRoot v-slot="{ grid }"> <!-- [!code --] -->
  <MonthPickerGrid> <!-- [!code --] -->
    <MonthPickerGridBody> <!-- [!code --] -->
      <MonthPickerGridRow v-for="(row, i) in grid.rows" :key="i"> <!-- [!code --] -->
        <MonthPickerCell v-for="month in row" :key="month.toString()" :date="month"> <!-- [!code --] -->
          <MonthPickerCellTrigger :month="month" /> <!-- [!code --] -->
<CalendarRoot v-slot="{ grid }" granularity="month"> <!-- [!code ++] -->
  <CalendarGrid v-for="page in grid" :key="page.value.toString()" :value="page.value"> <!-- [!code ++] -->
    <CalendarGridBody> <!-- [!code ++] -->
      <CalendarGridRow v-for="(row, i) in page.rows" :key="i"> <!-- [!code ++] -->
        <CalendarCell v-for="month in row" :key="month.toString()" :value="month"> <!-- [!code ++] -->
          <CalendarCellTrigger :value="month" /> <!-- [!code ++] -->
```

### Matchers and paging apply at the granularity

`isDateDisabled` and `isDateUnavailable` are called only for cells at the `granularity`: day cells in a day calendar, month cells in a `granularity="month"` calendar. The views coarser than the granularity are navigation. Their cells are disabled only by `minValue`, `maxValue` and `disabled`, they never call your matchers, and they show no selection state. So a day matcher such as `isWeekend` keeps working once you add views: it does not disable a month because the 1st of that month is a Sunday. In the same way, a `nextPage` / `prevPage` function on the root is used only in the `granularity` view, and the month and year views page by a year and by `yearsPerPage`. A `nextPage` / `prevPage` on a `CalendarNext` / `CalendarPrev` part applies in every view; place the part inside a `CalendarView` to limit it to one view.

### Adding views to a day calendar

The views are optional, and a calendar without them is unchanged. To let users drill up from the days to the months and years, wrap each grid in a `CalendarView`, move the `v-slot` from the root to each `CalendarView` (its slot passes the `grid` of that view), and replace `CalendarHeading` with a `CalendarViewTrigger`. If you built your own switcher around a `Calendar` and a `MonthPicker` / `YearPicker` with `v-if`, this replaces it. The [view switching example](/examples/date-picker-view-switching) shows a complete calendar.

```vue
<CalendarRoot v-model="date">
  <CalendarHeader>
    <CalendarPrev />
    <CalendarHeading /> <!-- [!code --] -->
    <CalendarViewTrigger /> <!-- [!code ++] -->
    <CalendarNext />
  </CalendarHeader>
  <CalendarView v-slot="{ grid, weekDays }" view="day"> <!-- [!code ++] -->
    <CalendarGrid v-for="month in grid" :key="month.value.toString()" :value="month.value">
      <!-- the existing day grid -->
    </CalendarGrid>
  </CalendarView> <!-- [!code ++] -->
  <CalendarView v-slot="{ grid }" view="month"> <!-- [!code ++] -->
    <CalendarGrid v-for="page in grid" :key="page.value.toString()" :value="page.value"> <!-- [!code ++] -->
      <CalendarGridBody> <!-- [!code ++] -->
        <CalendarGridRow v-for="(row, i) in page.rows" :key="i"> <!-- [!code ++] -->
          <CalendarCell v-for="month in row" :key="month.toString()" :value="month"> <!-- [!code ++] -->
            <CalendarCellTrigger :value="month" /> <!-- [!code ++] -->
          </CalendarCell> <!-- [!code ++] -->
        </CalendarGridRow> <!-- [!code ++] -->
      </CalendarGridBody> <!-- [!code ++] -->
    </CalendarGrid> <!-- [!code ++] -->
  </CalendarView> <!-- [!code ++] -->
  <!-- a third CalendarView with view="year" has the same shape -->
</CalendarRoot>
```

The `CalendarViewTrigger` shows the heading of the active view (`September 2026`, `2026`, `2020 - 2031`) and switches to the next coarser view, up to `maxView`. Selecting a month or year cell drills back down. Bind `v-model:view` to control the view, or set `defaultView` to start on another one.

## `by` comparison functions receive every value

A comparison function passed as `by` (on `ListboxRoot`, `ComboboxRoot` and `SelectRoot`) now runs for every value, strings included. In v2 string values were always compared with `===` and the function was only called for objects, so a case-insensitive `by` never matched string options. A function that assumes objects (`a.id === b.id`) must now guard for strings when the list mixes both. `by` is read once at setup, as before; changing it after mount has no effect.

## Listbox keyboard handling

Keyboard navigation in `ListboxContent`, `ListboxFilter`, `ComboboxInput` and `AutocompleteInput` now goes through one intent resolution. Most keys behave as before; these changed:

- **PageUp / PageDown** move the highlight to the first / last item and prevent the browser default, in `ListboxContent` and in the filter input. In v2 neither handled them, so they scrolled the listbox container (or the page).
- **Arrow keys while a filter has focus.** ArrowLeft and ArrowRight always stay with the text input (caret movement, Shift selection), even in a `horizontal` listbox. ArrowUp, ArrowDown, Home and End still move the highlight from the filter. `ListboxContent` no longer prevents the default of arrow keys while a filter owns the keyboard.
- **Typeahead** no longer receives navigation keys. In v2 an arrow or Home/End press was also appended to the typeahead search.
- **Typeahead** finds accented text when the accents are not typed: `e` stops at both `Espagne` and `Égypte`. In v2 it skipped `Égypte`. An accent that is typed still has to match. Select, Menu, Menubar, Tree and TagGroup do the same.

Two additions come with it:

- `getNavigationIntent` on `ListboxRoot` decides what a keydown means. Return `'first' | 'last' | 'prev' | 'next'` to move, `'select'` to select the highlighted item as Enter does, `null` to opt the key out (for Enter this also skips the selection), or `undefined` to keep the default mapping. Use it for command-palette keys such as Ctrl+N / Ctrl+P. The filter input never hands it unmodified printable keys, so typing is never swallowed. Space on a focused item already selects that item, and a `'select'` intent for Space does not select it a second time. `ComboboxRoot` and `AutocompleteRoot` accept it too: there a `'next'` or `'prev'` intent also opens a closed popup, as ArrowDown and ArrowUp do.
- `textValue` on `ListboxItem` sets the text the root's label registry records for the item, and defaults to the item's text content. Set it when the visible content is not plain text (an icon, a component that updates on its own).

The `update:modelValue` and `beforeUpdate:modelValue` events of `ListboxRoot` are now typed as `T | T[] | undefined`: an array with `multiple`, and `undefined` when a single selection is cleared. A handler typed for a single `T` may need widening; the runtime payload is unchanged.

## Listbox filtering

`ListboxRoot` has a new, opt-in `filter` prop. Nothing changes until you pass one: without it (or with `null`) the listbox filters nothing, and a list you already filter by hand from the `ListboxFilter` value keeps working as in v2. With a filter function, for example `contains` from `useFilter({ sensitivity: 'base' })`, items whose text does not match the `ListboxFilter` value are not rendered, a group whose items all fail to match is hidden, and keyboard navigation, typeahead and select-all only see the matching items. In a `ListboxVirtualizer`, the filter runs over `options` (matching `textContent(option)`), so a filtered-out option takes no virtual index. See [Filtering](../components/listbox#filtering). `ComboboxRoot` and `AutocompleteRoot` filter through the same mechanism, on by default; see [Combobox and Autocomplete filtering](#combobox-and-autocomplete-filtering).

One case breaks: a wrapper that already forwarded its own `filter` prop to `ListboxRoot`, such as a `Command` wrapper with a cmdk-style `filter(value, search, keywords)`. v2 ignored it; v3 calls it as `(text, search, value) => boolean` for every item. Stop forwarding it if the wrapper filters by itself, or rewrite it to the v3 signature.

## Combobox and Autocomplete filtering

`ComboboxRoot` and `AutocompleteRoot` have a `filter` prop and run it through the shared Listbox filter. Without it they match items with `useFilter`'s `contains` (case and accent insensitive), as in v2. Pass a function `(text, search, value) => boolean` to change how items match, or `null` to turn client filtering off. The `ignoreFilter` prop (and the `ignoreFilter` option of `useComboboxRoot()`) is removed: use `:filter="null"`. A bound `:ignore-filter="flag"` becomes `:filter="flag ? null : undefined"`; where it was combined with a custom filter, `:filter="flag ? null : myFilter"`.

```vue
<ComboboxRoot ignore-filter /> <!-- [!code --] -->

<ComboboxRoot :filter="null" /> <!-- [!code ++] -->
```

What changed:

- **A virtualized combobox now filters.** In v2 `ComboboxVirtualizer` turned filtering off, so its `options` had to be filtered by hand. The root's filter now runs over `options`, matching `textContent(option)` or, without `text-content`, the option's string form. A list you still filter yourself keeps working when the two agree, but an object option without `text-content` stringifies to `[object Object]` and never matches. Set `:filter="null"` on a virtualized combobox you filter yourself, or drop your own filtering and pass the full list with `text-content`.
- **A filtered-out item stays mounted** and renders nothing, instead of being unmounted. Its slot content keeps its state, and the item keeps its entry in the label registry. A group whose items all fail to match stays mounted with `hidden`, as in v2.
- **`filtered`** on the root's template ref is now `{ search, active, count }`, the Listbox filter state. The v2 `{ count, items, groups }` maps were keyed by internal item ids; use `count` for an empty state.

## Combobox and Autocomplete roots

`ComboboxRoot` and `AutocompleteRoot` are built on `useComboboxRoot()` and no longer render a `ListboxRoot` component inside. The DOM is the same: the root still renders one element, which receives your attributes.

- **One context.** The root provides one object as both the Combobox and the Listbox root context, so `injectListboxRootContext()` inside a combobox returns the same object as `injectComboboxRootContext()`. Custom parts built on `injectComboboxRootContext()`: `allItems`, `allGroups` and `ignoreFilter` are gone (use `filterState.value.count` and `filter.value === null`), `filterState` is `{ search, active, count }`, `onOpenChange(value, reason?, event?)` returns a boolean instead of a promise, `highlightedElement` holds `null` instead of `undefined` when nothing is highlighted, and assigning `modelValue.value` still works but reports `'imperative-action'`. Use `setModelValue(value, reason?, event?)` to pass a reason. On `injectAutocompleteRootContext()`, `modelValue` is read-only; call `onModelValueChange(value, reason?, event?)`.
- **Content ids** derive from the root's id: `reka-combobox-v-0-content` instead of `reka-combobox-content-v-1`, and `reka-autocomplete-v-0-content` for Autocomplete. The input's and the trigger's `aria-controls` point at it from the first render; in v2 they stayed empty until the content first mounted. Selectors and snapshots that hard-code the old ids need updating.
- **`ComboboxInput` and `AutocompleteInput` render the input themselves** instead of wrapping `ListboxFilter`. The rendered `<input>` and its attributes are unchanged. Tests that look up `ListboxRoot` or `ListboxFilter` with `findComponent` inside a combobox no longer find them.
- **`v-model:search-term` on `ComboboxRoot` warns in development.** The root has had no `searchTerm` model since v2, where the typed text became `v-model` on `ComboboxInput` (see the [v2 migration guide](./migration#combobox)). Vue passes the unknown binding through as attributes, so a search driven by it never runs and nothing says why. v3 logs a console warning when `search-term` or `update:search-term` reaches `ComboboxRoot`. Move the binding to the input: `<ComboboxInput v-model="searchTerm" />`.
- **`update:modelValue` is typed by `multiple`**: `T[]` when `multiple` is set, `T | null` when it is absent (`ComboboxCancel` emits `null`), either while it is a plain `boolean`. The runtime payload is unchanged.
- **`modelValue` and `defaultValue` accept `null`** (`T | T[] | null`, v2: `T | T[]`), so the `null` a clear emits can be bound back: `v-model` on a `ref<string | null>` type-checks even when `T` is pinned to `string`. Type-only; the same holds for `useComboboxRoot()`'s `modelValue`, `defaultValue` and `setModelValue`.
- **`null` is the empty value, and `''` items are allowed.** In v2 a `ComboboxItem` (and so an `AutocompleteItem`) with `value=""` threw, because `''` was the sentinel that cleared the selection. Now `null` is the empty value and an item can have `value=""`. Unlike Select, a selected `''` is a value like any other: the item is marked selected, the input shows its text through `displayValue`, and a `Field` counts it as filled. It still submits `''`, so `required` reports it missing. A `ComboboxItem` with a `null` value is allowed and sets the model to `null` when pressed; `value` is now optional and defaults to `null`. Inside a `Field`, `null` and `''` are different values for `dirty` (an unset value counts as `null`), where v2 compared them as equal. With `multiple`, `''` and `null` are ordinary entries of the array (a `null` entry no longer throws in the hidden inputs), `[]` is empty, and any selection satisfies `required`; v2 marked every hidden input `required`, so an array holding `''` could not be submitted. A single value of `0` or `false` now shows its string form in the input without a `displayValue` (v2 showed an empty input). An `AutocompleteRoot` value stays the input text, where `''` is empty.

  The keyboard now clears the value too. Emptying the input of a single combobox sets the value to `null` (reason `'input-clear'`); a `multiple` selection is kept, and so is the value when the input is inside the popup. Escape on a closed combobox sets the value to `null` (`[]` with `multiple`) and empties the input (reason `'escape-key'`), and stops the Escape when it cleared something, so a surrounding dialog stays open. While the popup is open, Escape only closes it, as before. In v2 neither key cleared the value. Both are cancellable in `beforeUpdate:modelValue`; to keep the old behaviour, cancel when `details.reason` is `'input-clear'` or `'escape-key'`. `ComboboxChangeReason` gains both reasons.

  Before, a "None" option needed a sentinel, and code checked for `''`:

  ```vue
  <script setup lang="ts">
  const fruit = ref('')
  const isEmpty = computed(() => fruit.value === '' || fruit.value === '__none__')
  </script>

  <template>
    <ComboboxItem value="__none__">
      None
    </ComboboxItem>
  </template>
  ```

  After, `null` is the empty value:

  ```vue
  <script setup lang="ts">
  const fruit = ref<string | null>(null)
  const isEmpty = computed(() => fruit.value == null)
  </script>

  <template>
    <ComboboxItem :value="null">
      None
    </ComboboxItem>
  </template>
  ```

  To find what to change, search for empty-string checks and initial values on the models bound to a `ComboboxRoot`: `grep -rnE "ref(<[^>]*>)?\\(''\\)|= ''|=== ''|!== ''|default-value=\"\"|:default-value=\"''\"" --include='*.vue' --include='*.ts' src`, then keep only the ones that feed a `ComboboxRoot` `v-model` / `default-value` or compare its value (the `ComboboxInput` text is a string and keeps `''`). Initial `''` values keep an empty input unless a `ComboboxRoot` `displayValue` returns text for `''`; switch them to `null` when convenient. A `=== ''` check for "nothing selected" must also accept `null`, which a clear emits, and a `!== ''` check for "something selected" must also exclude it (`value != null && value !== ''`). A `displayValue` on `ComboboxInput` is called with `null`, so it must handle `null`. A sentinel item you wrote around the v2 throw (`value="__none__"`) can become `:value="null"`, but the form then submits `''` instead of the sentinel.
- **Focus on open and close depends on where the input is** ([#2034](https://github.com/unovue/reka-ui/issues/2034)). In v2 every open request focused `ComboboxInput`. Now:
  - With the input outside `ComboboxContent`, a mouse or pen press on `ComboboxTrigger` moves focus to the input without the trigger taking it first. A touch press, a keyboard press on the trigger and a custom part's `onOpenChange(true)` no longer focus the input. Closing no longer moves focus to the trigger when it was inside the content; the combobox does not restore focus, so focus inside content that unmounts is lost.
  - With the input inside the content, opening still focuses the input, but a touch press focuses the content instead, so no on-screen keyboard opens. Closing still returns focus to the trigger when focus was inside the content (or lost with it); focus on another control outside stays there. A content kept mounted with `:unmount-on-hide="false"` now focuses its input on every open; with `position="popper"` v2 left focus on the trigger.
  - **New:** `initialFocus` and `finalFocus` on `ComboboxContent` take `false`, `true`, an element or a function. `:initial-focus="false"` keeps focus where it was when the content opens, which is what #2034 asked `autoFocus` to do. `autoFocus` on `ComboboxInput` still only focuses the input when it mounts, like the native attribute.

  A custom part that opened the combobox with `onOpenChange(true)` and relied on the input getting focus should focus it itself, only when `onOpenChange` returned `true` and after a `nextTick` (an input rendered conditionally mounts then): `if (rootContext.onOpenChange(true)) nextTick(() => rootContext.inputElement.value?.focus())`. To move focus to the trigger on close with the input outside, as v2 did when focus was inside the content, pass the trigger element as `:final-focus`. Unlike v2, an element passed there is focused on every close, even when focus has moved on to another control.
- **New:** `displayValue` on `ComboboxRoot` sets the input text for the selected value when `ComboboxInput` has no `displayValue` of its own. On `AutocompleteRoot` it sets the text a selected item writes into the value.
- **An object value with a `label` key shows that label in the input.** In v2 the input of a combobox bound to objects stayed empty unless `displayValue` was set. Now, when neither `ComboboxInput` nor `ComboboxRoot` has a `displayValue`, a selected object such as `{ id: 1, label: 'Apple' }` shows `Apple`. `displayValue` still wins, so a combobox that sets it is unchanged. The label is written to the input as any selected text is, so a `v-model` on `ComboboxInput` receives it. To keep the input empty for such objects, pass `:display-value="() => ''"`.
- **New:** `items` on `ComboboxRoot` takes your data (an array of items, an array of `{ items }` groups, or a collection made with `createComboboxItems(data, { getValue, getLabel })`) as the source of the selected value's label, so the input is right before the first open and in server-rendered HTML. A collection lets the model hold ids while the input shows names. The `ComboboxItem`s still render and filter the list. See [Listing the items as data](../components/combobox.md#listing-the-items-as-data).
- **New:** `ComboboxValue` renders the text of the selection (the labels joined with a comma when `multiple`, or its `placeholder`) without an element of its own, and its slot gives `modelValue` and `selectedLabels` for chips.

## Color values are `Color` objects

`ColorAreaRoot`, `ColorFieldRoot` and `ColorSliderRoot` now emit a `Color` object instead of a hex string. A `Color` is a plain object in one color space, such as `{ space: 'hsl', h: 217, s: 91, l: 60, alpha: 1 }`. Each component emits it in the space it edits: the `colorSpace` prop, or the space that holds the edited channel (`rgb` for `red`, `hsb` for `brightness`). The hex string could not hold the hue of a grey or anything finer than one 8-bit step, so v2 kept that precision in hidden internal state; in v3 the emitted value carries it, and components that share one `v-model` no longer drift.

What changed:

- `update:modelValue`, `beforeUpdate:modelValue`, `change` and `changeEnd` carry a `Color`. `update:color` is unchanged and carries the same `Color` as `update:modelValue`.
- `modelValue` and `defaultValue` still accept a color string, so `v-model` on a `ref('#3b82f6')` keeps working, but after the first change the ref holds a `Color`. Code that uses the bound value as a string (template text, a CSS `background`, a string comparison, an API payload) must format it.
- The new `update:hex` event (and `onHexUpdate` on the composables) emits the hex string after each change. It is lossy, so do not feed it back into `v-model` when you need the hue of greys to survive. Forms still submit hex through the hidden input.
- An update fires only when the color actually changes, compared structurally with `isEqualColor` (now exported). The v2 exception where `ColorAreaRoot` and `ColorSliderRoot` re-emitted an unchanged hex string for a change finer than hex precision is gone: such a change emits a `Color` that differs from the previous one.
- `ColorFieldRoot` now emits `change` and `changeEnd` too, both after each committed change. On every component `changeEnd` fires only when the interaction changed the color and the model holds the result: a drag that returns to its start, or an update a controlled parent rejects, reports nothing. With a controlled `modelValue`, `changeEnd` fires once the parent has applied the update, after it re-renders.
- `ColorAreaRoot` derives its thumb from the model, so a controlled parent that rejects an update keeps the thumb in place. It takes a `dir` prop and inherits the direction from `ConfigProvider`, so under `dir="rtl"` its x axis, arrow keys, thumb and gradient are mirrored.
- Keyboard steps in `ColorAreaRoot` and channel steps in `ColorFieldRoot` snap to the step grid, so a channel at 11.1 steps to 12. A custom `step` on `ColorFieldRoot` snaps to multiples of that step.
- `ColorSwatchPickerRoot` and `ColorSwatchPickerItem` accept a `Color` object as well as a string, and compare values structurally: a model of `'#ff0000'` selects an item whose value is `{ space: 'hsl', h: 0, s: 100, l: 50, alpha: 1 }`. The picker still emits the selected item's value as declared.
- The root contexts expose `color`, `xValue` and `yValue` as read-only computeds.

```vue
<script setup lang="ts">
import type { Color } from 'reka-ui' // [!code ++]
import { ColorAreaArea, ColorAreaRoot, ColorAreaThumb, colorToHex, normalizeColor } from 'reka-ui'
import { computed, ref } from 'vue'

const color = ref('#3b82f6') // [!code --]
const color = ref<string | Color>('#3b82f6') // [!code ++]
const hex = computed(() => colorToHex(normalizeColor(color.value))) // [!code ++]
</script>

<template>
  <ColorAreaRoot v-slot="{ style }" v-model="color">
    <ColorAreaArea :style="style">
      <ColorAreaThumb />
    </ColorAreaArea>
  </ColorAreaRoot>
  <span>{{ color }}</span> <!-- [!code --] -->
  <span>{{ hex }}</span> <!-- [!code ++] -->
</template>
```

If the app stores a hex string and you accept the precision loss, keep the string and update it from `update:hex`: `:model-value="hex" @update:hex="hex = $event"`. `update:hex` follows every model update, and a move finer than one 8-bit step still updates the model, so it can repeat the same string. Compare against the previous value before doing anything costly with it.

The color utilities changed with the model. `convertToHsl` and `convertToHsb` convert between HSL and HSB directly and keep the hue of a grey. The channel and gradient helpers are no longer exported; see [Color utilities removed from the package root](#color-utilities-removed-from-the-package-root). The red, green and blue slider gradients use the color's real channel values for HSL and HSB colors instead of a fixed 128, and `parseColor` accepts `hsv()` as documented.

`ColorSliderTrack`'s gradient now runs from the slider's minimum to its maximum: bottom to top on a vertical slider (top to bottom when it is also `inverted`), and right to left on a horizontal slider when exactly one of `inverted` and right-to-left is set (the direction is inherited from `ConfigProvider`). In v2 it always ran left to right, so it did not match the thumb on those sliders. Remove any CSS that rotated or flipped the track to compensate.

`ColorFieldInput` now validates on commit. When Enter or blur rejects text that does not parse (a color string, or a number with a `channel`), the text still reverts to the current color, and the input gets `aria-invalid="true"` and the input and `ColorFieldRoot` get `data-invalid`. They stay until an edit parses or a later change commits; partial input while typing is never flagged.

## ColorArea exposes one range input per channel

`ColorAreaThumb` now renders two visually hidden `<input type="range">` elements, one per channel, after its slot content. In v2 the thumb was a single `role="slider"` that held only the x channel (the y channel was free text in `aria-valuetext`, and `aria-orientation` was always `horizontal`), and `ColorAreaArea` had `role="application"`.

- Each input is named after its channel ("Saturation", "Lightness"), has its own value, `min`, `max` and `aria-orientation` (`horizontal` for x, `vertical` for y), and reports the other channel as context in `aria-valuetext` ("50, Lightness 40").
- Focus goes to the inputs, not the thumb. One input is in the tab order; an arrow key moves focus to the input of the axis it changes. Pointer, keyboard and right-to-left behaviour are unchanged.
- `ColorAreaThumb` no longer has `role`, `tabindex`, `aria-label`, `aria-valuenow`, `aria-valuetext`, `aria-roledescription` or `aria-orientation`. `ColorAreaArea` no longer has `role`, `aria-roledescription` or `aria-disabled`; `ColorAreaRoot` keeps `aria-disabled`, and every part keeps `data-disabled`.
- Focus styles on the thumb (`:focus`, `focus:`) never match now. Use `:focus-within` / `focus-within:` on the thumb or the area, or `:has(:focus-visible)` for keyboard focus only. With `<ColorAreaThumb as-child>` the inputs render next to your element (placed at the thumb's position), not inside it, so put the focus style on `ColorAreaArea`.
- Enter on a channel input does not submit an enclosing form, as with the v2 thumb.
- Tests that find the thumb with `getByRole('slider')` find two sliders now: select one by name (`getByRole('slider', { name: 'Saturation' })`). Tests that read the y value from the thumb's `aria-valuetext` read the y input's value instead.
- With `useColorArea()` directly, render the new `xInput` and `yInput` surfaces as `<input>` elements in the thumb and bind them with `setInputElement('x' | 'y', el)`. The thumb surface no longer carries the ARIA slider attributes.

```vue
<style>
.ColorAreaThumb:focus { /* [!code --] */
.ColorAreaThumb:focus-within { /* [!code ++] */
  outline: 2px solid black;
}
</style>
```

## Color utilities removed from the package root

The package root now exports the color utilities an app needs to work with the `Color` model: `parseColor`, `normalizeColor`, `isValidColor`, `isEqualColor`, `colorToHex`, `colorToString`, `convertToRgb`, `convertToHsl`, `convertToHsb`, `convertToOklch` and the `Color`, `RGBColor`, `HSLColor`, `HSBColor`, `OKLCHColor`, `ColorSpace`, `ColorChannel` and `ColorFormat` types. The channel and gradient helpers the Color components use internally are no longer exported:

| Removed | Replacement |
| --- | --- |
| `colorToRgb(color)`, `colorToHsl(color)`, `colorToHsb(color)` | `colorToString(color, 'rgb')`, `colorToString(color, 'hsl')`, `colorToString(color, 'hsb')` |
| `getChannelValue(color, channel)` | The property of the converted color: `hue` → `convertToHsl(color).h`, `saturation` → `convertToHsl(color).s` (or `convertToHsb(color).s` for an HSB color), `lightness` → `convertToHsl(color).l`, `brightness` → `convertToHsb(color).b`, `red`/`green`/`blue` → `convertToRgb(color).r`/`.g`/`.b`, `alpha` → `color.alpha * 100` |
| `setChannelValue(color, 'hue', 120)`, `setChannelValues(color, [...])` | Spread the converted color: `{ ...convertToHsl(color), h: 120 }` |
| `getChannelRange(channel)` | The fixed ranges: hue 0 to 360; saturation, lightness, brightness and alpha 0 to 100 (alpha is stored 0 to 1 on the `Color`); red, green and blue 0 to 255. All step by 1 |
| `getChannelName(channel)` | Your own (localized) label for the channel |
| `getAreaBackgroundStyle`, `getAreaGradient` | The `style` slot prop of `ColorAreaRoot`, bound to `ColorAreaArea` |
| `getSliderBackgroundStyle`, `getSliderGradient` | `ColorSliderTrack`, which sets the gradient for its channel and layout |

```ts
import { convertToHsl } from 'reka-ui' // was: import { getChannelValue, setChannelValue } from 'reka-ui'

const hue = getChannelValue(color, 'hue') // [!code --]
const hue = convertToHsl(color).h // [!code ++]
const shifted = setChannelValue(color, 'hue', hue + 30) // [!code --]
const shifted = { ...convertToHsl(color), h: (hue + 30) % 360 } // [!code ++]
```

## Template refs on parts

A template ref on a part now exposes the part's element and its documented methods, and nothing else. Every part exposes `element` and `$el`, both reading the same reactive ref to its rendered DOM element, next to the methods listed in its API reference. See [the element-first ref contract](../utilities/use-forward-expose#the-element-first-ref-contract).

What changed:

- **`$el` needs no migration.** `partRef.value.$el` still returns the part's element. It is now reactive: a `computed` that reads it re-runs when the part's root element changes (a `v-if`, an `as` change, an `asChild` child swap). In v2 it was a snapshot that could point at a removed element. `partRef.value.element` returns the same element.
- **`element` is `null` when the part renders no element** (a closed `DialogContent`, an unmounted `PopoverContent`). `$el` then falls back to the placeholder comment node Vue renders, as in v2, so VueUse's `unrefElement(partRef)` and `useEventListener(partRef, …)` receive a node and never the component itself. Check `element` when you need to know whether the part is rendered.
- **Props are no longer readable from a part ref.** In v2, `partRef.value.disabled` or `partRef.value.modelValue` returned the part's prop value. This was never documented and is now `undefined`. Read the value from the state you pass to the part. In development, the first such read logs a warning that names the part and the prop.
- **Methods are no longer forwarded through `as` / `asChild`.** In v2, when a part rendered your component through `as` or `asChild`, the methods your component exposed were also reachable on the part's ref. Put a ref on your own component to call them. The methods a part documents (`validate`, `scrollTop`, `highlightItem`, …) are unchanged.
- **Components passed to `asChild` should expose `element`.** A component with a single root element works without changes. A component with several root nodes, a root that changes with `v-if`, or a target on an inner element should call `useForwardElement()` and `defineExpose(expose)`, and bind `forwardRef` on the element the part should target. Without it, Reka UI falls back to the component's `$el`, which Vue does not keep up to date.
- **Carousel parts follow the same contract.** The Carousel family was added in v2.12 and is not in `3.0.0-alpha.0`. In v2.12 a ref on `CarouselRoot`, `CarouselViewport`, `CarouselContent`, `CarouselItem`, `CarouselPrevious`, `CarouselNext`, `CarouselIndicatorGroup`, `CarouselIndicator` or `CarouselAutoplayToggle` also returned the part's props and the methods of a component it rendered through `as` / `asChild`. In v3 these refs expose only `element` and `$el`; no Carousel part has exposed methods. `$el` returns the same element as in v2.12. Use the `CarouselRoot` slot's `scrollTo`, `scrollPrev`, `scrollNext`, `play` and `stop` to drive the carousel.
- **`SliderAreaArea`, `SliderAreaRegion`, `SliderAreaThumb` and `ScrollAreaVirtualizer` follow the same contract.** These parts were added in v2.12 and are not in `3.0.0-alpha.0`. In v2.12 their refs also returned the part's props, and the `SliderArea` parts also returned the methods of a component they rendered through `as` / `asChild`. In v3 the `SliderArea` part refs expose only `element` and `$el`. The `ScrollAreaVirtualizer` ref exposes `element`, `$el` and `virtualizer`, the TanStack Virtual instance, which works as before (`list.value?.virtualizer.scrollToIndex(index)`). `$el` returns the same element as in v2.12.
- **`useForwardExpose` is deprecated.** It keeps its v2 behavior and logs a one-time warning in development. Replace it with `useForwardElement`, imported from `reka-ui`:

```vue
<script setup lang="ts">
import { useForwardElement } from 'reka-ui'

const { forwardRef } = useForwardExpose() // [!code --]
const { forwardRef, expose } = useForwardElement() // [!code ++]
defineExpose(expose) // [!code ++]
</script>
```

If the component already calls `defineExpose({ ... })`, wrap the object in `mergeExpose(expose, { ... })`.

`useForwardExpose` also forwarded the methods of the part a wrapper renders. A wrapper whose callers rely on them, for example a `ResizablePanel` around `SplitterPanel` whose callers call `collapse()` or `getSize()`, has to re-expose them from a template ref on the inner part:

```vue
<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import { mergeExpose, SplitterPanel, useForwardElement } from 'reka-ui'
import { shallowRef } from 'vue'

const panel = shallowRef<InstanceType<typeof SplitterPanel>>()
const { forwardRef, expose } = useForwardElement()

// `SplitterPanel` is the root here, and an element keeps only one `ref`,
// so a single function ref feeds both the element and the methods.
function setPanel(instance: Element | ComponentPublicInstance | null) {
  forwardRef(instance)
  panel.value = (instance ?? undefined) as InstanceType<typeof SplitterPanel> | undefined
}

defineExpose(mergeExpose(expose, {
  collapse: () => panel.value?.collapse(),
  expand: () => panel.value?.expand(),
  getSize: () => panel.value?.getSize(),
}))
</script>

<template>
  <SplitterPanel :ref="setPanel">
    <slot />
  </SplitterPanel>
</template>
```

## Modal layers no longer touch `<body>`

Modal overlays work differently in v3. A modal layer (a modal `Dialog`, `AlertDialog`, `Drawer`, `Popover`, `DropdownMenu` or `ContextMenu`, an open `Select`, and any content with `disableOutsidePointerEvents`) no longer sets `pointer-events: none` on `<body>`, and the page scroll lock no longer adds `padding-right` or a `--scrollbar-width` variable.

### Outside pointer interaction

The page is now blocked by a transparent internal backdrop that the layer renders right below itself: a `position: fixed` `<div data-reka-internal-backdrop role="presentation">` covering the viewport. It takes the `z-index` of the layer (of its positioning wrapper for floating content, or of the fixed container around a scrollable dialog), so it covers page content with a lower `z-index`, such as a sticky header. A press on it is an outside press, so it closes the layer, as before. `<body>` keeps its own `pointer-events`. A non-portaled layer inside an element that contains fixed elements (`transform`, `filter`, `backdrop-filter`, `contain: paint`, `will-change: transform`) gets its backdrop in `<body>` instead, with a hole over the layer.

- **Only content above the layer's own `z-index` stays interactive.** An element in the root stacking context whose `z-index` is higher than the layer's (a chat launcher or a cookie banner at `z-index: 2147483647`, a toast viewport above your overlays) can be clicked while a modal layer is open. Page content at or below the layer's `z-index` is covered, as in v2. In v2 the whole page was unclickable, whatever its `z-index`.
- **A modal `Dialog` or `Drawer` closes only on its own backdrop.** A press on the internal backdrop, on `DialogOverlay` / `DrawerBackdrop`, or on a container around the content closes it; a press on an element stacked above the backdrop does not. Popovers and menus close on any outside press, as before.
- **A modal `Popover` or `DropdownMenu` keeps its trigger reachable.** The trigger is cut out of the backdrop, so pressing it toggles the layer closed instead of hitting the backdrop. The `Combobox` input is cut out in the same way.
- **A modal `ContextMenu` trigger area is covered by the backdrop.** In v2 the trigger kept `pointer-events: auto`, so a left click on it while the menu was open also clicked what was under it (a link, a card's own action). A press there now only closes the menu. A right click there closes it and opens it again at the new point. With `modal: false` the page, the trigger area included, stays interactive as before.
- **Layers below a modal layer stay inert.** A non-modal popover that is open under a modal dialog still gets `pointer-events: none` (and so does its positioning wrapper) until the dialog closes, whatever its `z-index`.

What to check in your code:

- **Styles or tests that read `body.style.pointerEvents`.** Nothing sets it any more. To detect an open modal layer, query `[data-reka-internal-backdrop]`, or check the component's `data-state="open"`. A test that asserted `document.body.style.pointerEvents === 'none'` now asserts that the backdrop exists.
- **Workarounds that restored `pointer-events: auto`** on `<body>` or on a third-party widget so it stayed clickable next to a dialog: remove them. If the widget sits *below* the backdrop in the stacking order, give it a higher `z-index` than your overlay content.
- **Tests that click an arbitrary element to dismiss a modal `Dialog`.** Press the overlay, the backdrop (`[data-reka-internal-backdrop]`) or `document.body` instead. In a real browser, a click "on" an element under a modal layer lands on the backdrop; with Playwright, pass `force: true` to click through the actionability check.
- **CSS that targets the overlay's direct sibling** (`.overlay + .content`): the backdrop now sits between them. Use `~` or a class.
- **Page chrome with a higher `z-index` than your overlays.** A sticky header at `z-index: 50` stays clickable over a dialog whose content has `z-index: 10`. Give your app root its own stacking context, so nothing inside it can rise above overlays portaled to `<body>`:

  ```css
  #app {
    isolation: isolate;
  }
  ```

### Page scroll lock

`useBodyScrollLock` (and every modal layer that uses it) is now an overflow-based lock:

- It hides the overflow of the element that scrolls the page (`<html>` when it is its own scroll container, `<body>` otherwise) instead of always `<body>`, and restores the original inline styles exactly when the last lock releases.
- It keeps the layout from shifting with `scrollbar-gutter: stable`. Where that is unsupported it pins `<body>`'s size and sets `data-reka-scroll-locked` on `<html>` instead. With overlay scrollbars (macOS, mobile) and on iOS it only hides the overflow. It never adds `padding-right` to `<body>`, never sets `--scrollbar-width` on `<html>`, and no longer intercepts `touchmove` on iOS.
- Nested and stacked overlays share one reference-counted lock. It applies and releases a macrotask after the change, so a hand-off between two overlays in the same tick does not unlock in between, and it waits for a lock that another library still holds instead of saving it as the page's original state.
- The lock only engages once the component has mounted, so server rendering never touches the page.
- A modal `Dialog`, `AlertDialog` or `Drawer` locks scroll whenever it is open, with or without an overlay part. In v2 only `DialogOverlay` / `DrawerOverlay` locked it, so a modal dialog without an overlay left the page scrollable and a `Drawer` with `modal="trap-focus"` and an overlay locked it. A `Drawer` with `modal="trap-focus"` no longer locks scroll.

What to check in your code:

- **`var(--scrollbar-width)`** in your styles: the variable is gone. Fixed-position elements no longer need the compensation that the variable fed, because the gutter stays reserved. Remove the `padding-right: var(--scrollbar-width)` / `right: var(--scrollbar-width)` rules.
- **Styles or tests that read `body.style.overflow` or `body.style.paddingRight`** while an overlay is open: read `getComputedStyle(document.body).overflowY` (or the `<html>` one when `<html>` scrolls), and expect no padding. In tests, the lock applies a macrotask after the overlay opens: wait with `vi.waitFor` or a short timeout before asserting.
- **`ConfigProvider`'s `scrollBody`**: `true` (the default) uses the behaviour above. `false` only hides the overflow, as before. `{ padding, margin }` still offsets `<body>` by the given amounts (`true` meaning the scrollbar width) and is the escape hatch if your layout relied on the v2 padding.
- **A modal dialog that should leave the page scrollable**: set `:modal="false"` (or `modal="trap-focus"` on a `Drawer`). Omitting the overlay no longer does it.

### `modal` defaults

The defaults do not change: `Dialog`, `AlertDialog`, `Drawer`, `DropdownMenu` and `ContextMenu` are modal, `Popover` is not, `Select` locks scroll and blocks outside pointer events (`bodyLock` and `disableOutsidePointerEvents` default to `true`) and `Combobox` does neither. `Menubar` menus stay non-modal.

## Menu wrapper contexts

These changes only affect custom parts and tests built on the contexts the menu wrappers provide. Components used through their props, events and `v-model` work as before.

- **Menubar root context.** On `injectMenubarRootContext()`, `modelValue` is now a readonly ref: assigning `modelValue.value` no longer opens or closes a menu. Call `onMenuOpen(value)`, `onMenuClose()` or `onMenuToggle(value)` instead. Each one accepts an optional reason and native event, and returns `false` when the change was cancelled or did not change the value.
- **`MenubarRoot` emit type.** `update:modelValue` is typed `[value: string, details: ChangeEventDetails<MenubarChangeReason>]`. v2 declared it as `[value: boolean]`, although the payload was always the open menu's value (`''` when every menu is closed). A wrapper that re-declares the emit needs the new tuple.
- **No inner `MenuRoot`.** `DropdownMenuRoot`, `ContextMenuRoot` and `MenubarMenu` provide the Menu contexts themselves, through `useDropdownMenu()`, `useContextMenu()` and `useMenubarMenu()`. A test that looked up a `MenuRoot` component under them finds nothing; assert on the wrapper root's events instead.
- **Dropdown ids are set by the root.** The `DropdownMenuRoot` context fills in `triggerId` and `contentId` up front, so a custom trigger or content that assigned them keeps the root's ids. Pass `id` to the part if you need a specific one.

## Form input contexts

These changes only affect custom parts built on the root contexts of the form-input families. Components used through their props, events and `v-model` work as before.

- **`modelValue` is read-only** on the `PinInputRoot`, `RatingRoot`, `TagsInputRoot`, `TagGroupRoot` and `EditableRoot` contexts, so assigning `modelValue.value` no longer changes the value. Call the context method instead:
  - PinInput: `setModelValue(value)` or `updateModelValueAt(index, value)` (both new).
  - Rating: `changeModelValue(value)`.
  - TagsInput: `onAddValue(text)`, `onRemoveValue(index)`, or the new `onAddValues(texts)` and `onClear()`.
  - TagGroup: `toggleSelection(value)`.
  - Editable: set `inputValue.value`, then call `submit()`.
- **Reasons and return values.** Those methods accept an optional reason and native event, and the ones that change the model return `false` when the change was cancelled or did not change the value. On TagGroup, `removeTags(value, withSelection, reason?, event?)` and the item context's `remove(event?)` take the same optional arguments.
- **NumberField** keeps a writable `modelValue` on its context. Assigning it now runs `beforeUpdate:modelValue` / `update:modelValue` with the `'imperative-action'` reason. `handleIncrease`, `handleDecrease`, `handleMinMaxValue` and `applyInputValue` take an optional trailing reason and native event; `applyInputValue` returns `false` when the change was cancelled or did not change the value, and the other three return nothing.

## TagsInput, PinInput and Editable events

In v2, `TagsInputRoot` and `PinInputRoot` kept a local copy of the model (a passive, deep `v-model`) and emitted `update:modelValue` from a watcher on the next tick, as did an uncontrolled `EditableRoot`. They now emit from the interaction, and a controlled model is owned by the parent, which changes the following:

- **TagsInput events.** `addTag` and `removeTag` now fire after `update:modelValue` (v2 fired them first), and do not fire when `beforeUpdate:modelValue` cancels the change. With `v-model` the bound array is already updated when they run; with `:model-value` and your own handler, `update:modelValue` is only a request, so read the tag from the event payload if the handler may not apply it. A cancelled add keeps the typed text in the input. `invalid` fires for each rejected tag before `beforeUpdate:modelValue`, and stays fired when the change is then cancelled.
- **TagsInput paste.** A pasted list is added in one `update:modelValue` carrying every new tag. v2 emitted once per tag. `invalid` and `addTag` still fire once per tag.
- **In-place changes.** Calling `push` or `splice` on an array bound to `TagsInputRoot` or `PinInputRoot` no longer emits `update:modelValue`. Assign a new array instead.
- **Controlled TagsInput and PinInput.** With `:model-value` and no `update:model-value` handler, the tags or digits no longer change locally. Update the bound value in the handler, or use `v-model`. When the parent does not apply a change, TagsInput keeps the typed text in the input, and PinInput puts the digit back and does not move focus.
- **Uncontrolled Editable.** On a submit that changes the value, the order is now `beforeUpdate:modelValue`, `update:modelValue`, `update:state` (`'submit'`), `submit`; v2 emitted `update:modelValue` on the next tick, after the other two. A controlled Editable already emitted in this order. For both, a submit cancelled in `beforeUpdate:modelValue` keeps the field in edit mode, and neither `update:state` nor `submit` fires. A submit with an unchanged value emits no `update:modelValue` but still leaves edit mode and fires `update:state` and `submit`.
- **Focus after an edit.** When an edit is submitted or cancelled from the keyboard or the triggers, `EditableRoot` returns the focus to `EditableEditTrigger`, or to `EditablePreview` when there is no edit trigger to focus. In v2 the focus was lost with the hidden input. A press or focus move outside keeps the focus where the user sent it, and so does a listener of `submit` or `update:state` that focuses something else. With `activationMode="focus"`, clicking a preview that already has the focus starts a new edit.

## Select

`SelectRoot` is built on `useSelectRoot()` and one composable per part: `useSelectTrigger()`, `useSelectValue()`, `useSelectContent()`, `useSelectItem()`, `useSelectItemText()` and `useSelectItemIndicator()`. The DOM is the same. What changed:

- **Change details.** `update:modelValue` and `update:open` receive a `ChangeEventDetails` second argument, and the cancellable `beforeUpdate:modelValue` and `beforeUpdate:open` are new. See [Change events carry details](#change-events-carry-details). Cancelling the value of an item press keeps the content open.
- **No emit for an unchanged value.** Pressing the selected item of a single select closes the content but no longer emits `update:modelValue`, also when `by` matches a different object. Changing an uncontrolled model array in place no longer emits either. Assign a new array instead.
- **`update:modelValue` is typed by `multiple`**: `T[]` when `multiple` is set, `T` (as in v2) when it is absent, either while it is a plain `boolean`. The runtime payload is unchanged. A single select emits `null` only when an item with a `null` value is pressed or picked by typeahead on the closed trigger (below).
- **`null` is the empty value, and `''` items are allowed** ([#2484](https://github.com/unovue/reka-ui/issues/2484)). In v2 a `SelectItem` with `value=""` threw, because `''` was the sentinel that cleared the selection. Now `null` is the canonical empty value and a `SelectItem` can have `value=""`. Setting the model to `''` still reads as empty, as before (`SelectValue` shows the placeholder, or, when `items` has a `null` entry, the `''` item's label from `items`): an empty string reads as no value (`data-placeholder`, not `filled` in a `Field`, missing for `required`, submitted as `''`), but an item with `value=""` is now the selected one. A `SelectItem` with a `null` value is allowed and sets the model to `null` when pressed, and a `{ value: null, label }` entry in `items` labels the empty select instead of the placeholder. The select emits `null` only when a `null` item is pressed; autofill onto the empty native option still writes its `nullable-value` (`''` by default), as in v2. With `multiple`, `''` and `null` are ordinary entries of the array; `[]` is empty. See [Clearing the value](../components/select.md#clearing-the-value).

  Before, a "None" option needed a sentinel, and code checked for `''`:

  ```vue
  <script setup lang="ts">
  const fruit = ref('')
  const isEmpty = computed(() => fruit.value === '' || fruit.value === '__none__')
  </script>

  <template>
    <SelectItem value="__none__">
      None
    </SelectItem>
  </template>
  ```

  After, `null` is the empty value:

  ```vue
  <script setup lang="ts">
  const fruit = ref<string | null>(null)
  const isEmpty = computed(() => fruit.value == null || fruit.value === '')
  </script>

  <template>
    <SelectItem :value="null">
      None
    </SelectItem>
  </template>
  ```

  To find what to change, search for empty-string checks and initial values on the models bound to a `SelectRoot`: `grep -rnE "ref(<[^>]*>)?\\(''\\)|= ''|=== ''|!== ''|default-value=\"\"|:default-value=\"''\"" --include='*.vue' --include='*.ts' src`, then keep only the ones that feed a `SelectRoot` `v-model` / `default-value` or compare its value. Checks must also accept `null` and keep their polarity: a "nothing selected" `=== ''` becomes `value == null || value === ''`, and a "has a selection" `!== ''` becomes `value != null && value !== ''`. Initial `''` values keep working; switch them to `null` when convenient. A sentinel item you wrote around the v2 throw (`value="__none__"`) can become `:value="null"`, but the form then submits `''` instead of the sentinel.
- **Typing on the closed trigger selects.** With focus on a closed `SelectTrigger`, typing selects the next item whose text starts with the typed characters, as a native `<select>` does (reason `typeahead`). In v2 it did nothing. A `multiple` select is unchanged.
- **The trigger closes a `popper` select.** In `popper` position the trigger stays clickable above the backdrop, and pressing it while open closes the content (reason `trigger-press`).
- **Item texts are remembered.** `SelectValue` keeps showing the text of a selected item after its `SelectItemText` unmounts. The new `displayValue` prop on `SelectRoot` resolves the text without the items.
- **A closed select renders its items only when needed.** v2 kept every item of a closed select mounted in full in a hidden fragment, so the trigger could show the selected text. v3 renders them there in a lightweight form (value, text and `disabled` only), and only while something needs them: a selected value with no label from `items`, a typed character on the closed trigger (for typeahead, until focus leaves the trigger), or a select with a `name` inside a form (the hidden native `<select>` options; in idle time with `items`, whose options are there without the render). Focusing the trigger renders nothing. While rendered they stay live: added, removed or moved items, new texts and `disabled` changes reach the trigger, the closed typeahead and the native `<select>` while closed, also for an item in a deactivated `KeepAlive` branch or a `Teleport`. When nothing needs them they unmount, and the texts stay remembered. A change to your template while they aren't rendered isn't seen until they render again; the remembered texts stay. Items each in their own shadow root keep their texts live, but their order among those roots isn't tracked. When items have no common ancestor below `<body>` or a shadow root, a moved wrapper around them isn't noticed. The `SelectPortal` of a closed select renders nothing until the first open, as in [Closed popups render no portal](#closed-popups-render-no-portal), so a template ref on `SelectContent` is `undefined` until then, and the closed items are not in the document.
- **The `items` prop** on `SelectRoot` (new) lists the options as data: a record of value to label, an array of `{ value, label, disabled? }`, or an array of `{ label?, items }` groups. With it, the trigger, the closed typeahead and the hidden native `<select>` read the labels from it, so a selected value needs no closed render. The items are still rendered in the content as before; `items` only describes them, and rendered items it does not list still count. While the items aren't rendered, `disabled` comes only from `items`: a `disabled` set only on a `SelectItem` can't be known, so any typed character that `items` answers can select that option, and its native option stays enabled. Set it in `items` as well. When `items` lists only some options, or in another order, the typeahead's order can change once the items render. See [Listing the items as data](../components/select.md#listing-the-items-as-data).
- **The hidden native `<select>`** marks the selected options with `selected` instead of receiving a `value`. A `multiple` select now submits every selected value with its form. The options are the remembered item texts plus the selected values, and autofill passes the option's own value, objects included. After a refetch it passes the new object, except when the object's fields are all identical: the older copy can stay then, and only its identity differs. The exception is a record in `items`: its keys are strings, so an autofill that arrives before the items have rendered passes the string key. Use the array shape for values that are not strings.
- **Content ids** derive from the root's id: `reka-select-v-0-content` instead of `reka-select-content-v-1`. Selectors and snapshots that hard-code the old id need updating.
- **Root context.** This affects custom parts built on `injectSelectRootContext()`:
  - `modelValue` and `open` are read-only `ComputedRef`s. Call `onValueChange(value, reason?, event?)`, `setModelValue(value, reason?, event?)` or `onOpenChange(open, reason?, event?)` instead. Each returns `false` when the change was cancelled or did not change the state.
  - `optionsSet`, `onOptionAdd` and `onOptionRemove` are replaced by the `labels` registry (`register`, `get`, `entries`).
  - `contentId` is set from the start instead of by `SelectTrigger`.
  - New: `baseId`, `isSelected`, `pressItem`, `selectedLabels`, `displayValue`, `getNavigationIntent`.
  - On `injectSelectItemContext()`, `value` is read live from the item's prop.
- **New and additive:** `items`, `displayValue` and `getNavigationIntent` on `SelectRoot`, the `selectedLabels` slot prop on `SelectValue` (an alias of `selectedLabel`), and the composables.

## Date and time fields

`DateFieldRoot`, `TimeFieldRoot`, `DateRangeFieldRoot`, `TimeRangeFieldRoot`, `DatePickerRoot` and `DateRangePickerRoot` are built on `useDateField()`, `useTimeField()`, `useDateRangeField()`, `useTimeRangeField()`, `useDatePicker()` and `useDateRangePicker()`. Their `modelValue` and `placeholder` follow [Change events carry details](#change-events-carry-details), and so does `startValue` on `DateRangePickerRoot`. The rendered elements are the same. Attributes can come in a different order, and the time zone segment's `data-readonly` value changes (below), so update snapshots.

What changed:

- **The picker roots no longer render a `PopoverRoot`.** `DatePickerRoot` and `DateRangePickerRoot` provide the Popover context themselves, through the `usePopover()` the picker composables compose, so `open` has one model. A test that looked up a `PopoverRoot` component under a picker finds nothing; assert on the picker root's `update:open` instead.
- **One change, one event pair.** A date typed in `DatePickerField` or picked in `DatePickerCalendar` emits `beforeUpdate:modelValue` and `update:modelValue` once, from the picker root, with the reason of the part that made it. `details.cancel()` on the picker root cancels the typed change too.
- **A cancelled typed change keeps the typed segments.** Cancelling `beforeUpdate:modelValue` keeps the last committed value, but the segments keep what the user typed. A year is typed one digit at a time and every digit commits, so a guard such as "no dates before 2000" cancels 0002, 0020 and 0202 and accepts 2024. The segments follow the model only when it actually changes: a controlled parent that ignores an update (an `update:modelValue` handler that does not write the value) leaves them showing the typed value, as in v2.
- **`null` is a controlled empty value.** `:model-value="null"` keeps a field or picker controlled and empty, and a controlled-empty `DatePickerRoot` keeps its calendar controlled too: a pick the parent does not accept is not shown as selected. `CalendarRoot` treats `null` the same way, as v2 did. For a controlled `null`, `modelValue` on the `DateFieldRoot`, `TimeFieldRoot` and `DatePickerRoot` contexts reads `undefined`; the `DateRangeFieldRoot` and `TimeRangeFieldRoot` contexts have no `modelValue` and read `undefined` from `startValue` and `endValue`; `modelValue` on the `DateRangePickerRoot` context reads the empty range `{ start: undefined, end: undefined }`. Clearing a field emits `undefined` (a single field) or `{ start: undefined, end: undefined }` (a range). The range roots' `modelValue` slot prop is typed `DateRange` / `TimeRange` (v2: `DateRange | null` / `TimeRange | undefined`), and is `{ start: undefined, end: undefined }` when empty.
- **No event for an unchanged value.** Setting the model to a value equal to the current one (the same date in the same calendar, compared by value) emits nothing. `DateRangePickerRoot` compares both ends.
- **`update:startValue` carries details.** `RangeCalendarRoot` and `DateRangePickerRoot` emit `update:startValue(date, details)` with the press reason and event. On `DateRangePickerRoot`, `beforeUpdate:startValue` is new; cancelling it only suppresses that `update:startValue`. The calendar's anchor still moves, because the next press needs it.
- **`TimeFieldRoot` emits a time placeholder** when its placeholder is a time (a `Temporal.PlainTime`, see [Temporal instead of `@internationalized/date`](#temporal-instead-of-internationalized-date)). v2 converted it to a `CalendarDateTime` before emitting `update:placeholder`.
- **Root contexts.** On the field and picker root contexts, `modelValue` and `placeholder` (and `startValue` / `endValue` on the range field contexts) are writable computeds: assigning them still works and reports `'imperative-action'`. New on every context: `setModelValue(value, reason?, event?)` and `setPlaceholder(value, reason?, event?)`, plus `setRangeValue(type, value, reason?, event?)` on the range field contexts. Each returns `false` when the change was cancelled or did not change the value. On the picker contexts, `onDateChange` and `onPlaceholderChange` take the same optional reason and event and return a boolean, and `onStartValueChange(date, details?)` takes the calendar's details.
- **Segment attributes.** The time zone and era segments render `data-readonly=""` instead of `data-readonly="true"`. Select them with `[data-readonly]`.
- **`TimeRangeFieldRoot` checks `isTimeUnavailable` between the two ends.** v2 asked the matcher about the start and the end only, so a range from 09:00 to 17:00 was valid with a matcher that blocks 12:00 to 13:00. It is now invalid (`isInvalid`, `data-invalid`). The times between the ends are checked at every unit of the `granularity` (each minute by default), whatever the `step`; a range of more than 1,440 units is sampled at a wider interval; see [Unavailable times inside the range](../components/time-range-field#unavailable-times-inside-the-range). Set `allowNonContiguousRanges` on the root (or pass it to `useTimeRangeField()`) to keep checking the two ends only.
- **A zoned `DateFieldRoot` submits its offset and time zone.** With a `name` and a `Temporal.ZonedDateTime` value, `DateFieldRoot` (and `DatePickerRoot`, which renders one) submits the full ISO string, `2026-11-30T23:59:00-05:00[America/New_York]`, at any `granularity`. v2 submitted the wall-clock value only (`2026-11-30T23:59`, or `2026-11-30` with `granularity="day"`), so the server could not tell which instant was meant. This is the string each end of a `DateRangeFieldRoot` already submits. Parse it with `Temporal.ZonedDateTime.from(value)`; for `new Date()` or a parser that rejects the bracketed zone, cut the annotation first (`value.replace(/\[.*\]$/, '')`). The value is carried by a second, `type="hidden"` input that holds the `name` while the value is zoned; the native `date` / `datetime-local` input stays, without a `name`, and still enforces `required`, `min-value` and `max-value`. Plain `Temporal.PlainDate` and `Temporal.PlainDateTime` values submit what they did in v2.
- **The default placeholder of `DateFieldRoot`, `DateRangeFieldRoot`, `DatePickerRoot` and `DateRangePickerRoot` uses the `ConfigProvider` locale** when the root has no `locale` prop and no `placeholder`. v2 built it from the prop alone. The placeholder carries the locale's calendar system, and typed values are built from it, so under `<ConfigProvider locale="th-TH">` (or `fa-IR`, `ar-SA`, and other locales with a non-Gregorian default) a field emits dates in that calendar: a Buddhist `Temporal.PlainDate` whose `.year` is 2567 for 2024, and the year segment is typed in that calendar too. This matches passing the same `locale` to the field directly. To keep Gregorian values, pass an ISO `placeholder` (`Temporal.Now.plainDateISO()`) or `locale="en-US"`, or convert with `value.withCalendar('iso8601')`. `TimeFieldRoot` and `TimeRangeFieldRoot` are unaffected: their default placeholder is a `Temporal.PlainTime`, which has no calendar, and a `PlainDateTime` or `ZonedDateTime` placeholder or model keeps the calendar it was created with.

New and additive:

- **`isTimeUnavailable` on `TimeFieldRoot`**, as on `TimeRangeFieldRoot`. It receives the time as a date-time (a `Temporal.PlainTime` is placed on today's date) and marks the field invalid when it returns `true`.
- **`stepSnapping` on `DateRangeFieldRoot`, `TimeRangeFieldRoot` and `DateRangePickerRoot`**, as on the single fields. `DatePickerRoot` and `DateRangePickerRoot` now pass `stepSnapping` on to their field; v2 accepted it on `DatePickerRoot` but never applied it.
- **The composables.** A field built without the components binds `root.attrs` on a container and one `createInputSurface(part)` per segment. `useDatePicker()` / `useDateRangePicker()` return `getFieldProps()` and `getCalendarProps()`, which make a `useDateField()` / `useCalendar()` (or the range ones) the picker's field and calendar.

## Splitter layout model

`SplitterGroup` has a `layout` model. Bind `v-model:layout` to read or set every panel size at once, in each panel's `sizeUnit` (the values `@layout` reports). A controlled layout takes precedence over `defaultSize`, and `autoSaveId` storage is neither read nor written while it is controlled. `update:layout(value, details)` fires only when the layout changes, with one of these reasons:

- `drag`: a pointer drag on a resize handle;
- `keyboard`: arrow keys, Home/End, or Enter toggling a collapse;
- `panel-change`: the initial layout, a layout restored from `storage`, panels being added, removed or reconfigured, or a controlled layout corrected to fit the constraints;
- `group-resize`: `px` panels keeping their size while the group resizes;
- `imperative-action`: the panel `collapse()`, `expand()` and `resize()` methods.

Only `drag`, `keyboard` and `imperative-action` run the cancellable `beforeUpdate:layout`. `panel-change` and `group-resize` are structural: the group must always hold a valid layout, so they are always applied and emitted, and cannot be cancelled. A controlled layout that breaks the constraints is applied as corrected and the correction emitted once; one whose length differs from the panel count is ignored, with a development warning. In controlled mode a user change is applied, and `@layout`, the panel events and `getSize()` follow, only once the parent passes it back.

`@layout` is unchanged and still fires for every applied layout. Two Splitter behaviours change:

- **Enter on a resize handle** now emits `@layout` and the panel `collapse` / `expand` / `resize` events. v2 toggled the collapse without them.
- **`data-resize-handle-active="keyboard"`** is now set while a handle has focus; v2 never set it. Use `[data-resize-handle-active="pointer"]` for drag-only styles.

Two fixes in neighbouring families:

- **`ToolbarSeparator`** now runs perpendicular to its toolbar, as in Radix: a horizontal toolbar renders a vertical separator (`data-orientation="vertical"`, `aria-orientation="vertical"`). v2 passed the toolbar's own orientation.
- **`AvatarFallback`** with `:delay-ms="0"` now renders immediately; v2 never rendered it.

## Progress has no change model

`ProgressRoot` displays a value; it never changes it, so it gets no `beforeUpdate:modelValue` or change details. An invalid `modelValue` (negative, above `max`, `NaN`) now renders as indeterminate, and an invalid `max` as `100`, straight away; v2 rendered the invalid value until the parent applied the correction. The value is validated against the corrected `max`, so lowering `max` below the value also renders indeterminate and emits `update:modelValue(null)`. `ProgressRoot` still emits `update:modelValue(null)` or `update:max(100)` once when it corrects a prop, and `update:modelValue` is now typed `[value: number | null]` (v2 declared `[value: string[] | undefined]`).

## Tabs select the first tab

`TabsRoot` without a `defaultValue` selects the first enabled tab ([#2328](https://github.com/unovue/reka-ui/issues/2328)). In v2 (and Radix) no tab and no panel were shown until you clicked one. An uncontrolled root also moves to the first enabled tab when the selected one is removed (`v-if`) or becomes disabled, and a `defaultValue` that matches no tab falls back the same way. Controlled tabs keep the value you give them. A `v-model` that is `undefined` from mount counts as uncontrolled. With a `defaultValue`, the root shows that tab and emits nothing, so the model stays `undefined`. Without one, the root emits the first tab, so the model receives it. A model that has held a value stays controlled when it is cleared to `undefined` (see [Change events carry details](#change-events-carry-details)).

```vue
<TabsRoot default-value="account"> <!-- unchanged -->

<TabsRoot> <!-- v2: no tab; v3: the first enabled tab -->

<TabsRoot :default-value="null"> <!-- v3: no tab, as v2 without a default -->
```

- **`update:modelValue` can fire without user input.** It carries the new reasons `'initial'` (the first selection when there is no `defaultValue`), `'missing'` and `'disabled'`, which are added to `TabsChangeReason`. A `switch` over the reasons that assumes every change comes from a trigger needs a branch for them.
- **`null` selects no tab.** `defaultValue` and `modelValue` accept `null`.
- **The first tab of an uncontrolled root is skipped when it is disabled.** An explicit `defaultValue` that points at a disabled tab is still kept.
- **Tabs activate manually by default, on click.** `activationMode` defaults to `'manual'` ([#842](https://github.com/unovue/reka-ui/issues/842)). The arrow keys move focus without selecting; Enter, Space or a click selects the focused tab. A mouse press selects a tab on `click`, once the button is released over it, instead of on `mousedown`; pressing a tab and releasing outside it selects nothing. Add `activation-mode="automatic"` for v2's behaviour: focus selects, so the arrow keys switch panels as they move and a press selects before it is released. A click without a press (`element.click()`, assistive technology) now selects in both modes; v2 ignored it. A press in manual mode reports `trigger-press` from the `click` event, not `mousedown`.
- **An inactive `TabsContent` renders no element** ([#2476](https://github.com/unovue/reka-ui/issues/2476)). An inactive panel is removed from the DOM, element and all. v2 kept an empty `<div role="tabpanel" hidden>` for each, which any `display` style on the panel (a `flex` class) made visible and gave layout space. A trigger's `aria-controls` names its panel only while the panel is rendered. `:unmount-on-hide="false"` keeps every panel mounted and hidden, as before; `forceMount` on a `TabsContent` still renders it while inactive.

```vue
<TabsRoot default-value="account"> <!-- v3: arrow keys only move focus; a click or Enter selects -->

<TabsRoot default-value="account" activation-mode="automatic"> <!-- v2 behaviour: focus selects -->
```

## NavigationMenu

`NavigationMenuRoot` and `NavigationMenuSub` are built on `useNavigationMenu()` and `useNavigationMenuSub()`, with one composable per part: `useNavigationMenuItem()`, `useNavigationMenuTrigger()`, `useNavigationMenuContent()`, `useNavigationMenuLink()`, `useNavigationMenuIndicator()` and `useNavigationMenuViewport()`. The DOM is the same. What changed:

- **Change details.** `update:modelValue` receives a `ChangeEventDetails` second argument, and the cancellable `beforeUpdate:modelValue` is new on both roots. See [Change events carry details](#change-events-carry-details). Cancelling a close (Escape, an outside press, a link) keeps the content open and leaves focus where it is.
- **No emit for an unchanged value.** A controlled menu no longer emits `update:modelValue` with the value it already has, for example when a dismissed menu is dismissed again. An uncontrolled menu emits during the interaction instead of on the next tick.
- **Trigger ids** (`id`, `aria-controls`) are rendered from the first render, server-side included, instead of after mount.
- **`NavigationMenuContent` outside events.** `pointerDownOutside` and `focusOutside` are emitted once per interaction; v2 emitted each of them twice. `interactOutside` now fires for an outside press as well as for focus moving outside (v2 only emitted it, twice, for the focus move), and `event.preventDefault()` in it keeps the menu open, as on the other dismissable components.
- **Hover and press.** A press on a trigger whose hover open was cancelled now opens the menu (`trigger-press`); v2 ignored a click within 300ms of the pointer arriving even when the hover open never happened.
- **Root context.** This affects custom parts built on `injectNavigationMenuContext()`:
  - `modelValue` is a read-only ref, as are `dir`, `disableClickTrigger`, `disableHoverTrigger` and `unmountOnHide`. Call `onItemSelect(value, reason?, event?)` or `onItemDismiss(reason?, event?)` instead of assigning `modelValue`. Both return `false` when the change was cancelled or did not change the value.
  - `onTriggerEnter(value, event?)`, `onTriggerLeave(event?)` and `onContentLeave(event?)` accept the native event, reported as `details.event` when the delayed change commits.
- **New and additive:** the composables, and the `NavigationMenuContext` and `NavigationMenuItemContext` types. `--reka-navigation-menu-viewport-cross-offset` and `--reka-navigation-menu-indicator-cross-offset` give the active trigger's far edge on the cross axis, for placing the viewport and indicator on a wrapped list; the existing variables keep their values.

## Toast

`ToastProvider`, `ToastRoot` and `ToastViewport` are built on `useToastProvider()`, `useToastRoot()`, `useToastTimer()`, `useToastSwipe()` and `useToastViewport()`. The DOM is the same. What changed:

- **Change details.** `update:open` on `ToastRoot` receives a `ChangeEventDetails` second argument, and the cancellable `beforeUpdate:open` is new. See [Change events carry details](#change-events-carry-details). This includes toasts from the toast manager.
- **No emit for an unchanged value.** A toast from the manager no longer emits a second `update:open` when its timer runs out after it was already closed. An uncontrolled toast emits during the interaction instead of on the next tick.
- **Cancelled closes.** A cancelled timeout keeps the toast open and restarts its timer with the full `duration`, so the toast asks again later (pause and resume work on the restarted timer). The same happens when a controlled parent ignores a timeout's `update:open`; v2 left that toast open with no timer. A cancelled swipe snaps the toast back (`data-swipe="cancel"`). A cancelled keyboard close does not move focus to the viewport.
- **Toast manager.** `onClose` receives the details of the close (`details.reason`, `details.event`); existing callbacks that take no argument keep working. `close(id)` on the manager closes a rendered toast through its `ToastRoot`, so `beforeUpdate:open` (cancellable) and `update:open` fire with `'imperative-action'`; before, it closed the toast without emitting.
- **Root context.** `injectToastRootContext().onClose(event?, reason?)` takes an optional reason (`'imperative-action'` by default) and returns `false` when the toast was already closed or the close was cancelled. `ToastClose` closes with `close-press` and `ToastAction` with `action-press`.
- **Provider context.** The `ToastProviderContext` type is exported. Its `label`, `duration`, `disableSwipe`, `swipeDirection` and `swipeThreshold` are read-only refs, and the unused `isFocusedToastEscapeKeyDownRef` is gone.
- **Selectable text (behaviour change, #2071).** `ToastRoot` no longer sets `user-select: none` all the time, so its text can be selected and copied. It sets `user-select: none` only while a swipe is in progress, from the moment the pointer moves past the swipe start until it is released; a click or a drag that doesn't become a swipe selects text. To keep toast text unselectable, add `user-select: none` (and `-webkit-user-select: none` for Safari) to your `ToastRoot` styles. `useToastSwipe()`'s `swipe` surface no longer includes `user-select`; it still sets `touch-action: none`.
- **New and additive:** the composables.

## Exit animations wait for CSS transitions

`Presence`, which mounts and unmounts every content, overlay, indicator and toast, now waits for CSS **transitions** as well as CSS animations before it unmounts an element (#2827). It reads what is running from `element.getAnimations()`. See the [Animation guide](./animation#animating-with-css-transitions).

- **Exits that used to be instant can now play.** In v2 a closing element unmounted immediately unless its `animation-name` changed, so a `transition` on it (including Tailwind `transition-*` utilities, or a `transition: all` written for hover states) never ran on close. In v3 the element stays mounted, with `data-state="closed"`, until every transition and animation on it has finished. Only the element's own transitions count, not those of its descendants; infinite animations are ignored. Nothing changes for an element with no transition or animation, and keyframe animations keep working as before.
- **New `data-starting-style` and `data-ending-style` attributes.** The managed element carries `data-starting-style` for the first frame after an open mounts it, and `data-ending-style` from the close until its exit finishes. Style the enter and exit states with them to animate with plain transitions. They are not rendered where Web Animations are unavailable (jsdom), so unit-test snapshots do not change; real-browser snapshots taken mid-animation do.
- **`update:openComplete` on every root with an `open` model.** `DialogRoot`, `AlertDialogRoot`, `PopoverRoot`, `TooltipRoot`, `HoverCardRoot`, `DropdownMenuRoot`, `DropdownMenuSub`, `ContextMenuRoot`, `ContextMenuSub`, `MenubarMenu`, `MenubarSub`, `SelectRoot`, `ComboboxRoot`, `AutocompleteRoot`, `DatePickerRoot`, `DateRangePickerRoot`, `CollapsibleRoot`, `AccordionItem` and `ToastRoot` emit it once the content's open (`true`) or close (`false`) animations finish, like `DrawerRoot` already did. `NavigationMenuRoot` emits it when its `NavigationMenuViewport` opens or closes. The root composables take it as `onOpenComplete`, and their contexts have an optional `notifyOpenComplete(value)`, so custom context objects keep working.
- **`DrawerRoot`'s `update:openComplete`** now comes from `DrawerPopup`'s `Presence`: it fires after all of the popup's transitions and animations finish instead of on the first `transitionend` / `animationend` of any property, it also fires when there is nothing to animate, and it fires after opening as well as after closing.
- **`forceMount`** content of Popover, Tooltip, HoverCard, the menus, Select, Combobox, Toast, Drawer and Collapsible still renders all the time, and now also gets the lifecycle attributes and reports `update:openComplete`.
- **Everything running on the element is waited for**: a hover transition still running when the content closes delays the unmount, a paused animation holds the element mounted, and a close in a background tab completes when the tab's animations run again. There is no timeout.
- **`Presence`** gains the `appear` prop (stamp `data-starting-style` on the initial render, read once; `SelectContent`, `MenuSubContent` and `ToastRoot` use it) and the `complete` event. Its `after-enter` event now fires once the enter transitions and animations have finished.

## Closed popups render no portal

A closed popup does no work for its content. The portal of a closed Dialog, AlertDialog, Drawer, Popover, HoverCard, Tooltip, DropdownMenu, ContextMenu, Menubar, Combobox or Select renders nothing until the popup first opens: no Teleport anchors in `<body>`, and no content or overlay component. From the first open on, the portal stays rendered, so closing, reopening and exit animations work as before, and the first open still enters from `data-starting-style`. The content mounts in the same update as the open, so a `watch(open, …, { flush: 'post' })` or `onUpdated` sees it on the first open too, and a submenu trigger's `aria-controls` names its content from the first open on.

- **Only content parts are deferred.** The portal renders right away, as in v2, when it holds anything besides its family's content and overlay parts (an element, a `<Transition>`, your own component), when the portal or one of those parts has `forceMount`, or when the root keeps its content mounted (`unmountOnHide: false` on Dialog and Combobox).
- **Vue Vapor apps.** A portal written in a Vapor component (with `reka-ui/vapor`, or with `reka-ui` through `vaporInteropPlugin`) cannot be inspected before it renders, so it waits for the first open whatever it holds. Add `force-mount` to the portal itself to render it while closed (and to the content part too, to render the closed content). Apps without Vapor are unaffected. See the [Vapor Mode](./vapor#limitations) guide.
- **Template refs.** A template ref on a content or overlay part inside such a portal is `undefined` until the popup first opens. Read it after opening or in a `watch` on the ref, or add `force-mount` to the content part if it must exist while closed (in a Vue Vapor app, to the portal as well).
- **Indicators.** An unchecked `CheckboxIndicator` or `RadioGroupIndicator`, and an unselected `SelectItemIndicator` or menu item indicator, mounts no `Presence` until it is first shown.

## Detached triggers

New and additive, so nothing to migrate. `PopoverTrigger`, `DialogTrigger`, `AlertDialogTrigger` and `DropdownMenuTrigger` can render outside their root: create a handle with `createPopoverHandle()`, `createDialogHandle()`, `createAlertDialogHandle()` or `createDropdownMenuHandle()` and pass it to the `handle` prop of the root and of each trigger. A trigger's `payload` reaches the root's default slot, and the popup anchors to and returns focus to the trigger that opened it. The handle also opens and closes the popup from code, reporting `'imperative-action'`. Without a `handle` the components behave as before. See the Detached triggers section on the [Popover](../components/popover#detached-triggers), [Dialog](../components/dialog#detached-triggers), [AlertDialog](../components/alert-dialog#detached-triggers) and [DropdownMenu](../components/dropdown-menu#detached-triggers) pages.

`ChangeEventDetails` gains an optional `trigger` element. It is set when a detached trigger's press opens, switches or closes the popup, or `handle.open(triggerId)` opens it. Code that builds details with `createChangeEventDetails()` or reads them is unaffected.

## Shadow DOM

Components rendered inside an open shadow root (a custom element, a micro-frontend mounted with `attachShadow()`) work there without workarounds. See the [Shadow DOM](./shadow-dom) guide. What changed:

- **Portals stay in the shadow root.** A portal rendered inside a shadow root teleports into that shadow root by default instead of into `document.body`, so the shadow root's styles apply to the content and its `aria-*` id references resolve. A string `to` (or `ConfigProvider`'s `teleportTo`) is looked up inside the shadow root first, then in the document; `to="body"` still targets the document body. Move styles for portalled content that you loaded into the document into the shadow root, or keep the old placement with `teleportTo="body"`. Tests that found that content through `document` should query the shadow root, unless the portal targets `body` or another element outside it.
- **`aria-hidden` inside the shadow root.** A modal layer also hides its siblings inside the shadow root from assistive technology, not only the page around the shadow host. With modals open in two shadow roots, the most recently opened one stays exposed, as in the light DOM.
- **Scroll dismissal.** `TooltipContent` and `HoverCardContent` close when a scroll container inside the shadow root, or the page, scrolls their trigger.
- **`forceMount` portals on the first render (light DOM too).** A portal with `forceMount` and the default target (no `to`, or a selector) that renders during the app's first client render mounts its content right after the portal mounts (a microtask later), like a portal without `forceMount`, instead of during that render: only then is it known which root the content belongs in. A parent's template ref to that content is therefore still `undefined` in the parent's `onMounted`; read it after `await nextTick()`, in a `watch` on the ref, or in the content's own `onMounted`. A test that queries that content synchronously after `mount()` needs an `await nextTick()` too. Portals with `disabled` or an element `to`, server rendering, hydration and portals created after the app mounted are unchanged.
- **Fixed in the shadow DOM:** Combobox mouse selection, focus trapping and focus guards, outside-press and focus-outside dismissal, and `aria-*` id lookups. Workarounds for these (patches, `stopPropagation()` on touch events, re-parenting portalled content) can be removed.
- **Web components and slots.** Pointer, focus and dismissal checks follow the tree the page renders: a press inside a web component (an icon element in a trigger, a Splitter handle or a popup) counts as a press on the element around it, and light-DOM content a custom element slots into a popup counts as inside the popup.

## Drawer, Tree and Combobox corrections

These come from the review of the Alpha components for their Stable release ([#2789](https://github.com/unovue/reka-ui/issues/2789)).

- **`DrawerPopup` (v2 `DrawerContent`) with `force-mount`** returns focus to the trigger (or `finalFocus`) when the drawer closes, as `DialogContent` does, if focus is still inside the popup or on `<body>`. Focus the app already moved elsewhere stays there. v2 left focus inside the hidden content.
- **`DrawerRoot` change events.** `update:open` fires after the change, with `ChangeEventDetails`; cancel in the new `beforeUpdate:open`. `details.cancel()` inside `update:open` no longer has an effect (a development warning says so). `update:snapPoint` now carries `details` (`reason: 'swipe'` for a swipe) and the new `beforeUpdate:snapPoint` can cancel a snap. Cancelling the `null` snap-point request from a swipe past the last point keeps the drawer open; a cancelled swipe close, or one a controlled `open` ignores, restores the previous snap point. When a close the drawer requested takes effect by the next tick, the drawer requests a reset to `defaultSnapPoint`, else the first snap point. A controlled `snapPoint` now latches: once bound, the drawer only reports changes and does not write its own. The `DrawerOpenChangeDetails` type is removed: use `ChangeEventDetails<DrawerOpenChangeReason>`, both imported from `reka-ui`.
- **Drawer parts are renamed.** `DrawerContent` is now `DrawerPopup` and `DrawerOverlay` is now `DrawerBackdrop`; the old names are removed. Their types follow: `DrawerContentProps` → `DrawerPopupProps`, `DrawerContentEmits` → `DrawerPopupEmits`, `DrawerOverlayProps` → `DrawerBackdropProps`, and in the namespaced import `Drawer.Content` → `Drawer.Popup`, `Drawer.Overlay` → `Drawer.Backdrop`. Props, events and rendered markup are unchanged, so this is a find-and-replace. Both new names already exist in v2, so you can rename before upgrading. `DrawerHandle` is renamed `DrawerGrabber` (`DrawerHandleProps` → `DrawerGrabberProps`, `Drawer.Handle` → `Drawer.Grabber` in the namespaced import, `useDrawer().handle` → `.grabber`), because `DrawerHandle` is reserved for the detached-trigger handle, like the one `createDialogHandle()` returns. The `activeSnapPoint` option of `useDrawer()` is removed too: pass `snapPoint`. This only affects code that called the composable on `3.0.0-alpha.0`; the `activeSnapPoint` ref on its result stays.
- **`AutocompleteRoot` item values.** `AutocompleteRoot` takes the item value type as a generic, `T` (`string` by default): `displayValue` is `(value: T) => string`, `filter` is `ListboxFilterFunction<T>`, the `highlight` payload's `value` is `T` and the exposed `highlightItem` takes `T`. With string items nothing changes; with other item values, type these from the item.
- **`propagateSelect` and `bubbleSelect` with a custom `getChildren`.** `TreeRoot` now reads every level of descendants through `getChildren`. v2 used it for the first level only and read `item.children` below it, so with another children key (`getChildren: item => item.nodes`) grandchildren were neither selected with their ancestor nor counted for its indeterminate state.
- **`TreeRoot` warns** in development when `propagateSelect` or `bubbleSelect` is set without `multiple`; both have always required it and were ignored.
- **Combobox and Autocomplete blur reset.** With `resetSearchTermOnBlur`, the reset runs a tick after the popup closes. Typing within that tick drops it, even when `beforeUpdate:open` cancels the reopen the typing requests; v2 still ran it and wiped the text being typed. Another open request within that tick (a quick second click, a focus) drops it once the popup opens, and a controlled parent that sets `open` back to `true` keeps the text too. A cancelled click or focus still resets the input.
- **`resetSearchTermOnSelect` works in a `multiple` combobox** ([#2151](https://github.com/unovue/reka-ui/issues/2151)). Pressing an item (or Enter on the highlighted one) while filtering now clears the input text and the filter, and the popup stays open. v2 kept the typed text, so the list stayed filtered until you erased it. The input emits `update:modelValue` with `''` and `reason: 'input-clear'`; cancel it in `beforeUpdate:modelValue` to keep the text for one selection, or set `:reset-search-term-on-select="false"` to keep the v2 behavior.

## Change details coverage

Almost every stateful part now follows [Change events carry details](#change-events-carry-details); the exceptions are listed at the end of this section. This last batch is mostly additive:

- **Menu checkbox items and radio groups.** `DropdownMenuCheckboxItem`, `ContextMenuCheckboxItem`, `MenubarCheckboxItem` and the matching `*RadioGroup` parts emit `beforeUpdate:modelValue` (cancellable) and `update:modelValue(value, details)`. The reason is `'item-press'` for a click, Enter or Space on the item, exported as `MenuCheckboxItemChangeReason` and `MenuRadioGroupChangeReason`, and `details.event` is the click. Pressing the radio item that is already checked no longer emits `update:modelValue`. The `select` event of every menu item now carries the click as `event.detail.originalEvent`.
- **`ListboxRoot` emit typing.** `update:modelValue` and `beforeUpdate:modelValue` are typed by `multiple`, as on `ComboboxRoot` and `SelectRoot`: `T[]` with `multiple`, `T | undefined` without it, the union while `multiple` is a plain `boolean`. The new `ListboxModelValue<T, M>` type names it. A handler typed for the v2 union keeps compiling.
- **`useFilter` follows the locale.** `useFilter()`, and with it the default Combobox and Autocomplete filter, compares strings in the `ConfigProvider` locale instead of always `'en'`. Under a locale whose search collation keeps some accented letters apart (`de`, `sv`, `da`, `fi`, …), `contains('ä', 'a')` is now `false` even with `sensitivity: 'base'`. Pass a function `filter` or wrap the component in `<ConfigProvider locale="en">` to keep the old matching.
- **Virtualization.** `SelectVirtualizer` is new: it virtualizes a long `SelectContent` list with `position="popper"`, and under item-aligned positioning it renders the options without virtualization and warns in development. `ListboxVirtualizer`, `ComboboxVirtualizer` and `SelectVirtualizer` accept grouped options with the new `grouped` prop: `options` is then a list of `{ label, options, disabled? }` groups (exported as `VirtualGroup`), and a `group` slot renders the header rows. Without `grouped`, `options` is always flat. Headers are skipped by keyboard navigation, are not counted in `aria-setsize` / `aria-posinset`, and stay mounted while any option of their group is rendered, so the option's `aria-describedby` resolves. While closed, `SelectVirtualizer` renders the selected options, so `SelectValue` shows their `SelectItemText` even when they were never scrolled into view. Object options need `text-content`, which gives each option its text for typeahead and filtering. Separately, the virtualizers no longer register a label for every option, and on long lists a key `by` (`by="id"`) is expected: `by` only decides which values are equal, and a function `by` compares them one by one.
- **Input text.** `ComboboxInput` and `AutocompleteInput` emit `update:modelValue(text, details)` for the text in the input, with `ComboboxInputChangeReason` (also exported as `AutocompleteInputChangeReason`): `'input-change'` (typing), `'input-clear'` (reset to `''` when the popup closed without a selection), `'clear-press'` (`ComboboxCancel`), `'escape-key'` (reset when Escape closed the popup), `'item-press'` (a selection wrote its text) and `'none'` (any other reset, such as following a value the parent set). `ComboboxInput` also emits `beforeUpdate:modelValue`; `details.cancel()` keeps the current text. `AutocompleteInput` has no `beforeUpdate`, because its text is the Autocomplete value. `ComboboxCancel` now also clears the `ComboboxInput` `v-model`, not only the element's text. `FieldControl` emits `update:modelValue(value, details)` with `details.reason === 'none'` and the native `input` event, and has no `beforeUpdate`.
- **An uncontrolled Autocomplete value ignores `cancel()`.** Without `v-model` on `AutocompleteRoot`, `details.cancel()` in `beforeUpdate:modelValue` no longer keeps the text: an uncontrolled Autocomplete writes its value before its change event runs. Bind `v-model` to veto typed text.

These keep a single-argument `update:*` on purpose:

- **Filters.** `ListboxFilter` and `DropdownMenuFilter` mirror the text of a native `<input>`, like `<input v-model>`.
- **`RovingFocusGroup`** `update:currentTabStopId`, which tracks the focusable item rather than user-facing state.
- **Derived notifications** that have no matching prop: `update:color` and `update:hex` on the color roots, `update:state` on `EditableRoot`, `update:validModelValue` on `RangeCalendarRoot`, and `update:openComplete` on the roots with an `open` model (see [Exit animations wait for CSS transitions](#exit-animations-wait-for-css-transitions)).
- **`ProgressRoot`**, as described above.

## Temporal instead of `@internationalized/date` {#temporal-instead-of-internationalized-date}

The date components (Calendar, RangeCalendar, DateField, DateRangeField, DatePicker, DateRangePicker, TimeField and TimeRangeField) take and emit [Temporal](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Temporal) values. Reka UI no longer depends on `@internationalized/date`. See [Dates & Times](./dates) for how the components work with Temporal.

```ts
// v2
import type { DateValue } from '@internationalized/date'
import type { Ref } from 'vue'
import { CalendarDate, getLocalTimeZone, today } from '@internationalized/date'
import { ref } from 'vue'

const value = ref(new CalendarDate(2024, 7, 10)) as Ref<DateValue>
const start = today(getLocalTimeZone())
```

```ts
// v3
import type { DateValue } from 'reka-ui'
import { ref } from 'vue'

const value = ref<DateValue>(new Temporal.PlainDate(2024, 7, 10))
const start = Temporal.Now.plainDateISO()
```

### Load Temporal

Reka UI reads the global `Temporal` and does not bundle a polyfill. On runtimes without native Temporal, install one and load it before the app mounts. Load it on the server too when you render there without native Temporal, as on Node.js before 26 (Node.js 26 and later enable Temporal by default), and in your test setup when it runs on such a runtime.

```sh
npm install temporal-polyfill-lite
```

```ts
// main.ts
import { install } from 'temporal-polyfill-lite/shim'

install(false) // keeps the native Temporal when the browser has one
```

Use `temporal-polyfill-lite/calendars-full/shim` if you use calendars other than `iso8601` and `gregory`, or serve locales whose default calendar is not Gregorian (`th`, `fa`, `ar-SA`, …). A date component that mounts without a global `Temporal` throws an error saying so. With server rendering on a runtime without native Temporal, such as Node.js before 26, load the polyfill on the server too (in Nuxt, a universal plugin): see [Server-side rendering](/docs/guides/dates#server-side-rendering).

The types come from TypeScript 6's `esnext.temporal` lib: use TypeScript 6 with `"lib": ["ESNext", "DOM", "DOM.Iterable"]`. `@vue/tsconfig` sets `lib` to `ES2022`, without Temporal, so override it in your own `tsconfig`. On TypeScript 5, add `import 'temporal-polyfill-lite/types/global'` to a `.d.ts` file. Without either, `skipLibCheck: true` turns `DateValue` into `any` without an error.

Publishing a library or a copy-paste registry on top of Reka UI? You cannot load the polyfill for the apps that install your components. Depend on `reka-ui@^3.0.0-alpha.1` while v3 is a prerelease (`^3` does not match prereleases; switch to `^3` once it is stable), and tell your users in your install instructions to provide a global `Temporal` as above.

### Types

| v2 (`@internationalized/date`) | v3 (Temporal) |
| --- | --- |
| `CalendarDate` | `Temporal.PlainDate` |
| `CalendarDateTime` | `Temporal.PlainDateTime` |
| `ZonedDateTime` | `Temporal.ZonedDateTime` |
| `Time` | `Temporal.PlainTime` |
| `DateValue` from `@internationalized/date` | `DateValue` from `reka-ui` (`PlainDate \| PlainDateTime \| ZonedDateTime`) |

`TimeValue` is `Temporal.PlainTime | Temporal.PlainDateTime | Temporal.ZonedDateTime`. Every `modelValue`, `placeholder`, `minValue`, `maxValue`, matcher argument, slot prop and emitted value uses these types.

### Behavior changes

- **Years in calendars with eras.** A Temporal value's `year` is the arithmetic year, and `eraYear` is the year of the era: Reiwa 6 has `year` 2024 and `eraYear` 6, and 1 BCE has `year` 0 and `eraYear` 1. `@internationalized/date`'s `year` was the year of the era. The fields' year segment still shows and edits the year of the era.
- **ISO, not Gregorian.** New values for Gregorian locales (the default placeholder, today) use the `iso8601` calendar where v2 used `gregory`. They display the same, but `calendarId` is `'iso8601'` and `era` is `undefined`. Locales with another default calendar still get it.
- **Era codes.** `era` is a lower-case Temporal era code. An `iso8601` value has no era (`undefined`), and the codes of some calendars changed: `gregory` uses `ce` / `bce` (v2: `AD` / `BC`), `roc` uses `roc` / `broc` (v2: `minguo` / `before_minguo`), and `buddhist`, `persian`, `islamic-*` and `hebrew` use `be`, `ap`, `ah` and `am` (v2: upper case). Japanese era names (`reiwa`, `heisei`, …) are unchanged. Compare `era` against the new codes, and show `formatter.part(value, 'era')` rather than the code to users.
- **First day of the week.** It comes from `Intl.Locale.prototype.getWeekInfo()`, with a CLDR table as fallback. A few regions differ from v2, for example `AE` now starts on Monday. `weekStartsOn` still overrides it.
- **Not in templates.** Vue templates only see an allow-list of globals, and `Temporal` is not on it. Create values in `<script setup>` and bind them by name instead of writing `:min-value="new Temporal.PlainDate(2024, 1, 1)"`.
- **Out-of-range fields throw.** `@internationalized/date` clamped them (`new CalendarDate(2024, 0, 20)` was January 20), but `new Temporal.PlainDate(2024, 0, 20)` throws a `RangeError`. Pass in-range values. `Temporal.PlainDate.from({ year, month, day }, { overflow: 'constrain' })` clamps fields that are too large (month 13 → 12, February 31 → 29), but a month or day of `0` still throws.
- **No comparison operators.** Temporal values throw on `valueOf()`, so `<`, `>` and `+date` throw, and `===` compares identity. Use the `compare` of the values' type (`Temporal.PlainDateTime.compare(a, b)` for two `PlainDateTime`s), `a.equals(b)`, or `compareDateValues(a, b)` from `reka-ui/date` for values of any type. `Temporal.PlainDate.compare` reads only the date of a `PlainDateTime` or `ZonedDateTime`.
- **Unchanged:** form input values, `data-value` attributes and the `ZonedDateTime` daylight saving handling. Form values and `data-value` are ISO strings without a calendar annotation, as v2's `toString()` produced.

### Functions and methods

| v2 | v3 |
| --- | --- |
| `new CalendarDate(2024, 7, 10)` | `new Temporal.PlainDate(2024, 7, 10)` |
| `new CalendarDate(new JapaneseCalendar(), 'reiwa', 6, 5, 1)` | `Temporal.PlainDate.from({ calendar: 'japanese', era: 'reiwa', eraYear: 6, month: 5, day: 1 })` |
| `new Time(9, 30)` | `new Temporal.PlainTime(9, 30)` |
| `parseDate(s)`, `parseDateTime(s)`, `parseTime(s)`, `parseZonedDateTime(s)` | `Temporal.PlainDate.from(s)`, `Temporal.PlainDateTime.from(s)`, `Temporal.PlainTime.from(s)`, `Temporal.ZonedDateTime.from(s)` |
| `parseAbsolute(s, tz)` | `Temporal.Instant.from(s).toZonedDateTimeISO(tz)` |
| `today(tz)`, `now(tz)`, `getLocalTimeZone()` | `Temporal.Now.plainDateISO(tz)`, `Temporal.Now.zonedDateTimeISO(tz)`, `Temporal.Now.timeZoneId()` |
| `value.toDate(tz)` | `toDate(value, tz)` from `reka-ui/date` |
| `toZoned(value, tz)` | `value.toZonedDateTime(tz)` for a `PlainDate` (the start of that day) or a `PlainDateTime`; `value.withTimeZone(tz)` for a `ZonedDateTime` |
| `toCalendarDate(value)` | `toPlainDate(value)` from `reka-ui/date` (Temporal's `PlainDate` has no `toPlainDate()` method) |
| `toCalendarDateTime(date, time)` | `date.toPlainDateTime(time)` for a `PlainDate`; `toPlainDateTime(value)` from `reka-ui/date` for any `DateValue` |
| `toCalendar(value, new GregorianCalendar())` | `value.withCalendar('gregory')` |
| `value.calendar.identifier` | `value.calendarId` |
| `value.set({ month: 8 })` | `value.with({ month: 8 })` |
| `value.cycle('month', 1)` | `cycleField(value, 'month', 1)` from `reka-ui/date` |
| `value.copy()` | not needed: Temporal values are immutable |
| `a.compare(b)` | `compareDateValues(a, b)` from `reka-ui/date`, or the `compare` of both values' type (`Temporal.PlainDateTime.compare(a, b)`). Both return `-1`, `0` or `1`, where v2 returned a difference: test the sign |
| `isSameDay`, `isSameMonth`, `isToday`, `startOfMonth`, `endOfMonth`, `startOfWeek`, `getDayOfWeek` | the functions of the same names in `reka-ui/date` |
| `isWeekend(value, locale)` | `isWeekend(value, locale)` from `reka-ui/date` (Friday and Saturday in `he-IL`, `ar-SA`, …) |
| `value.timeZone` | `value.timeZoneId` |
| `value instanceof CalendarDate` | `isPlainDate(value)` from `reka-ui/date` (also `isPlainDateTime`, `isZonedDateTime`, `isPlainTime`) |
| `isCalendarDateTime(value)` from `reka-ui/date` | `isPlainDateTime(value)` (`isCalendarDateTime` is removed) |
| `formatter.custom(value.toDate(tz), options)` | `formatter.custom(value, options)`: `useDateFormatter` accepts Temporal values |
| `new DateFormatter(locale, options).format(value.toDate(tz))` | `useDateFormatter(locale).custom(value, options)`, or `value.toLocaleString(locale, options)` |

## Select closes on Tab

Pressing Tab in an open `SelectContent` now closes the select and moves focus to the next focusable element after `SelectTrigger`. Shift+Tab closes it and focuses the trigger. v2 swallowed Tab, so focus stayed in the open list. In both cases the highlighted item is not selected, unlike the native `<select>` ([#1228](https://github.com/unovue/reka-ui/issues/1228)). `update:open` reports the new `'focus-outside'` reason, which `SelectOpenChangeReason` now includes.

## `strictTemplates` support

Component props now type the common attributes and listeners a part passes to its element ([#2875](https://github.com/unovue/reka-ui/issues/2875)), so `<NavigationMenuRoot aria-label="Main">` type-checks with `vueCompilerOptions.strictTemplates` (or `checkUnknownProps` / `checkUnknownEvents`). They are typed only: they are not runtime props and still fall through to the element. Components that render no element of their own (`ConfigProvider`, the providers, `*Portal`, and roots such as `DialogRoot`, `PopoverRoot`, `TooltipRoot` or `HoverCardRoot`) do not type them, since there is no element to receive them. Exactly these are typed (the `PrimitiveHTMLAttributes` type):

- every `aria-*` attribute;
- `class`, `style`, `id`, `role`, `tabindex`, `title`, `lang`, `hidden`, `inert`, `draggable`, `spellcheck`, `autofocus`, `contenteditable`, `accesskey`, `enterkeyhint`, `inputmode`, `nonce`, `slot` and `part`;
- the listeners `@click`, `@dblclick`, `@contextmenu`, `@keydown`, `@keyup`, `@focus`, `@blur`, `@focusin`, `@focusout`, `@pointerdown`, `@pointerup`, `@pointermove`, `@pointerenter`, `@pointerleave`, `@mouseenter`, `@mouseleave`, `@mousedown`, `@mouseup`, `@touchstart`, `@touchend`, `@wheel`, `@scroll`, `@copy`, `@paste`, `@animationend` and `@transitionend`.

A component's own prop of the same name keeps its type (`dir`, `id`, `placeholder`, …), and an emit keeps its payload (`@select`, `@toggle`, `@change`, …).

Anything else still falls through at runtime but is unknown to `strictTemplates`: other DOM listeners (`@input`, `@drag`, …) and element-specific attributes (`href`, `alt`, `type`, `name`, …). For those, set `checkUnknownEvents: false` / `checkUnknownProps: false` in `vueCompilerOptions`, or render your own element with `as-child` (or a wrapper component that declares them).

`vue-tsc` checks `data-*` attributes on components under their camelized name (`data-state` as `dataState`), which no props type can declare. Add `"dataAttributes": ["data-*"]` to `vueCompilerOptions` to skip the check for them.

Props interfaces built on a Reka props type gain these attributes too, still without runtime props. In a wrapper, read an attribute that no props type declares through `useAttrs()`, not `props`. Some components do declare one as a prop, such as `id` on `CheckboxRoot`, and that one stays on `props`. A `ref()` holding such props next to VNodes can hit TypeScript's "excessively deep" error. When the state never holds a ref (not in the initial value, such as `{ toasts: [] }`, and not in anything assigned into it later), annotate the variable instead: `const state: Ref<State> = ref(initial)`.

## NumberField updates while typing

`NumberFieldRoot` now emits `update:modelValue` on each keystroke whose text parses to a new value (#1720, #2103). v2 emitted only when the input was blurred or Enter was pressed. The emitted value is the one blur would commit: clamped to `min`/`max` unless `allowInvalid` is set, and snapped to `step` only when `stepSnapping` is on (the default). A keystroke that parses to the current value (`12.` after `12`) emits nothing. The typed text itself is left alone until blur, Enter or a step (arrow keys, wheel, buttons) formats it, so typing `1.` does not jump back to `1`. Emptying the input emits `undefined`. The new reasons are `'input-change'` and `'input-clear'`.

For the old once-per-edit timing, listen to the new `valueCommit` event. It fires on blur or Enter after typing, when a step button is released (once per press-and-hold), and together with `update:modelValue` for keyboard and wheel steps. A focus and blur without changes emits nothing.

`valueCommit` reports only user edits, never a value the app sets itself, and fires once per press-and-hold where `update:modelValue` fires on every repeat. Keep a side effect on `update:modelValue` or a `watch` when it must run for programmatic changes or for each step of a held button.

```vue
<!-- v2: saved once per edit -->
<NumberFieldRoot v-model="price" @update:model-value="save" />

<!-- v3: same timing -->
<NumberFieldRoot v-model="price" @value-commit="save" />
```

## ComboboxCancel clears the value

`ComboboxCancel` now clears the selected value as well as the input text: `reset-model-value-on-clear` on `ComboboxRoot` defaults to `true` (v2: `false`). Pressing it sets the value to `null` (`[]` with `multiple`) and emits `update:modelValue` with `reason: 'clear-press'`, then empties the input. In v2 it only emptied the input and kept the selection. The same default applies to `useComboboxRoot()`. `AutocompleteCancel` is unchanged: an autocomplete's value is the input text, which it already cleared. Both buttons now do nothing while the root is `disabled`; v2 still emptied the input.

To keep the v2 behavior, set the prop to `false`:

```vue
<!-- v2: Cancel cleared only the text -->
<ComboboxRoot v-model="fruit">

<!-- v3: same behavior -->
<ComboboxRoot v-model="fruit" :reset-model-value-on-clear="false">
```

`reset-model-value-on-clear` (or `:reset-model-value-on-clear="true"`) is now the default and can be removed. To keep the value for one press only, cancel the `'clear-press'` change in `beforeUpdate:modelValue`; that keeps the input text too. A model bound to the root must accept `null` (or `[]`), which the `null` changes in [Combobox and Autocomplete roots](#combobox-and-autocomplete-roots) already require.

## Form reset restores Reka UI controls

A native form reset (a `type="reset"` button, or `form.reset()`) now puts the Reka UI form controls listed below back to their `defaultValue`, or to its empty value when it has none. In v2 a reset left them as they were: the value, what the control showed and what the form submitted all stayed, because the hidden input each control renders always carried the current value as its default. Inside a `FormRoot`, v2 cleared each `FieldRoot`'s touched, dirty and validation state, and still kept the values.

The controls are Checkbox, CheckboxGroup, Switch, RadioGroup, Toggle, ToggleGroup, Slider, NumberField, PinInput, TagsInput, Select, Combobox, Autocomplete, Listbox, Editable, DateField, TimeField, DateRangeField, TimeRangeField, DatePicker, DateRangePicker, ColorField, ColorArea, ColorSlider, ColorSwatchPicker and SliderArea. They reset whether or not they have a `name`, in a plain `<form>` as well as in a `FormRoot`, and with `as-child` too.

- **Uncontrolled** (`default-value`): the value goes back to the default.
- **Controlled** (`v-model`): the control emits `update:modelValue` with its `defaultValue`, or with its empty value when it has none (the value an uncontrolled control starts with, such as `false` for a Switch or `undefined` for a RadioGroup), so the bound state changes. Pass `default-value` next to `v-model` to choose what a reset restores.
- The change carries `details.reason === 'none'` and the `reset` event as `details.event`. `beforeUpdate:modelValue` can cancel it. Nothing is emitted when the value already equals the default.
- A `FieldRoot` clears its state on a reset in a plain `<form>` too, not only in a `FormRoot`.
- `preventDefault()` on the `reset` event now also keeps the `FieldRoot` state. In v2 a `FormRoot` cleared it even when the reset was prevented.

```vue
<!-- v2: a reset left `plan` on the option the user picked -->
<RadioGroupRoot v-model="plan" name="plan" />

<!-- v3: a reset emits `undefined`. Give it the value to go back to -->
<RadioGroupRoot v-model="plan" name="plan" default-value="free" />
```

To keep a value through a reset, cancel the change:

```vue
<SwitchRoot
  v-model="darkMode"
  @before-update:model-value="(value, details) => details.event?.type === 'reset' && details.cancel()"
/>
```

`useForm().reset()` resets the form natively, so it follows the same rules. A control of your own built with `useFieldControl()` is not reset for you; see [Resetting](./forms#resetting).

## Disabled controls in an invalid Field

A disabled `CheckboxRoot`, or a `SelectTrigger` whose `SelectRoot` or trigger is disabled, no longer renders `aria-invalid="true"` inside an invalid `FieldRoot`, as every other disabled control already did. v2 marked them invalid. `data-invalid` still describes the field's state, so styles keyed on it are unchanged; an `aria-invalid` you pass yourself still wins. A selector that must still match a disabled checkbox or select trigger in an invalid field needs the same control selector with `[data-invalid]:not([aria-invalid])` next to its `[aria-invalid="true"]` one, for example `.checkbox[aria-invalid="true"], .checkbox[data-invalid]:not([aria-invalid])`. Keep it scoped to the control, since the invalid `FieldRoot` carries `data-invalid` too; the `:not()` lets an `aria-invalid` you set yourself still decide. Tests that expect `aria-invalid` on such a control, without setting it, should expect it to be absent.

## Pagination keeps the page within the page count

`clampPage` on `PaginationRoot` now defaults to `true` (v2: `false`), and so does the `clampPage` option of `usePagination()`. When `total` or `itemsPerPage` drops so that the current page is past the last page, the page moves to the last page and `update:page` is emitted (reason `'imperative-action'`). A page that is already out of range when the pagination mounts is moved too. A `total` of `0` resets the page to `1`. In v2 the page stayed where it was and only navigation was kept within the page count.

A `total` that drops to `0` while new data loads now sends the user back to page 1. Keep the previous `total` while loading, or set the prop to `false` for the v2 behavior:

```vue
<!-- v2: the page stayed past the last page -->
<PaginationRoot v-model:page="page" :total="total">

<!-- v3: same behavior -->
<PaginationRoot v-model:page="page" :total="total" :clamp-page="false">
```

`clamp-page` (or `:clamp-page="true"`) is now the default and can be removed.

## NavigationMenu viewport avoids clipping ancestors

`avoidClipping` on `NavigationMenuViewport` now defaults to `true` (v2: `false`), and so does the `avoidClipping` option of `useNavigationMenuViewport()`. The viewport is kept inside the ancestors that clip it (an `overflow` other than `visible`, or paint containment), such as a scrolling sidebar or a card with `overflow: hidden`, instead of only inside the document. With no clipping ancestor it is still kept inside the document.

`--reka-navigation-menu-viewport-left` and `--reka-navigation-menu-viewport-top` are now measured from the viewport's containing block instead of from the root. When the root is that containing block, the values differ only by the root's border, so a viewport under a root with a border moves by the border width. To keep the v2 positioning, set the prop to `false`:

```vue
<!-- v2: kept inside the document, measured from the root -->
<NavigationMenuViewport />

<!-- v3: same behavior -->
<NavigationMenuViewport :avoid-clipping="false" />
```

`avoid-clipping` (or `:avoid-clipping="true"`) is now the default and can be removed.

## A required PinInput needs every input

`requireComplete` on `PinInputRoot` now defaults to `true` (v2: `false`). A `required` PinInput is valid only once every mounted input has a value, so a form with a partly entered PIN does not submit and the hidden input reports the validation message `Please fill in every PIN field.` (translatable as `pinInputIncomplete`, see [Internationalization](./i18n)). In v2 any nonempty PIN satisfied `required`. A PinInput without `required` is unchanged.

To accept a PIN shorter than the number of inputs, such as a 4 to 6 digit code in 6 inputs, set the prop to `false`:

```vue
<!-- v2: a partial PIN satisfied `required` -->
<PinInputRoot v-model="code" name="code" required>

<!-- v3: same behavior -->
<PinInputRoot v-model="code" name="code" required :require-complete="false">
```

`require-complete` (or `:require-complete="true"`) is now the default and can be removed.

## Listbox keeps focus when its value changes

`keepFocusOnValueChange` on `ListboxRoot` now defaults to `true` (v2: `false`), and so does the `keepFocusOnValueChange` option of `useListboxRoot()`. When code changes `modelValue` while focus is outside the listbox, for example while the user types in a text input, the selected item is highlighted and becomes the tab stop, but focus stays where it is and the page is not scrolled to the listbox. A virtualized list still scrolls its own viewport to the item. In v2 the change moved focus to the item and scrolled it into view. When focus is already inside the listbox, focus follows the new item as before, and clicks, keyboard navigation and typeahead are unchanged. `ColorSwatchPickerRoot` now has the same prop, with the same default. `ComboboxRoot` and `AutocompleteRoot` are unchanged. `useListboxRoot()` needs its `element` option for this: without it, focus can't be told to be outside, so a programmatic change still moves focus as in v2.

To move focus to the item on every programmatic change, set the prop to `false`:

```vue
<!-- v2: a value set from code moved focus to the item -->
<ListboxRoot v-model="fruit">

<!-- v3: same behavior -->
<ListboxRoot v-model="fruit" :keep-focus-on-value-change="false">
```

`keep-focus-on-value-change` (or `:keep-focus-on-value-change="true"`) is now the default and can be removed.
