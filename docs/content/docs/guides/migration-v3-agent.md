---
title: Migration - v2 to v3 with an AI agent
description: The v2 to v3 migration guide rewritten as instructions for an AI coding agent. Point your agent at this page and review the diff.
---

# Migration - v2 to v3 with an AI agent

<Description>
The v2 to v3 migration guide rewritten as instructions for an AI coding agent. Point your agent at this page and review the diff.
</Description>

<llm-exclude>

## How to use this page

Everything below the line is written for an AI coding agent (Claude Code, Cursor, Copilot, Codex, …), not for you. Hand it to the agent as the raw markdown of this page, which the site serves at the same path with a `.md` extension, and ask it to migrate your project:

```sh
claude "Read https://reka-ui.com/docs/guides/migration-v3-agent.md and migrate this project from Reka UI v2 to v3."
```

The agent applies the mechanical rewrites, asks you about the few cases that need a decision, and finishes with a report of what it changed. Review that diff the way you would review a pull request; the human-readable version of the same changes is the [Migration to v3](./migration-v3) guide.

Reka UI v3 is still in progress, so this page grows as breaking changes land on the `v3` branch. Re-run the migration against the latest version of this page when you upgrade to a newer v3 pre-release.

---

</llm-exclude>

## Instructions for the agent

You are migrating a Vue project from Reka UI v2 to Reka UI v3. Work through the sections below in order. Each one says what changed, how to find the affected code, the rules for rewriting it, and how to verify the result. Apply the mechanical rewrites yourself. Where a rule says *ask*, stop and ask the developer instead of guessing. Do not change anything this page does not ask you to change: apart from the month and year pickers covered in section 6, the color value type covered in section 10 and the date value types covered in section 30, component names, props, slots and `v-model` bindings are unchanged in v3. The `--reka-*` CSS custom properties keep their v2 names and meanings; leave them as they are.

### Before you start

1. Record a baseline: run the project's type-check, lint and test commands and note what already fails, so you can tell your changes apart from pre-existing failures.
2. Upgrade the dependency to the v3 line (`reka-ui@^3`, or the exact pre-release the developer asked for) with the project's package manager, and check that any Nuxt module or resolver usage (`reka-ui/nuxt`, `reka-ui/resolver`) resolves after the upgrade.
3. Decide the search scope: every `.vue`, `.ts`, `.tsx`, `.js`, `.jsx`, `.css`, `.scss`, `.html` and `.md` file in the project's own source, plus shared styling files such as `cva` / `tailwind-variants` / `class-variance-authority` definitions, UnoCSS shortcuts and design-token files. Skip `node_modules`, build output and lockfiles.

### 1. `data-state` vocabulary

**What changed.** `data-state` now answers exactly one of two questions. Disclosure ("is this surface revealed?") is `open` or `closed`. Selection ("is this control in its affirmative state?") is `checked` or `unchecked`, with `indeterminate` only on tri-state controls. Both values are always emitted, so `data-state` is never absent, and qualifiers such as *how* a surface opened live in their own attribute. Three multi-value machines are exempt: Progress (`indeterminate` / `loading` / `complete`) and the Splitter resize handle (`drag` / `hover` / `inactive`) are unchanged, and Stepper keeps `completed` but renames `active` / `inactive` to `current` / `upcoming`.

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
| `TooltipContent` | `closed` / `delayed-open` / `instant-open` | `open` / `closed`, plus a boolean `data-delayed` attribute while open when the open was delayed |
| `TooltipTrigger` | `closed` / `delayed-open` / `instant-open` | no `data-state`: `data-popup-open` while open, plus `data-delayed` (see *Popup triggers use `data-popup-open`* below) |
| Everything already on `open` / `closed` or `checked` / `unchecked` / `indeterminate` | unchanged | unchanged |

**How to find it.** Search the scope for these patterns (case-sensitive, all of them):

- Tailwind variants: `data-[state=`, `group-data-[state=`, `peer-data-[state=`, including quoted values such as `data-[state='on']` and named groups such as `group-data-[state=open]/item`.
- CSS attribute selectors: `[data-state=`, `[data-state =`, with single, double or no quotes.
- Presence-only selectors: `[data-state]` and `:not([data-state])`.
- JavaScript reads: `dataset.state`, `getAttribute('data-state')`, `data-state` inside test assertions and snapshot files.

**Rewrite rules.**

- Only rewrite a selector or read that targets a Reka UI part: the element is a Reka component, the class or variant is applied to one, or the shared style is consumed by one. `data-state` is a common convention, so custom components and other libraries in the project may emit the same words (`open`, `expanded`, `active`, …); those are out of scope and must stay as they are. When a selector's target is unclear, leave it unchanged and *ask*, listing the file and line.
- For a Reka UI part, the following values map the same way whichever part it is: `on` → `checked`, `off` → `unchecked`, `visible` → `open`, `hidden` → `closed`, `expanded` → `open`, `collapsed` → `closed`, `instant-open` → `open`.
- `delayed-open` → `open` **and** `data-delayed`. In Tailwind: `data-[state=delayed-open]:` → `data-[state=open]:data-[delayed]:` (keep any `group-` / `peer-` prefix and `/name` suffix on both variants; on Tailwind 3 the bare `data-delayed:` form does not exist, so always use `data-[delayed]:`). In CSS: `[data-state='delayed-open']` → `[data-state='open'][data-delayed]`. If a rule targeted `instant-open` specifically, use `[data-state='open']:not([data-delayed])` in CSS.
- `active` / `inactive` depend on the component the selector styles, so decide **per selector**, not per file:
  - Tabs, TagsInput or Rating → `checked` / `unchecked`.
  - Stepper → `current` / `upcoming` (`completed` is unchanged).
  - The Splitter resize handle → keep `inactive` as it is.
  - Work out the component from the element the class or selector applies to: the Reka component it is rendered on, the component name in a `cva` / variants object or its consumer, a class name such as `.TabsTrigger` or `.StepperItem`, or the surrounding markup. A shared variants file that serves both Tabs and Stepper must be split so each gets its own value. If you cannot tell which component a selector styles, leave it unchanged and *ask*, listing the file and line.
- Presence-only selectors on a Reka UI part: because both values are now always present, `[data-state]` matches every part and `:not([data-state])` matches nothing. Rewrite them to the explicit value they were standing in for: an unlit `RatingItemIndicator` is `unchecked`, a non-collapsible `SplitterPanel` is `open`, a `CollapsibleContent` on its first mount is `open` or `closed` like any other.
- JavaScript reads of a Reka UI part follow the same mapping as the selectors (`el.dataset.state === 'active'` on a tab becomes `'checked'`). Update test assertions and re-record snapshots that contain the old values.
- Slot props that carry the same state: the `state` slot prop of `Toggle` is `checked` / `unchecked` instead of `on` / `off`, and the `state` slot prop of `StepperItem` is `current` / `upcoming` instead of `active` / `inactive` (`completed` is unchanged). Search for `v-slot`, `#default` and `slotProps` on those parts and rewrite comparisons such as `state === 'on'`; the type-check flags them. `CheckboxRoot`'s `state` slot prop is unchanged.
- Project-level variants and shortcuts that wrap a `data-state` value: Tailwind `@custom-variant` (v4) and `addVariant` / `matchVariant` (v3 plugins), UnoCSS `variants` and `shortcuts`, and Sass / PostCSS mixins. A variant such as `@custom-variant data-active (&:where([data-state=active], [data-active]))` keeps matching through its second selector, so nothing fails, but the `data-state` half is dead on a Reka UI part. Rewrite the value with the rules above when the variant styles Reka UI parts; *ask* when it also serves other components.
- Leave alone: `data-orientation`, `data-side`, `data-align`, `data-disabled`, `data-highlighted`, `data-selected`, `data-active` (that one is the roving-focus tab stop, unrelated to `data-state`), and every value that is already `open` / `closed` / `checked` / `unchecked` / `indeterminate`.

**Verify.** After the rewrite, a search for `data-[state=` and `[data-state` must show, on selectors that target a Reka UI part, no `on`, `off`, `visible`, `hidden`, `expanded`, `collapsed`, `delayed-open` or `instant-open`, and `active` / `inactive` only on Splitter resize-handle selectors (`inactive`) or on selectors you deliberately left for the developer to decide. Selectors for other libraries' components keep their own values. Presence-only `[data-state]` selectors must be gone. No `state` slot prop of a `Toggle` or `StepperItem` is compared with `on`, `off`, `active` or `inactive`, and every project-level variant that wraps `data-state` uses the v3 values.

#### Popup triggers use `data-popup-open`

**What changed.** A popup trigger no longer renders `data-state`. It carries an empty `data-popup-open` attribute while its popup is open, and none while the popup is closed. The affected parts are `DialogTrigger`, `AlertDialogTrigger`, `DrawerTrigger`, `PopoverTrigger`, `TooltipTrigger`, `HoverCardTrigger`, `DropdownMenuTrigger`, `DropdownMenuSubTrigger`, `ContextMenuTrigger`, `ContextMenuSubTrigger`, `MenubarTrigger`, `MenubarSubTrigger`, `SelectTrigger`, `ComboboxTrigger`, `NavigationMenuTrigger`, `DatePickerTrigger` and `DateRangePickerTrigger`, and their custom elements (`reka-dialog-trigger`, `reka-popover-trigger`, …). Content, overlay and viewport parts keep `data-state="open"` / `"closed"`. `AccordionTrigger`, `CollapsibleTrigger`, `TabsTrigger` and `StepperTrigger` keep their `data-state`. `data-delayed`, `data-highlighted`, `data-disabled` and `data-placeholder` on the triggers are unchanged.

**How to find it.** Reuse the search from this section, then keep only the hits on a trigger. These two searches narrow it down:

```sh
grep -rnE "data-\[state=['\"]?(open|closed)['\"]?\]|\[data-state=['\"]?(open|closed)['\"]?\]" src
grep -rnE "Trigger[^>]*data-\[state=|trigger[^>]*data-\[state=|Trigger\[data-state" src
```

A class string often spans several lines, so check the element each hit is applied to rather than relying on the second search alone.

**Rewrite rules.**

- Rewrite a selector or read only when its element is one of the triggers above: the trigger component itself, the element it renders `asChild` onto, a class such as `.SelectTrigger` used on one, or a `group` / `peer` that is the trigger. Selectors on content, overlay and viewport parts stay as they are. When you cannot tell whether an element is a trigger, leave it and *ask*, listing the file and line.
- Tailwind: `data-[state=open]:` → `data-[popup-open]:`, `group-data-[state=open]:` → `group-data-[popup-open]:` (keep any `/name` suffix), `data-[state=closed]:` → `[&:not([data-popup-open])]:`, `[&[data-state=open]>svg]:` → `[&[data-popup-open]>svg]:`. On `TooltipTrigger`, `data-[state=delayed-open]:` → `data-[popup-open]:data-[delayed]:`.
- CSS: `[data-state='open']` → `[data-popup-open]`, `[data-state='closed']` → `:not([data-popup-open])`, with any quotes.
- JavaScript and tests: `getAttribute('data-state') === 'open'` or `dataset.state === 'open'` on a trigger → `hasAttribute('data-popup-open')`; an assertion that a trigger is `closed` → the attribute is absent. `aria-expanded` is an alternative only on triggers that render it: `TooltipTrigger` and `HoverCardTrigger` don't.
- Headless composables: the trigger state of the families above is `{ popupOpen: boolean }` instead of `{ state: 'open' | 'closed' }` (`TooltipTrigger` keeps `delayed`). Rewrite `trigger.state.value.state === 'open'` → `trigger.state.value.popupOpen`; the type-check flags every read.
- A selector that relied on the trigger *overwriting* a control's `data-state` (for example styling a `Toggle` rendered `asChild` in a `TooltipTrigger` with `data-[state=open]:`) now sees the control's own `checked` / `unchecked`. Rewrite it to `data-[popup-open]:`.

**Verify.** No `data-[state=open]`, `data-[state=closed]`, `[data-state='open']` or `[data-state='closed']` remains on a trigger listed above. Tests that read a trigger's open state use `data-popup-open`, or `aria-expanded` on triggers that render it. No composable code reads a trigger's `state.value.state`.

### 2. Change events carry details

**What changed.** `update:*` events on stateful roots now receive a second argument, a `ChangeEventDetails` object with `reason`, `event`, `isCanceled` and `cancel()`, and a cancellable `beforeUpdate:*` event fires before every change. `v-model` keeps working unchanged. Uncontrolled components emit synchronously from the interaction instead of from a watcher on the next tick, and a component that mounts uncontrolled and later receives a defined model value becomes controlled from then on, even if the model is later cleared to `undefined`.

Converted so far: `SwitchRoot`, `TabsRoot`, `Toggle`, `ToggleGroupRoot`, `CheckboxRoot`, `CheckboxGroupRoot`, `RadioGroupRoot`, `ListboxRoot`, `AccordionRoot` (`modelValue`), `DropdownMenuRoot`, `DropdownMenuSub`, `ContextMenuRoot`, `ContextMenuSub`, `MenubarRoot` (`modelValue`), `MenubarSub`, `DialogRoot`, `AlertDialogRoot`, `PopoverRoot`, `TooltipRoot`, `HoverCardRoot`, `CollapsibleRoot`, `DateFieldRoot`, `TimeFieldRoot`, `DateRangeFieldRoot` and `TimeRangeFieldRoot` (`modelValue`, `placeholder`; section 20), `DatePickerRoot` and `DateRangePickerRoot` (`modelValue`, `placeholder`, `open`, `view`, and `startValue` on `DateRangePickerRoot`; section 20), `CalendarRoot` and `RangeCalendarRoot` (`modelValue`, `placeholder`, `view`), `ColorAreaRoot`, `ColorFieldRoot`, `ColorSliderRoot` and `ColorSwatchPickerRoot` (`modelValue`), `ComboboxRoot` and `AutocompleteRoot` (`modelValue`, `open`; section 16), `NumberFieldRoot`, `PinInputRoot`, `RatingRoot`, `SliderRoot`, `SliderAreaRoot`, `TagsInputRoot`, `TagGroupRoot` and `EditableRoot` (`modelValue`; sections 17 and 18), `SelectRoot` (`modelValue`, `open`; section 19), `TreeRoot` (`modelValue`, `expanded`; section 21), `PaginationRoot` (`page`), `StepperRoot` (`modelValue`), `ToolbarToggleGroup` (through the `ToggleGroupRoot` it wraps), `NavigationMenuRoot` and `NavigationMenuSub` (`modelValue`; section 23), `ToastRoot` (`open`; section 23), `SplitterGroup` (`layout`; section 22), `DrawerRoot` (`open`, `snapPoint`; section 28), `CarouselRoot` (`modelValue`, `playing`; section 29), and the `CheckboxItem` and `RadioGroup` parts of `DropdownMenu`, `ContextMenu` and `Menubar` (`modelValue`; section 29). `ProgressRoot` has no change model and keeps its single-argument correction events (section 22). On the converted families an `update:*` event fires only when the value actually changes; re-selecting the current value emits nothing, and a multiple selection is compared entry by entry (a `ListboxRoot` with `multiple` and `selection-behavior="replace"` no longer emits a fresh `[value]` array for a re-pressed item). `ColorAreaRoot` also now emits `change` (declared but never fired in v2) on every pointer move and arrow-key step that changes the color, and `changeEnd` after each keyboard step as well as on pointer release; both carry a `Color` object (section 10). Section 29 lists the parts that keep a single-argument `update:*` on purpose; treat those as unchanged. `DrawerRoot` is on this contract too; its rewrite rules are in section 28.

**How to find it.** Search for listeners and emit declarations on those roots: `@update:open`, `@update:model-value`, `@update:modelValue`, `@update:placeholder`, `'update:open'`, `'update:modelValue'`, `'update:placeholder'`, `onUpdate:open`, `onUpdate:modelValue`, `onUpdate:placeholder`, `defineEmits` in components that wrap one of the roots, `useForwardPropsEmits`, `emitted('update:open')` and `toHaveBeenCalledWith` in tests, and `watch(` calls that react to these models.

**Rewrite rules.**

- A listener that only reads the first argument keeps working. Leave it unchanged.
- A wrapper component that re-declares the emit type needs the new tuple shape, importing the details type and the family's reason union from `reka-ui`:

  ```ts
  type Emits = {
    'update:open': [value: boolean] // [!code --]
    'update:open': [value: boolean, details: ChangeEventDetails<DialogOpenChangeReason>] // [!code ++]
  }
  ```

  The reason unions, all exported from `reka-ui`, are `DialogOpenChangeReason` (also exported as `AlertDialogOpenChangeReason`), `PopoverOpenChangeReason`, `TooltipOpenChangeReason`, `HoverCardOpenChangeReason`, `MenuOpenChangeReason` (shared by the DropdownMenu, ContextMenu and Menubar parts, and also exported as `DropdownMenuOpenChangeReason`, `ContextMenuOpenChangeReason` and `MenubarChangeReason`), `SwitchChangeReason`, `TabsChangeReason`, `ToggleChangeReason`, `ToggleGroupChangeReason`, `CheckboxChangeReason`, `CheckboxGroupChangeReason`, `RadioGroupChangeReason`, `ListboxChangeReason`, `AccordionChangeReason`, `CollapsibleChangeReason`, `DatePickerOpenChangeReason`, `DateRangePickerOpenChangeReason`, `CalendarChangeReason`, `RangeCalendarChangeReason`, `ColorAreaChangeReason`, `ColorFieldChangeReason`, `ColorSliderChangeReason`, `ColorSwatchPickerChangeReason`, `ComboboxChangeReason`, `ComboboxOpenChangeReason` (the `open` reasons of both `ComboboxRoot` and `AutocompleteRoot`), `AutocompleteChangeReason`, `NumberFieldChangeReason`, `PinInputChangeReason`, `RatingChangeReason`, `SliderChangeReason`, `SliderAreaChangeReason`, `TagsInputChangeReason`, `TagGroupChangeReason`, `EditableChangeReason`, `SelectChangeReason`, `SelectOpenChangeReason`, `TreeChangeReason`, `TreeExpandedChangeReason`, `PaginationChangeReason`, `StepperChangeReason`, `DateFieldChangeReason`, `TimeFieldChangeReason`, `DateRangeFieldChangeReason` and `TimeRangeFieldChangeReason` (one union: `'segment-input' | 'segment-increment' | 'segment-decrement' | 'segment-clear' | 'step-snap'`), `DatePickerChangeReason` (`DateFieldChangeReason | CalendarChangeReason`) and `DateRangePickerChangeReason` (`DateRangeFieldChangeReason | RangeCalendarChangeReason`), `SplitterLayoutChangeReason`, `CarouselChangeReason`, `CarouselPlayingChangeReason`, `NavigationMenuChangeReason`, `ToastOpenChangeReason`, and `MenuCheckboxItemChangeReason` and `MenuRadioGroupChangeReason` (both `'item-press'`, for the menu checkbox items and radio groups). `ToolbarToggleGroup` reports `ToggleGroupChangeReason`. `details.reason` is the family union plus the shared `BaseChangeReason` (`'imperative-action'` for programmatic changes such as a slot's `close()`), so a `switch` over the family union alone is incomplete.
- Wrappers that forward with `useForwardPropsEmits` need no change.
- A listener bound as a function reference whose function takes a second parameter (optional or not) now receives the details object in that parameter: `@update:model-value="handleChange"` with vee-validate's `handleChange(value, shouldValidate)`, TanStack Form's `field.handleChange(updater, options)`, or your own `(value, silent = false) =>`. Search for `@update:` and `onUpdate:` bindings whose value is a bare identifier or member expression (no arrow, no call), and wrap each one whose function has a second parameter that is not meant for the change details: `@update:model-value="(value) => handleChange(value)"`. Leave functions with a single parameter unchanged, and leave functions whose second parameter is the details (typed `ChangeEventDetails`, or reading `.reason`, `.event` or `.cancel()`) unchanged, since wrapping them would drop the details.
- `CalendarRoot`'s `update:modelValue` (and `CalendarRootEmits['update:modelValue']`) is typed `DateValue | DateValue[] | undefined`, covering `multiple`; v2 declared `DateValue | undefined`. A handler typed `(value: DateValue | undefined) =>` fails the type-check: widen its parameter and narrow with `Array.isArray(value)`, or keep the narrow type with a cast only where the calendar is never `multiple`. Do not change runtime logic.
- Custom parts built on `injectAccordionRootContext()` or `injectCollapsibleRootContext()`: the Accordion root context's `modelValue` is now a readonly `ComputedRef`, so call `changeModelValue` instead of assigning it, and `changeModelValue(value, reason?, event?)` now takes an optional reason and native event and returns a boolean (`false` when the change was cancelled or did not change the value). On the Collapsible root context, `onOpenToggle(event?)` accepts the native event, `onContentFound(event)` is new, and `contentId` is backed by a ref, so assigning it also updates the trigger's `aria-controls`.
- Tests: an assertion such as `expect(emit).toHaveBeenCalledWith(true)` or `expect(wrapper.emitted('update:open')[0]).toEqual([true])` now fails because of the extra argument. Assert on the first element (`[0][0]`) or use `expect.objectContaining({ reason: '…' })` for the details. Tests that awaited a tick for an uncontrolled emit may now see it synchronously; remove waits only if the test's intent is unchanged.
- A `watch` on the model that relied on the old next-tick emit ordering may observe the change one tick earlier. Only change such code if a test or the developer confirms the ordering mattered.
- Do not add `beforeUpdate:*` handlers on your own; they are an opportunity (cancel a close while a form is dirty, for example), not a migration requirement.

**Verify.** The project's type-check must pass. Every test that asserts on an `update:*` payload of a converted family must pass.

### 3. ESM only, Vue 3.5 and Node 22

**What changed.** v3 requires Vue 3.5.22 or later (`vue` peer `>= 3.5.22`) and Node 22 or later wherever the package runs on the server; it depends on VueUse 15, which requires Vue 3.5 and Node 22, and whose types need Vue 3.5.22. Generated ids always come from Vue's `useId()` unless an `id` or a `ConfigProvider` `use-id` is given; the Vue 3.4 counter fallback is gone. v3 also ships ES modules only. The CommonJS build and the `require` export conditions are gone, for `reka-ui` and for its `reka-ui/nuxt`, `reka-ui/resolver`, `reka-ui/namespaced`, `reka-ui/date`, `reka-ui/constant` and `reka-ui/internal` entries.

**How to find it.** Check the installed `vue` version and the Node version in `package.json` `engines`, `.nvmrc` / `.node-version`, Dockerfiles and CI. Search for `require('reka-ui` and `require("reka-ui`, and check the test runner and any Node scripts that load the package.

**Rewrite rules.** If `vue` resolves below 3.5.22, *ask* before upgrading it, since it affects the whole app. If the project pins Node below 22 for server code, *ask* before changing it. Keep a `ConfigProvider` `use-id`; it still takes precedence. Replace `require()` with `import` (or dynamic `import()` inside CommonJS files). Vite, Nuxt and Vitest need nothing else. Jest projects must run Jest in ESM mode: the package's `exports` only have an `import` condition, so a CommonJS Jest cannot resolve `reka-ui`, and a `transformIgnorePatterns` exception does not help. If switching Jest to ESM mode is not possible, *ask* about moving the tests to Vitest. If the project's own package is CommonJS and cannot move to ESM, *ask* before restructuring it.

**Verify.** The build and the test runner start without a "Cannot use import statement" or "require() of ES Module" error.

### 4. Generated ids

**What changed.** The ids Reka UI generates for overlay parts (Dialog and AlertDialog content, title and description; Drawer content, title and description; Popover trigger and content; DropdownMenu trigger and content; the Tooltip label the trigger's `aria-describedby` points at) are now derived from the root, so their shape differs from v2 (for example `reka-tooltip-<n>-content` instead of `reka-tooltip-content-<n>`). A `MenubarMenu` now allocates its content id when the menu is set up, not when its content first renders, so the numbering of the other generated ids in a page can shift.

**How to find it.** Search for `reka-dialog-`, `reka-alert-dialog-`, `reka-drawer-`, `reka-popover-`, `reka-dropdown-menu-`, `reka-menubar-content-`, `reka-tooltip-` and for `aria-describedby` / `aria-labelledby` / `aria-controls` values in tests and selectors.

**Rewrite rules.** Never depend on the shape of a generated id. In tests, select by role, label or text (`getByRole('dialog')`, `getByRole('tooltip')`) or compare the attribute to the id read from the other element. In CSS, style by data attribute or class, not by generated id. Code that passes its own `id` to a part is unaffected, except that the paired attribute now follows it: the trigger and content of Collapsible, Accordion, Popover and Tabs, and the trigger, content, title and description of Dialog, AlertDialog and Drawer, take an `id` prop that `aria-controls` / `aria-labelledby` / `aria-describedby` point at (in Tabs, per `value`). `CollapsibleContent` and `AccordionContent` used to drop a passed `id`; they now render it. Remove code that copied a custom id into those attributes by hand.

### 5. Disabled triggers rendered `asChild`

**What changed.** A disabled `Toggle`, `ToggleGroupItem` or `CheckboxRoot` ignores a user click even when it renders `asChild` onto an element without native `disabled` behaviour (a `div`, a link, a custom component). In v2 only the native `disabled` attribute blocked the click, so those elements still toggled.

**How to find it.** Search for `Toggle`, `ToggleGroupItem` and `CheckboxRoot` used with both `as-child` (or `asChild`) and `disabled` (or `:disabled`), where the child is not a `<button>`.

**Rewrite rules.** Nothing to rewrite in most projects: the new behaviour is what a disabled control should do. If a test or handler expects the disabled control to toggle on click, *ask* before changing it; do not remove `disabled` on your own.

**Verify.** Tests that click a disabled `asChild` control assert that the value did not change.

### 6. Calendar views replace the month and year pickers

**What changed.** The `MonthPicker`, `MonthRangePicker`, `YearPicker` and `YearRangePicker` families no longer exist. `CalendarRoot` and `RangeCalendarRoot` take a `granularity` (`day` | `month` | `year`) that sets what a selection commits, so a month picker is a `Calendar` with `granularity="month"`. The cell parts of `Calendar`, `RangeCalendar`, `DatePicker` and `DateRangePicker` take one `value` prop instead of `date` / `day` + `month`, and the grid part takes the page it renders.

| v2 | v3 |
| --- | --- |
| `MonthPickerRoot` | `CalendarRoot` with `granularity="month"` |
| `YearPickerRoot` | `CalendarRoot` with `granularity="year"` |
| `MonthRangePickerRoot` | `RangeCalendarRoot` with `granularity="month"` |
| `YearRangePickerRoot` | `RangeCalendarRoot` with `granularity="year"` |
| `MonthPicker<Part>`, `YearPicker<Part>` (`Cell`, `CellTrigger`, `Grid`, `GridBody`, `GridRow`, `Header`, `Heading`, `Next`, `Prev`) | `Calendar<Part>` |
| `MonthRangePicker<Part>`, `YearRangePicker<Part>` | `RangeCalendar<Part>` |
| `MonthPicker<Part>Props`, `YearPickerRootEmits` and the other exported types | the `Calendar<Part>…` / `RangeCalendar<Part>…` type of the same part |
| `MonthPicker.*`, `MonthRangePicker.*`, `YearPicker.*`, `YearRangePicker.*` from `reka-ui/namespaced` | `Calendar.*`, `RangeCalendar.*` |
| `isMonthDisabled`, `isYearDisabled` | `isDateDisabled` |
| `isMonthUnavailable`, `isYearUnavailable` | `isDateUnavailable` |
| `maximumDays`, `maximumMonths`, `maximumYears` | `maximumLength` |
| `<…Cell :date="x">` | `<…Cell :value="x">` |
| `<…CellTrigger :day="x" :month="page.value">` | `<…CellTrigger :value="x">`, and `:value="page.value"` on the enclosing `…Grid` |
| `<MonthPickerCellTrigger :month="x">`, `<YearPickerCellTrigger :year="x">` | `<CalendarCellTrigger :value="x">` |
| cell trigger slot props `dayValue`, `monthValue`, `yearValue` | `cellValue` |

**How to find it.** Search for `MonthPicker`, `MonthRangePicker`, `YearPicker`, `YearRangePicker` (imports, templates, types, auto-import or resolver configuration), and for every `CalendarCell`, `CalendarCellTrigger`, `CalendarGrid`, `RangeCalendarCell`, `RangeCalendarCellTrigger`, `RangeCalendarGrid`, `DatePickerCell`, `DatePickerCellTrigger`, `DatePickerGrid`, `DateRangePickerCell`, `DateRangePickerCellTrigger` and `DateRangePickerGrid` in templates, including the namespaced forms (`Calendar.Cell`, …). Also search for `maximumDays`, `maximum-days`, `maximumMonths`, `maximum-months`, `maximumYears`, `maximum-years`, `dayValue`, `monthValue`, `yearValue`, `isMonth`, `isYear`, and for `data-selected`, `data-selection-start`, `data-selection-end`, `data-highlighted-start` and `data-highlighted-end` in selectors and tests.

**Rewrite rules.**

- Rename the removed families with the table above and add the matching `granularity` to the root. Keep every other prop: `v-model`, `v-model:placeholder`, `minValue`, `maxValue`, `yearsPerPage`, `multiple`, `fixedDate`, `allowNonContiguousRanges` and the rest have the same names on `CalendarRoot` / `RangeCalendarRoot`.
- The root's `grid` slot prop is always an array of pages. The month and year pickers exposed one object, so wrap their grid in a loop and pass the page to the grid part:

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

- In existing day calendars, date pickers and date range pickers: replace `:date` on the cell and `:day` on the cell trigger with `:value`, delete `:month` from the cell trigger, and add `:value` with the same expression that `:month` had (usually `month.value`) to the enclosing grid part. Do not skip the grid: without `value` it cannot mark the days of the neighbouring months as `data-outside-view`.
- A matcher renamed to `isDateDisabled` or `isDateUnavailable` keeps its body: in a month or year picker it is still called with a date inside the month or year being tested. Matchers are called only for cells at the `granularity`, with that unit (`'day'`, `'month'` or `'year'`) as a second argument. The views coarser than the granularity never call them: those cells are disabled only by `minValue`, `maxValue` and `disabled`. Do not add unit checks to existing matchers.
- `maximumMonths` and `maximumYears` become `maximumLength`, counted in units of the `granularity`. `maximumDays` is removed from `RangeCalendarRoot`, `DateRangePickerRoot` and `useDateRangePicker()`: rename `maximumDays` / `:maximum-days` to `maximumLength` / `:maximum-length` with the same value (a day calendar counts days).
- `data-selected`, `data-selection-start`, `data-selection-end`, `data-highlighted-start` and `data-highlighted-end` are now present with an empty value instead of `"true"`. Presence selectors (`[data-selected]`, `data-[selected]:`) need no change. Rewrite value selectors and assertions: `[data-selected='true']` → `[data-selected]`, `toHaveAttribute('data-selected', 'true')` → `toHaveAttribute('data-selected')`.
- `update:modelValue`, `update:placeholder` and `update:view` on `CalendarRoot` and `RangeCalendarRoot`, and `update:view` on `DatePickerRoot` and `DateRangePickerRoot`, follow section 2.
- A `nextPage` / `prevPage` function on the root keeps working unchanged. It is used only in the `granularity` view, with that view as an extra second argument; the coarser views page by their default step.
- The new `view`, `defaultView` and `maxView` props and the `CalendarView` / `CalendarViewTrigger` parts are optional. Do not add them during the migration. If the project built its own month or year switching around a calendar (for example swapping a `MonthPicker` and a `Calendar` with `v-if`), keep that code working with the renames above, and *ask* before replacing it with views.
- A `granularity` prop on `DatePickerRoot` or `DateRangePickerRoot` is untouched: on those roots it is still the field's time granularity.

**Verify.** A search for `MonthPicker`, `MonthRangePicker`, `YearPicker` and `YearRangePicker` returns nothing in the project's own source. No `CalendarCell`, `RangeCalendarCell`, `DatePickerCell` or `DateRangePickerCell` has a `:date` prop, no cell trigger has `:day` or `:month`, and every grid part in a day view has `:value`. The type-check passes. Render one migrated calendar and check that the days of the neighbouring months carry `data-outside-view`.

### 7. `by` comparison functions receive strings

**What changed.** A function passed as `by` to `ListboxRoot`, `ComboboxRoot` or `SelectRoot` now runs for every value, strings included. In v2 string values were compared with `===` and the function was only called for objects. `by` is still read once at setup.

**How to find it.** Search for `:by="` and `by:` on those roots where the value is a function (not a string key).

**Rewrite rules.** If the list can contain string values and the function dereferences a property (`a.id === b.id`), add a string guard (`typeof a === 'string' ? a === b : a.id === b.id`). A function that already handles both, or a list of objects only, needs no change. A string key (`by="id"`) is unaffected.

**Verify.** Selection and highlighting of string options in those lists behave as before.

### 8. Listbox keyboard handling

**What changed.** `ListboxContent`, `ListboxFilter`, `ComboboxInput` and `AutocompleteInput` resolve every keydown through one navigation intent.
- PageUp and PageDown now move the highlight to the first or last item and prevent the default, both in the content and in the filter input. In v2 they scrolled the container natively.
- While a filter has focus, ArrowLeft and ArrowRight always stay with the text input, even in a `horizontal` listbox. ArrowUp, ArrowDown, Home and End still navigate from the filter. `ListboxContent` no longer prevents the default of arrow keys while a filter owns the keyboard.
- Typeahead no longer receives navigation keys.
- Typeahead finds accented text when the accents are not typed (`e` stops at `Égypte`), also in Select, Menu, Menubar, Tree and TagGroup. An accent that is typed still has to match.
- New and additive: `getNavigationIntent` on `ListboxRoot` returns `'first' | 'last' | 'prev' | 'next' | 'select'`, `null` (opt the key out, Enter's selection included) or `undefined` (default mapping). The filter never passes it unmodified printable keys, and a `'select'` intent for Space on a focused item does not select twice. `ComboboxRoot` and `AutocompleteRoot` accept it too; there a `'next'` / `'prev'` intent also opens a closed popup. `textValue` on `ListboxItem` sets the label-registry text and defaults to the text content.
- `ListboxRoot`'s `update:modelValue` and `beforeUpdate:modelValue` are typed `T | T[] | undefined` (type-only).

**How to find it.**
- Keydown listeners next to these parts that handle PageUp/PageDown themselves: search for `PageUp`, `PageDown`, `'Page` in components that render `ListboxContent`, `ListboxFilter`, `ComboboxInput` or `AutocompleteInput`.
- Code that re-implemented custom navigation keys: `@keydown` on `ListboxRoot`, `ListboxContent` or `ListboxFilter` that calls `highlightItem`, `highlightFirstItem` or moves focus between options, and `key === 'n'` / `key === 'p'` checks with `ctrlKey`.
- Tests that press arrow keys in a listbox filter and assert `defaultPrevented`, or that rely on PageUp/PageDown scrolling: search `*.test.*` and `*.spec.*` for `PageUp`, `PageDown` and `defaultPrevented` near `ListboxFilter` / `ComboboxInput`.
- Handlers typed for one value on `@update:model-value` of `ListboxRoot` (`(value: string) =>`).

**Rewrite rules.**
- A custom PageUp/PageDown handler on these parts that only jumped to the first/last item: remove it. If the app needs the native scroll, pass `:get-navigation-intent="e => (e.key === 'PageUp' || e.key === 'PageDown') ? null : undefined"` on `ListboxRoot`.
- A `@keydown` handler that maps extra keys to moves (Ctrl+N/P, vim keys): replace it with `getNavigationIntent` on `ListboxRoot`, `ComboboxRoot` or `AutocompleteRoot` returning the intent; return `undefined` for every other key.
- An item whose visible content is not plain text and that is shown elsewhere by label: add `text-value="…"`. Otherwise no change.
- A `ListboxRoot` model handler typed for a single value: widen it to `T | T[] | undefined`, or narrow inside (`Array.isArray(v)`). Do not change runtime logic.
- Tests: update an expectation that ArrowLeft/ArrowRight in a horizontal filter is prevented, or that PageUp/PageDown is not. Ask the developer before changing any other keyboard assertion.

**Verify.** In each affected listbox: PageUp/PageDown move to the first/last option; ArrowLeft/ArrowRight move the caret in a filter; typing letters in a filter still filters; Enter still selects unless `getNavigationIntent` returns `null` for it. Run the type-check for the handler retyping.

### 9. Listbox filtering

**What changed.** Nothing for existing code that does not pass `filter`. `ListboxRoot` gained an opt-in `filter` prop: with `:filter="contains"` (from `useFilter`), the items whose text does not match the `ListboxFilter` value are not rendered, and keyboard navigation, typeahead and select-all skip them. Without `filter` (or with `null`) the listbox filters nothing, exactly as in v2. `ComboboxRoot` and `AutocompleteRoot` now filter through the same mechanism by default (section 16).

**Rewrite rules.** Do not add `filter` to an existing listbox: one whose items are already filtered by hand keeps working unchanged. Mention listboxes that compute a filtered item list from the `ListboxFilter` value in the report as optional candidates; switching one over means passing `filter` and rendering the full list.

One case breaks: a wrapper that already passed its own `filter` prop down to `ListboxRoot` (typically a `Command` / cmdk-style wrapper typed with `ListboxRootProps` and its own `filter(value, search, keywords)`). In v2 the root ignored it; in v3 it is called as `(text, search, value) => boolean` for every item, so a function with the cmdk signature or a different return type filters wrongly or throws. Search for `:filter=` and `filter:` on `ListboxRoot`, on components that wrap it, and in objects spread into it. If the wrapper does its own filtering, stop forwarding `filter` to the root (omit it from the forwarded props). If the developer wants the root to filter, *ask* before rewriting the function to the v3 signature. The type-check flags a mismatched signature on a typed wrapper.

### 10. Color values are `Color` objects

**What changed.** `ColorAreaRoot`, `ColorFieldRoot` and `ColorSliderRoot` emit a `Color` object (`{ space: 'hsl', h, s, l, alpha }`, `{ space: 'hsb', h, s, b, alpha }` or `{ space: 'rgb', r, g, b, alpha }`) instead of a hex string.
- `update:modelValue`, `beforeUpdate:modelValue`, `change` and `changeEnd` carry a `Color`; `update:color` carries the same `Color`. `modelValue` and `defaultValue` still accept strings, so a `v-model` ref that starts as a hex string holds a `Color` after the first change.
- New `update:hex` event (`onHexUpdate` on `useColorArea`, `useColorField`, `useColorSlider`): the lossy hex string after each change. The hidden form input still submits hex.
- Updates fire only for a structurally different color (`isEqualColor`, now exported). The v2 repeat of an unchanged hex string on `ColorAreaRoot` and `ColorSliderRoot` is gone.
- `ColorFieldRoot` now emits `change` and `changeEnd` after each committed change. On every component `changeEnd` fires only when the interaction changed the color and the model holds it: a drag back to its start or an update a controlled parent rejects reports nothing, and with a controlled `modelValue` it fires after the parent re-renders.
- `ColorAreaRoot` has a `dir` prop and inherits the `ConfigProvider` direction (mirrored x axis, arrow keys, thumb and gradient under `rtl`).
- `ColorSwatchPickerRoot` / `ColorSwatchPickerItem` accept `string | Color` and compare values structurally; they still emit the item value as declared.
- `injectColorAreaRootContext()` / `injectColorSliderRootContext()` / `injectColorFieldRootContext()`: `color`, `xValue` and `yValue` are read-only computeds.
- Utilities: `convertToHsl` / `convertToHsb` keep the hue between HSL and HSB. The channel and gradient helpers are no longer exported (section 12).
- `ColorSliderTrack`'s gradient follows the slider: bottom to top when `orientation="vertical"` (top to bottom when also `inverted`); on a horizontal slider, right to left when exactly one of `inverted` and right-to-left (also inherited from `ConfigProvider`) is set. In v2 it always ran left to right.
- `ColorFieldInput` validates on commit: when Enter or blur rejects text that does not parse, the text reverts to the current color as before, and the input gets `aria-invalid="true"` and the input and `ColorFieldRoot` get `data-invalid`. They stay until an edit parses or a later change commits. Typing alone never sets them.

**How to find it.**
- Every `ColorAreaRoot`, `ColorFieldRoot` and `ColorSliderRoot` usage: search for `ColorAreaRoot`, `ColorFieldRoot`, `ColorSliderRoot`, `useColorArea`, `useColorField` and `useColorSlider`. For each, find the variable bound with `v-model` / `:model-value` and every listener on `@update:model-value`, `@before-update:model-value`, `@change`, `@change-end`, `onChange`, `onChangeEnd`, `onUpdate` and `onBeforeUpdate`.
- Uses of those variables as strings: template interpolation (`{{ color }}`), style bindings (`background: color`), string methods (`.startsWith`, `.toUpperCase`, `.slice`), comparisons with string literals, `JSON`/API payloads, and TypeScript types (`ref<string>`, `(value: string) =>`).
- Workarounds for the v2 repeat: listeners that compared the new hex with the previous one before acting.
- `ColorSwatchPickerRoot` models that are compared with `===` against a color from another color component.
- `injectColorAreaRootContext` / `injectColorSliderRootContext` / `injectColorFieldRootContext` in custom parts that assign `xValue.value`, `yValue.value` or `color.value`.

**Rewrite rules.**
- A `v-model` variable that is only passed between color components (or into `ColorSwatch`, which accepts `Color`): widen its type to `string | Color` (import `type Color` from `reka-ui`) and change nothing else.
- A variable also used as a string: keep the `v-model` and add `const hex = computed(() => colorToHex(normalizeColor(color.value)))` (import `colorToHex`, `normalizeColor` from `reka-ui`); replace the string uses with `hex`.
- A variable that must stay a hex string (persisted, sent to an API, typed `string` across module boundaries): replace `v-model="x"` with `:model-value="x" @update:hex="x = $event"`. *Ask* the developer first if the component edits hue or saturation, because a hex round trip loses the hue of greys. `update:hex` can repeat the same string (moves finer than one 8-bit step still emit), so a handler with side effects must compare against the previous string.
- Listeners typed `(value: string)` on `update:model-value`, `before-update:model-value`, `change` or `change-end`: retype to `(value: Color)` and format with `colorToHex(value)` where a string was used.
- Remove hex-equality guards that only existed to skip the v2 repeated emit; use `isEqualColor(a, b)` where a guard is still needed.
- `ColorSwatchPickerRoot` comparisons with `===`: use `isEqualColor`.
- A custom part that wrote `xValue`/`yValue`/`color` on a color context: call `updateValues(x, y)` on the ColorArea context instead; *ask* for the other contexts.
- An app wrapped in `ConfigProvider` with `dir="rtl"` that wants a left-to-right color area: add `dir="ltr"` to `ColorAreaRoot`. Otherwise no change.
- Tests that assert a hex string from these events: assert `colorToHex(payload)` or the `Color` object instead.


**Verify.** The type-check passes. In each migrated picker, drag the area and the sliders and type into the fields: the shared color stays in sync, any hex label updates, and a grey keeps its hue when the hue slider moves. A form containing a color component still submits a hex string.

### 11. ColorArea renders one range input per channel

**What changed.** `ColorAreaThumb` renders two visually hidden `<input type="range">` elements after its slot content, one per channel. Each is named after its channel (`aria-label="Saturation"`), has its own value, `min`, `max` and `aria-orientation` (`horizontal` for x, `vertical` for y), and `aria-valuetext` like `"50, Lightness 40"`. Focus goes to these inputs, not the thumb; one is in the tab order, and an arrow key moves focus to the input of the axis it changes. The thumb lost `role="slider"`, `tabindex` and every `aria-*` attribute; `ColorAreaArea` lost `role="application"`, `aria-roledescription` and `aria-disabled` (`ColorAreaRoot` keeps `aria-disabled`; `data-disabled` is unchanged). `useColorArea()` returns new `xInput` / `yInput` surfaces and `setInputElement(axis, el)`. With `<ColorAreaThumb as-child>` the inputs render next to the child element, placed at the thumb's position. Enter on an input does not submit an enclosing form. Pointer, keyboard and RTL behaviour are unchanged.

**How to find it.**
- Styles on `ColorAreaThumb` or `ColorAreaArea` that use `:focus`, `:focus-visible`, `focus:` or `focus-visible:`.
- Tests and selectors that use `role="slider"` / `getByRole('slider')` / `[role=slider]` or `role="application"` / `[role=application]` near `ColorArea`, or that read `aria-valuenow` / `aria-valuetext` from the thumb.
- Direct `useColorArea()` usage that renders `thumb.attrs` (search for `useColorArea`).

**Rewrite rules.**
- Focus styles on the thumb or the area: `:focus` → `:focus-within`, `focus:` → `focus-within:`. Use `:has(:focus-visible)` (Tailwind `has-[:focus-visible]:`) for keyboard-only rings. With `<ColorAreaThumb as-child>` the inputs render next to the child element, not inside it, so put the focus style on `ColorAreaArea` instead.
- Test selectors: `getByRole('slider')` → `getByRole('slider', { name: '<x channel name>' })` (or the y channel name); `[role=slider]` → `input[type=range][aria-orientation=horizontal]` (x) or `[aria-orientation=vertical]` (y). Read values from the input's `value` instead of `aria-valuenow`, and the y value from the y input instead of parsing the thumb's `aria-valuetext`. Keydown and focus assertions target the input.
- `[role=application]` used to reach the area: select the `ColorAreaArea` element by class or test id.
- Direct `useColorArea()`: inside the thumb element, render `<input :ref="el => setInputElement('x', el)" v-bind="xInput.attrs.value">` and the same for `'y'` with `yInput`. Keep `setThumbElement` only if the thumb must still receive focus when no input is rendered.

**Verify.** Tab reaches the area once and arrow keys still move the thumb; a screen reader announces the channel name and value. Tests that select the thumb by role pass with the rewritten selectors.

### 12. Color utilities removed from the package root

**What changed.** The package root keeps `parseColor`, `normalizeColor`, `isValidColor`, `isEqualColor`, `colorToHex`, `colorToString`, `convertToRgb`, `convertToHsl`, `convertToHsb`, `convertToOklch` and the types `Color`, `RGBColor`, `HSLColor`, `HSBColor`, `OKLCHColor`, `ColorSpace`, `ColorChannel`, `ColorFormat`. These exports are removed:

| Removed | Replacement |
| --- | --- |
| `colorToRgb(c)`, `colorToHsl(c)`, `colorToHsb(c)` | `colorToString(c, 'rgb')`, `colorToString(c, 'hsl')`, `colorToString(c, 'hsb')` |
| `getChannelValue(c, ch)` | the property of the converted color: `hue` → `convertToHsl(c).h`, `saturation` → `convertToHsl(c).s` (or `convertToHsb(c).s` in HSB), `lightness` → `convertToHsl(c).l`, `brightness` → `convertToHsb(c).b`, `red`/`green`/`blue` → `convertToRgb(c).r`/`.g`/`.b`, `alpha` → `c.alpha * 100` |
| `setChannelValue(c, ch, v)`, `setChannelValues(c, list)` | a spread of the converted color, e.g. `{ ...convertToHsl(c), h: v }`; alpha is `{ ...c, alpha: v / 100 }` |
| `getChannelRange(ch)` | constants: hue `{ min: 0, max: 360, step: 1 }`; saturation, lightness, brightness, alpha `{ min: 0, max: 100, step: 1 }`; red, green, blue `{ min: 0, max: 255, step: 1 }` |
| `getChannelName(ch)` | the project's own label (capitalized English names: `'Hue'`, `'Saturation'`, …) |
| `getAreaBackgroundStyle`, `getAreaGradient` | the `style` slot prop of `ColorAreaRoot` bound to `ColorAreaArea` |
| `getSliderBackgroundStyle`, `getSliderGradient` | `ColorSliderTrack` (it sets the gradient itself) |

**How to find it.** Search imports from `reka-ui` for `colorToRgb`, `colorToHsl`, `colorToHsb`, `getChannelValue`, `setChannelValue`, `setChannelValues`, `getChannelRange`, `getChannelName`, `getAreaBackgroundStyle`, `getAreaGradient`, `getSliderBackgroundStyle` and `getSliderGradient`.

**Rewrite rules.** Apply the table. For a gradient helper used outside a Color component (a custom track or preview), *ask* before replacing it with hand-written CSS. Do not import from `reka-ui/internal` or deep paths to get the removed helpers back.

**Verify.** The search above returns nothing, and the type-check passes.

### 13. Template refs on parts

**What changed.** A template ref on a part exposes `element` and `$el` (both read one reactive ref to the part's DOM element) plus the methods in that part's API reference, and nothing else.
- `partRef.value.$el` and `partRef.value.element` return the element. `$el` is now reactive. No rewrite.
- When the part renders no element (for example a closed `DialogContent`), `element` is `null` and `$el` falls back to Vue's placeholder comment node, as in v2. No rewrite.
- Prop values are no longer readable from a part ref: `partRef.value.<prop>` is `undefined`. Development builds warn once per part and prop, with a message that starts with `[reka-ui] <PartName>: reading the prop`.
- Methods of a component rendered through a part's `as` / `asChild` are no longer reachable on the part's ref.
- `useForwardExpose` is deprecated and logs a one-time warning in development; `useForwardElement` replaces it.
- The Carousel parts (added in v2.12, not in `3.0.0-alpha.0`) follow this contract too: their refs expose only `element` and `$el`, with no methods. The same prop-read and `as` / `asChild` rules below apply.
- `SliderAreaArea`, `SliderAreaRegion`, `SliderAreaThumb` and `ScrollAreaVirtualizer` (added in v2.12, not in `3.0.0-alpha.0`) follow this contract too. The `SliderArea` part refs expose only `element` and `$el`. The `ScrollAreaVirtualizer` ref exposes `element`, `$el` and its documented `virtualizer` (TanStack Virtual instance), unchanged; only its prop reads (`options`, `overscan`, `estimateSize`, `horizontal`) are gone. The same prop-read and `as` / `asChild` rules below apply.

**How to find it.**
- Template refs on Reka UI parts: `ref="x"` / `:ref` / `useTemplateRef('x')` / `ref<InstanceType<typeof SomePart>>()` on any component imported from `reka-ui`. For each ref variable, list every property read off `x.value`.
- Run the app or the tests in development and collect the `reading the prop` warnings.
- `useForwardExpose` imports.
- Components passed as the child of an `as-child` part (or as the `as` value) that have more than one root node, a `v-if` on the root, or that render a fragment.

**Rewrite rules.**
- Reads of `$el`, `element` or a method documented in the part's API reference: leave unchanged.
- A read of a prop (`x.value.disabled`, `x.value.modelValue`, `x.value.open`, …): replace it with the value the component passes to that prop (the bound variable or literal). If the prop is not bound by the component, use the prop's documented default. *Ask* if the value comes from somewhere you cannot trace.
- A call to a method that the part does not document, where the method belongs to a component rendered through the part's `as` / `asChild`: add a template ref to that inner component and call the method on it.
- `const { forwardRef, ... } = useForwardExpose()`: replace with `const { forwardRef, ..., expose } = useForwardElement()` followed by `defineExpose(expose)`. If the component already calls `defineExpose({ ... })`, change it to `defineExpose(mergeExpose(expose, { ... }))`, with the `useForwardElement()` call placed above it. A bare `useForwardExpose()` call without `forwardRef`: replace it the same way and add `:ref="forwardRef"` to the template's root element. Import `useForwardElement` / `mergeExpose` from `reka-ui`.
- A component used as an `as-child` child with several root nodes, a root `v-if`, or a fragment root: add `const { forwardRef, expose } = useForwardElement()` and `defineExpose(expose)`, bind `:ref="forwardRef"` on the element the part should target, and if it has several root nodes add `defineOptions({ inheritAttrs: false })` with `v-bind="$attrs"` on that element. Leave single-root children unchanged.
- A wrapper whose callers use methods of the part it renders (for example a `ResizablePanel` wrapper whose callers call `collapse()`, `expand()`, `resize()` or `getSize()` of the `SplitterPanel` inside it): `useForwardExpose` forwarded those methods through the wrapper, `useForwardElement` exposes only the element. Keep a template ref to the inner part and re-expose each method that callers use: `defineExpose(mergeExpose(expose, { collapse: () => panel.value?.collapse(), expand: () => panel.value?.expand() }))`. When the inner part is the wrapper's root, it needs both refs on one element, and Vue keeps only one `ref` binding per element: bind a single function ref that does both, `:ref="(instance) => { forwardRef(instance); panel = instance }"` (with `panel` a `shallowRef` set through `.value` in a script function). Find the methods by searching the wrapper's callers for template refs on it.

**Verify.** The type-check passes. No `reading the prop` warnings remain in development. Every `$el` / `element` read from a part ref still returns the expected element.

### 14. Modal layers no longer touch `<body>`

**What changed.**
- Modal layers (modal `Dialog`, `AlertDialog`, `Drawer`, `Popover`, `DropdownMenu`, `ContextMenu`, an open `Select`, any content with `disableOutsidePointerEvents`) no longer set `pointer-events: none` on `<body>`. Each renders a transparent `position: fixed` `<div data-reka-internal-backdrop role="presentation">` right below itself instead, with the `z-index` of the layer (or of its positioning wrapper / fixed container). A press on it closes the layer. Page content with a lower `z-index` (a sticky header) is covered; only elements in the root stacking context with a higher `z-index` than the layer stay clickable. A non-portaled layer inside a `transform` / `filter` / `contain: paint` / `will-change: transform` / `backdrop-filter` ancestor gets its backdrop in `<body>`, with a hole over the layer.
- A modal `Dialog` / `Drawer` closes only on a press on its internal backdrop, its `DialogOverlay` / `DrawerBackdrop`, or a container around its content, not on a press on an element stacked above the backdrop.
- A modal `Popover` / `DropdownMenu` trigger and the `Combobox` input are cut out of the backdrop and stay interactive.
- A modal `ContextMenu` trigger area is NOT cut out. A left click on it while the menu is open only closes the menu; it no longer reaches the trigger or its children (v2 kept `pointer-events: auto` on the trigger). A right click there closes the menu and re-opens it at the new point (`update:open` emits `false`, then `true`). `modal: false` keeps the trigger area interactive.
- The scroll lock hides the overflow of the page's scroll container and keeps the gutter with `scrollbar-gutter: stable` (or pins `<body>`'s size and sets `data-reka-scroll-locked` on `<html>` where that is unsupported). It no longer sets `padding-right` / `margin-right` on `<body>` or `--scrollbar-width` on `<html>`, no longer intercepts `touchmove` on iOS, and applies a macrotask after the overlay opens.
- A modal `Dialog` / `AlertDialog` / `Drawer` locks scroll whenever it is open, with or without its overlay part. In v2 only the overlay part locked it. A `Drawer` with `modal="trap-focus"` no longer locks scroll.
- `modal` defaults are unchanged.

**How to find it.**
- `pointerEvents` / `pointer-events` together with `document.body` or `body.style` in tests, styles and scripts.
- `--scrollbar-width` in CSS, SCSS, Tailwind arbitrary values (`[--scrollbar-width]`, `var(--scrollbar-width)`) and inline styles.
- `body.style.overflow`, `body.style.paddingRight`, `body.style.marginRight` in tests.
- `scrollBody` on `ConfigProvider`.
- Modal `DialogRoot` / `AlertDialogRoot` / `DrawerRoot` usages that render no `DialogOverlay` / `AlertDialogOverlay` / `DrawerBackdrop` (v2 `DrawerOverlay`).
- Tests that dismiss a modal dialog by firing `pointerdown` / clicking on an element other than the overlay or `document.body`.
- `ContextMenuRoot` usages (without `:modal="false"`) whose `ContextMenuTrigger` wraps an element with its own left-click action (a link, a card), and code or tests that rely on a left click on that trigger area reaching it while the menu is open, or on `update:open` not emitting for a right click there.

**Rewrite rules.**
- An assertion that `document.body.style.pointerEvents` is `'none'` while a layer is open: assert `document.querySelector('[data-reka-internal-backdrop]')` is not `null`. An assertion that it is restored after close: assert the backdrop is `null`. Remove code that resets `document.body.style.pointerEvents` between tests.
- Code that sets `pointer-events: auto` on `<body>` or on a third-party element to keep it clickable next to a reka overlay: remove it.
- `var(--scrollbar-width)` used to offset fixed elements while an overlay is open: remove the declaration. *Ask* if the variable is used for anything else.
- Test assertions on `document.body.style.overflow === 'hidden'`: replace with `getComputedStyle(document.body).overflowY === 'hidden'`, waited for with `vi.waitFor` (or the test framework's equivalent). Assertions on `paddingRight` / `marginRight` of `<body>`: remove, unless `ConfigProvider` sets `scrollBody` to an object.
- A test that dismisses a modal `Dialog` / `Drawer` by pressing an arbitrary outside element: press the overlay, `[data-reka-internal-backdrop]` or `document.body` instead. Playwright / Vitest browser clicks on an element under a modal layer need `force: true`.
- A modal `Dialog` / `AlertDialog` / `Drawer` with no overlay part: leave it unchanged, and *ask* whether the page should stay scrollable while it is open. If yes, set `:modal="false"` (or `modal="trap-focus"` on a `Drawer`).
- `scrollBody` on `ConfigProvider`: leave unchanged.
- A test that left-clicks a modal `ContextMenuTrigger` (or its child) while the menu is open and expects the child's action: expect only the menu to close; click again to trigger the action. A test that right-clicks the open trigger and expects no `update:open`: expect `false` then `true`, with the menu open at the new point. Keep a left click reaching the trigger while open only if the user confirms: *ask*, then set `:modal="false"`.
- Page chrome (a sticky header, a sidebar) whose `z-index` is higher than the overlay content's and that should be blocked by modal layers: add `isolation: isolate` to the app root element when the overlays are portaled to `<body>`. *Ask* before lowering any `z-index`.

**Verify.** Open each modal layer: the page does not scroll, does not shift horizontally, and `<body>` has no `pointer-events` inline style. Close it: `<html>` and `<body>` inline styles are back to what they were. The search for `--scrollbar-width` returns nothing.

### 15. Menu wrapper contexts

**What changed.** These changes affect only custom parts and tests built on the menu wrappers' injected contexts. Code that uses the components and `v-model` is not affected.
- The `MenubarRoot` context (`injectMenubarRootContext()`) exposes `modelValue` as a readonly ref, so assigning `modelValue.value` no longer opens or closes a menu. `onMenuOpen(value, reason?, event?)`, `onMenuClose(reason?, event?)` and `onMenuToggle(value, reason?, event?)` accept an optional reason and native event, and return a boolean (`false` when the change was cancelled or did not change the value).
- `MenubarRoot`'s `update:modelValue` is typed `[value: string, details]`. v2 declared it as `[value: boolean]`, although the payload was always the open menu's string value (`''` when every menu is closed).
- `DropdownMenuRoot`, `ContextMenuRoot` and `MenubarMenu` no longer render an inner `MenuRoot` component. They provide the Menu contexts themselves, so a component lookup for `MenuRoot` under them finds nothing.
- The `DropdownMenuRoot` context sets `triggerId` and `contentId` up front. A custom trigger or content that filled them in (`rootContext.triggerId ||= …`) now keeps the root's ids.

**How to find it.**
- `injectMenubarRootContext`, and assignments to `.modelValue.value` on its result.
- `'update:modelValue'` in emit types of components that wrap `MenubarRoot`.
- `findComponent(MenuRoot)` / `findAllComponents(MenuRoot)` in tests.
- `injectDropdownMenuRootContext` followed by an assignment to `triggerId` or `contentId`.

**Rewrite rules.**
- `ctx.modelValue.value = value`: replace with `ctx.onMenuOpen(value)`. `ctx.modelValue.value = ''`: replace with `ctx.onMenuClose()`.
- A wrapper emit type `'update:modelValue': [value: boolean]` for a menubar: change it to `[value: string, details: ChangeEventDetails<MenubarChangeReason>]`, importing both types from `reka-ui`.
- A test that finds `MenuRoot`: find the wrapper root (`DropdownMenuRoot`, `ContextMenuRoot`, `MenubarMenu`) instead and assert on its emits. For a `MenubarMenu`, assert on the `MenubarRoot` `update:modelValue`.
- An assignment to `triggerId` / `contentId` on the dropdown context: remove it. If the custom part needs a specific id, pass `id` to the part instead, and *ask* if other code reads the old id.

**Verify.** The type-check passes, and the menubar and dropdown tests pass.

### 16. Combobox and Autocomplete

**What changed.**
- Filtering moved onto the shared Listbox filter. `filter` on `ComboboxRoot` / `AutocompleteRoot` takes `(text, search, value) => boolean` or `null`; omitted, items match with `useFilter`'s `contains` (v2 behavior). `ignoreFilter` is removed (the prop on both roots and the `useComboboxRoot()` option): `:filter="null"` replaces it.
- A `ComboboxVirtualizer` / `AutocompleteVirtualizer` now filters its `options` with the root's filter, matching `textContent(option)` or the option's string form. In v2 filtering was off in a virtualized combobox.
- A filtered-out item stays mounted and renders nothing (v2 unmounted it).
- The root ref's `filtered` is `{ search, active, count }` (v2: `{ count, items, groups }`).
- No nested `ListboxRoot` component and no `ListboxFilter` inside the input. One object is provided as both the Combobox and the Listbox root context. Removed from the Combobox root context: `allItems`, `allGroups`, `ignoreFilter`. Changed: `filterState` shape, `onOpenChange(value, reason?, event?)` returns a boolean, `highlightedElement` is `null` when empty. New: `setModelValue`, `selectItem`, `pressItem`, `clearModelValue`, `filter`, `baseId`. The Autocomplete root context's `modelValue` is read-only; `onModelValueChange(value, reason?, event?)` writes it.
- Content ids are `<root id>-content` (`reka-combobox-v-0-content`, `reka-autocomplete-v-0-content`; v2 `reka-combobox-content-v-1`), and `aria-controls` is set from the first render.
- `update:modelValue` is typed `T[]` when `multiple` is set and `T | null` otherwise (type-only; a clear emits `null`). `beforeUpdate:modelValue` and `beforeUpdate:open` are new (section 2).
- `modelValue` and `defaultValue` on `ComboboxRoot` are typed `T | T[] | null` (v2 `T | T[]`), so the emitted `null` binds back through `v-model`. Type-only and widening: no rewrite needed.
- New and additive: `displayValue` on both roots, `getNavigationIntent` on both roots (section 8), `useComboboxRoot()`, `items` on `ComboboxRoot` with `createComboboxItems()`, and the `ComboboxValue` part.
- An object value with a `label` key shows that label in a `ComboboxInput` when neither the input nor the root has a `displayValue`. v2 showed an empty input. `displayValue` still wins.
- Focus on open and close depends on where the input is (#2034). v2 focused `ComboboxInput` on every open request. Input outside `ComboboxContent`: a mouse or pen press on `ComboboxTrigger` focuses the input (the trigger never takes focus); a touch press, a keyboard press on the trigger and a custom part's `onOpenChange(true)` leave focus where it is; closing no longer moves focus to the trigger when it was inside the content. Input inside the content: opening focuses the input (the content itself when opened by touch), closing returns focus to the trigger (unchanged). New props on `ComboboxContent`: `initialFocus` and `finalFocus` (`false`, `true`, an element, or a function of the interaction type, exported type `ComboboxFocusTarget`; `ComboboxInteractionType` is exported too). `autoFocus` on `ComboboxInput` still only focuses on mount. New on the Combobox root context: `interactionType`.
- `ComboboxRoot` warns in development when `search-term` / `update:search-term` (`v-model:search-term`) is passed. It has not been a prop since v2 (the typed text is `v-model` on `ComboboxInput`); the binding falls through as attributes and never updates.
- `null` is the empty value, and `''` items are allowed. v2 threw for `<ComboboxItem value="">` (also `AutocompleteItem`) because `''` was the clearing sentinel. Unlike Select (section 19), a selected `''` is an ordinary value: its item is marked selected, the input shows its text through `displayValue`, and it is `filled` in a `Field`; it still submits `''`, so `required` reports it missing. A `ComboboxItem` with a `null` value is allowed and sets the model to `null` when pressed; `value` is optional and defaults to `null`. In a `Field`, `null` → `''` is `dirty` (v2 compared them as equal; unset counts as `null`). Keyboard clears (new): emptying the input of a single combobox emits `null` with reason `'input-clear'` (`multiple` is kept, and so is the value when the `ComboboxInput` is inside `ComboboxContent`), and Escape on a closed combobox emits `null` (`[]` with `multiple`) and clears the input text with reason `'escape-key'`, stopping the event when it cleared something; an open popup's Escape only closes it. Both are cancellable via `beforeUpdate:modelValue`; `ComboboxChangeReason` gains `'input-clear'` and `'escape-key'`. With `multiple`, `''` and `null` are ordinary array entries (a `null` entry no longer throws in the hidden inputs), `[]` is empty, and any selection satisfies `required` (v2 marked every hidden input `required`, so `['']` blocked submission). A single `0` or `false` now shows its string form in the input without a `displayValue` (v2: empty). `AutocompleteRoot` is unchanged: its value is the input text and `''` is empty.

**How to find it.**
- `v-model:search-term`, `v-model:searchTerm`, `:search-term`, `@update:search-term` / `@update:searchTerm` on `ComboboxRoot`.
- `ignore-filter`, `:ignore-filter`, `ignoreFilter` on `ComboboxRoot` / `AutocompleteRoot`.
- `ComboboxVirtualizer` / `AutocompleteVirtualizer` usages. For each, note whether its `options` are computed from the input text (a `computed` that filters on the `ComboboxInput` `v-model`) and whether it passes `text-content`.
- `.filtered` read off a `ComboboxRoot` / `AutocompleteRoot` template ref.
- `injectComboboxRootContext(` / `injectAutocompleteRootContext(` in custom parts; within them, `allItems`, `allGroups`, `ignoreFilter`, `filterState`, `await` on `onOpenChange`, writes to `modelValue.value`.
- `reka-combobox-content` in selectors, snapshots and tests; `findComponent(ListboxRoot)` / `findComponent(ListboxFilter)` in combobox tests.
- Handlers on `@update:model-value` of a `multiple` combobox typed for a single value.
- `switch` statements or exhaustive checks over `ComboboxChangeReason`, and `update:model-value` handlers on a `ComboboxRoot` that assume a single value only changes through an item press. Tests that press Escape on a closed combobox input or empty the input and expect the value to stay.
- `auto-focus` / `:auto-focus` / `autoFocus` on a `ComboboxInput` placed inside `ComboboxContent`, especially `:auto-focus="false"`, and code that blurs the input or refocuses the trigger right after the content opens (an `@update:open` handler, a `watch` on `open`, a `nextTick` / `setTimeout` calling `.blur()` or `.focus()`).
- Custom parts that call `onOpenChange(true` from `injectComboboxRootContext()`.
- Tests that open a combobox (programmatically, or with a touch or keyboard press on the trigger) and expect the input to be focused, or that close a combobox whose input is outside the content and expect focus on the trigger.
- Empty-string checks and initial values on a `ComboboxRoot` model: `grep -rnE "ref(<[^>]*>)?\\(''\\)|= ''|=== ''|!== ''|default-value=\"\"" --include='*.vue' --include='*.ts' src`. Skip `ComboboxInput` / `AutocompleteRoot` text models. Also sentinel values used as a "none" item to work around the v2 throw (`'__none__'`, `'none'`, `'all'`).
- A `ComboboxRoot` bound to objects that have a `label` key, with no `displayValue` / `display-value` on the root or on its `ComboboxInput`.

**Rewrite rules.**
- `v-model:search-term="x"` on `ComboboxRoot`: remove it and add `v-model="x"` to that root's `ComboboxInput`. A separate `:search-term` / `@update:search-term` pair becomes `:model-value` / `@update:model-value` on the input. If the root has no `ComboboxInput`, *ask*.
- `ignore-filter` / `:ignore-filter="true"`: replace with `:filter="null"`. `:ignore-filter="flag"`: replace with `:filter="flag ? null : undefined"`, or `:filter="flag ? null : myFilter"` if the root also had `:filter="myFilter"`. `:ignore-filter="false"`: delete it. Required: the prop no longer exists and would fall through as an attribute.
- A virtualized combobox whose `options` are filtered by hand from the input text: add `:filter="null"` to its root (keeps the v2 behavior exactly). Do not remove the hand-written filtering unless the developer asks.
- A virtualized combobox whose `options` are NOT filtered by hand: it now filters. If the options are objects and there is no `text-content`, add `:text-content` returning the option's label. *Ask* if no label property is obvious.
- `rootRef.value.filtered.count`: leave unchanged. Reads of `filtered.items` or `filtered.groups`: *ask*; there is no per-item equivalent.
- Custom parts: replace `allItems.value.size` with `filterState.value.count`, `ignoreFilter.value` with `filter.value === null`, and drop `await` before `onOpenChange(...)`. Writes to `modelValue.value` keep working; leave them unless a reason is wanted.
- Old content ids in selectors or snapshots: select by `role="listbox"` or the input's `aria-controls` instead of the literal id; update snapshots.
- `findComponent(ListboxRoot)` / `findComponent(ListboxFilter)` in combobox tests: query the rendered element instead (`[role=listbox]`'s parent for the root, `input[role=combobox]` for the input).
- A single-value handler on a `multiple` combobox: type it as an array. Do not change runtime logic.
- Exhaustive handling of `ComboboxChangeReason`: add `'input-clear'` and `'escape-key'`. A test that expects Escape on a closed combobox to keep the value: update it to expect `null` (`[]` with `multiple`). A test that expects an emptied input to keep the value: update it to expect `null` only for a single combobox whose `ComboboxInput` is outside `ComboboxContent`; leave it unchanged with `multiple` or an input inside the content, which keep the value. *Ask* before cancelling these reasons in `beforeUpdate:modelValue` to keep the v2 behaviour.
- A check that means "nothing selected" on a single combobox's model (`value === ''`): make it accept `null` too (`value == null || value === ''`), since a clear emits `null`. A check that means "something selected" (`value !== ''`): make it exclude `null` too (`value != null && value !== ''`). Leave initial or cleared `''` values (`ref('')`, `model.value = ''`) as they are when no `ComboboxRoot` `displayValue` returns text for `''`; otherwise the input shows that text, so *ask* before replacing them with `null`. A `displayValue` on `ComboboxInput` is now called with `null`: make it return `''` for `null` if it reads a property of the value. Only touch empty strings that belong to a `ComboboxRoot`. A sentinel "none" item (`value="__none__"`): *ask* before replacing it with `:value="null"`, since the submitted form value changes from the sentinel to `''`.

- A `ComboboxInput` inside `ComboboxContent` whose `autoFocus` was set to `false`, or code that blurs it right after open, to keep focus off the input: add `:initial-focus="false"` to that `ComboboxContent` and remove the workaround. Leave `autoFocus` itself unchanged. If that input also has `autoFocus` set to `true`, keep the blur workaround: `initialFocus` does not undo a mount `autoFocus`.
- A custom part that calls `onOpenChange(true, …)` and needs the input focused: focus it only when the call returns `true`, after a `nextTick`: `if (rootContext.onOpenChange(true, …)) nextTick(() => rootContext.inputElement.value?.focus())`.
- Tests that expect the input focused after a programmatic, touch or keyboard open with the input outside the content: expect the input not to be focused, unless the test focused it before opening (it keeps focus) or sets `initialFocus` on the content (after a touch press the browser may focus the trigger). Tests that expect focus on the trigger after closing a combobox whose input is outside the content: expect the combobox not to restore focus (focus inside content that unmounts goes to `<body>`). With the input inside the content, focus returns to the trigger only when it was inside the content or on `<body>`. Do not add `:final-focus` to restore the v2 focus return unless the developer asks; *ask* when app code (not a test) depends on it.
- A `ComboboxRoot` bound to objects with a `label` key and no `displayValue`: its input now shows the label instead of staying empty. Leave it unchanged, and report it. If the developer wants the empty input back, add `:display-value="() => ''"` to the root.

**Verify.** Typing in each combobox still narrows the options as before, a cleared combobox (model `null`) shows an empty input, a virtualized combobox shows its options with an empty input and narrows them when typing, the type-check passes, and tests that assert on content ids or inner components pass after the updates above.

### 17. Form input contexts

**What changed.** These changes affect only custom parts built on the form-input root contexts. Code that uses the components and `v-model` is not affected.
- The `PinInputRoot`, `RatingRoot`, `TagsInputRoot`, `TagGroupRoot` and `EditableRoot` contexts expose `modelValue` as a readonly ref, so assigning `modelValue.value` no longer changes the value.
- New context methods: `setModelValue(value, reason?, event?)` and `updateModelValueAt(index, value, reason?, event?)` on PinInput, `onAddValues(texts, reason?, event?)` and `onClear(reason?, event?)` on TagsInput.
- Existing methods take an optional trailing reason and native event: Rating `changeModelValue`, TagsInput `onAddValue` / `onRemoveValue`, TagGroup `toggleSelection` / `removeTags` (and the item context's `remove(event?)`), Editable `submit`, and NumberField `handleIncrease` / `handleDecrease` / `handleMinMaxValue` / `applyInputValue`. Rating `changeModelValue`, TagsInput `onAddValue` / `onRemoveValue`, TagGroup `toggleSelection`, Editable `submit` and NumberField `applyInputValue` return `false` when the change was cancelled or did not change the value. TagGroup `removeTags` / `remove` and NumberField `handleIncrease` / `handleDecrease` / `handleMinMaxValue` return nothing; do not test their result.
- The NumberField context's `modelValue` stays writable; an assignment now emits `beforeUpdate:modelValue` / `update:modelValue` with reason `'imperative-action'`.

**How to find it.**
- `injectPinInputRootContext(`, `injectRatingRootContext(`, `injectTagsInputRootContext(`, `injectTagGroupRootContext(` and `injectEditableRootContext(` in custom parts, and assignments to `.modelValue.value` on their results.

**Rewrite rules.**
- PinInput: `ctx.modelValue.value = v` → `ctx.setModelValue(v)`.
- Rating: `ctx.modelValue.value = v` → `ctx.changeModelValue(v)`.
- TagsInput: `ctx.modelValue.value = []` → `ctx.onClear()`. Any other assignment: *ask*.
- TagGroup: an assignment that selects or deselects one value → `ctx.toggleSelection(value)`. Any other assignment: *ask*.
- Editable: `ctx.modelValue.value = x` → `ctx.inputValue.value = x` followed by `ctx.submit()`. *Ask* if the code meant to change the value without leaving edit mode.
- Leave NumberField context code unchanged.

**Verify.** The type-check passes, and the custom parts still change the value.

### 18. TagsInput, PinInput and Editable events

**What changed.**
- `TagsInputRoot`: `addTag` and `removeTag` fire after `update:modelValue` (v2: before it), and not at all when `beforeUpdate:modelValue` cancels the change. With `v-model` the bound array is already updated when they run. With `:model-value` and a handler, `update:modelValue` is a request: they still fire if the handler does not apply it, and the bound array then stays unchanged. `invalid` fires for each rejected tag before `beforeUpdate:modelValue`, and also when the change is then cancelled. A paste adds all its tags in one `update:modelValue` (v2: one emit per tag; `invalid` and `addTag` still fire per tag).
- `TagsInputRoot` and `PinInputRoot`: mutating the bound array in place (`push`, `splice`) no longer emits `update:modelValue`. With `:model-value` and no update handler, the tags or digits no longer change locally (v2 kept a local copy). When the parent does not apply a change, TagsInput keeps the typed text and PinInput restores the digit without moving focus.
- `EditableRoot`, uncontrolled only: on a submit that changes the value, `update:modelValue` fires before `update:state` and `submit` (v2: on the next tick, after them). A controlled Editable already used this order. In both modes a cancelled submit stays in edit mode and fires neither `update:state` nor `submit`, and an unchanged submit emits no `update:modelValue` but still fires `update:state` and `submit`.

**How to find it.**
- `@add-tag` / `@remove-tag` / `onAddTag` / `onRemoveTag` handlers on `TagsInputRoot` that read the bound model.
- `TagsInputRoot` or `PinInputRoot` used with `:model-value` and no `@update:model-value`.
- `.push(` / `.splice(` / `.length = ` / index assignments on an array bound to the `v-model` of `TagsInputRoot` or `PinInputRoot`.
- Tests that count `update:modelValue` emits after a paste into `TagsInputInput`.
- `@submit` / `@update:state` handlers on an `EditableRoot` without `v-model` / `:model-value` that read the value.

**Rewrite rules.**
- An `@add-tag` / `@remove-tag` handler that reads the model: with `v-model` it now sees the updated array. With `:model-value` and an `@update:model-value` handler that can reject or transform the value, read the tag from the event payload instead of the bound array. If it relied on the old value: *ask*.
- `:model-value` without an update handler on `TagsInputRoot` or `PinInputRoot`, where the value was expected to change: replace with `v-model`. If it was meant to be read-only: leave it.
- An in-place mutation that relied on `update:modelValue` firing: assign a new array (`model.value = [...model.value, tag]`).
- A test expecting one emit per pasted tag: expect one emit whose payload holds all of them.
- Editable `@submit` / `@update:state` handlers: the model is already updated when they run. Leave them unchanged unless they compensated for the old order; if they did: *ask*.

**Verify.** The type-check passes, and the TagsInput, PinInput and Editable tests pass.

### 19. Select

**What changed.**
- `update:modelValue` and `update:open` on `SelectRoot` carry details, and `beforeUpdate:modelValue` / `beforeUpdate:open` are new (section 2). Reasons: `SelectChangeReason` (`'item-press' | 'item-keydown' | 'typeahead' | 'autofill'`) and `SelectOpenChangeReason` (`'trigger-press' | 'list-navigation' | 'item-press' | 'item-keydown' | 'escape-key' | 'outside-press' | 'focus-outside'`).
- Pressing the selected item of a single select closes it without emitting `update:modelValue`, also when `by` matches a different object. Mutating an uncontrolled model array in place no longer emits.
- `update:modelValue` is typed `T[]` when `multiple` is set and `T` otherwise, as in v2 (type-only). A single select emits `null` only when a `null`-valued item is pressed or picked by typeahead on the closed trigger.
- `null` is the empty value, and `''` items are allowed (#2484). v2 threw for `<SelectItem value="">` because `''` was the clearing sentinel. Now `null` is the canonical empty value. A model of `''` still reads as empty (as in v2: `data-placeholder`, not `filled` in a `Field`, missing for `required`, submitted as `''`), but an item with `value=""` is marked selected. `SelectValue` shows the placeholder for it, unless `items` has a `null` entry: then it shows the `''` item's label from `items`, and `data-placeholder` stays. A `SelectItem` with a `null` value is allowed and sets the model to `null` when pressed; a `{ value: null, label }` entry in `items` labels the empty select instead of the placeholder. The select emits `null` only when a `null` item is pressed; autofill onto the empty native option still writes its `nullable-value` (`''` by default), as in v2. With `multiple`, `''` and `null` are ordinary array entries; `[]` is empty.
- Typing on a focused, closed `SelectTrigger` selects the next matching item (reason `typeahead`). In v2 it did nothing. `multiple` selects are unchanged.
- In `popper` position, pressing the trigger of an open select closes it (reason `trigger-press`).
- `SelectValue` keeps the text of a selected item after its `SelectItemText` unmounts.
- A closed select renders lightweight items (value, text, `disabled`) into a detached fragment only while needed (a selected value with no `items` label; a typed character on the closed trigger, until focus leaves it; a named select in a form, in idle time with `items`). Focus alone renders nothing. While rendered they stay live, also in a deactivated `KeepAlive` branch or a `Teleport`; when nothing needs them they unmount, and the texts stay remembered. A change to your template while they aren't rendered isn't seen until they render again; the remembered texts stay. Items each in their own shadow root keep their texts live, but their order among those roots isn't tracked. When items have no common ancestor below `<body>` or a shadow root, a moved wrapper around them isn't noticed. `SelectPortal` renders nothing until the first open, so a template ref on `SelectContent` is `undefined` until then.
- New `items` prop on `SelectRoot` (one of `Record<value, label>`, `{ value, label, disabled? }[]`, or `{ label?, items }[]` groups). With it, labels come from the data (no closed render for a selected value); rendered items it does not list still count for typeahead and native options. While the items aren't rendered, `disabled` comes only from `items[].disabled`: a `disabled` only on a `SelectItem` is unknown, so any typed character that `items` answers can select that option, and its native option stays enabled. Set it in `items` as well. With partial or differently ordered `items`, the typeahead's order can change once the items render.
- The hidden native `<select>` marks selected options with `selected` and no longer receives `value`. A `multiple` select submits every selected value. Autofill passes the option's own value (objects included). With a record in `items`, an autofill before the items have rendered passes the string key; use the array shape for non-string values.
- Content ids are `<root id>-content` (`reka-select-v-0-content`; v2 `reka-select-content-v-1`).
- Root context (`injectSelectRootContext()`):
  - `modelValue` and `open` are read-only `ComputedRef`s.
  - `onValueChange(value, reason?, event?)` and `onOpenChange(open, reason?, event?)` return a boolean.
  - `optionsSet`, `onOptionAdd` and `onOptionRemove` are removed; use `labels.register` / `labels.get` / `labels.entries`.
  - New: `baseId`, `setModelValue`, `isSelected`, `pressItem`, `selectedLabels`, `displayValue`, `getNavigationIntent`.
- New and additive: `items`, `displayValue` and `getNavigationIntent` on `SelectRoot`, `selectedLabels` on the `SelectValue` slot, and `useSelectRoot()` with the part composables.

**How to find it.**
- `injectSelectRootContext(` in custom parts; within them, assignments to `modelValue.value` or `open.value`, and `optionsSet`, `onOptionAdd`, `onOptionRemove`.
- `reka-select-content` in selectors, snapshots and tests.
- `@update:model-value` handlers on a `SelectRoot` with `multiple`, and `.push(` / `.splice(` on a select's `v-model` array.
- Tests that assert `update:modelValue` was emitted after pressing the already-selected item.
- Template refs on `SelectContent` read before the first open, and tests that query a closed select's items (`[role=option]`) in the DOM.
- Empty-string checks and initial values on a `SelectRoot` model: `grep -rnE "ref(<[^>]*>)?\\(''\\)|= ''|=== ''|!== ''|default-value=\"\"" --include='*.vue' --include='*.ts' src`. Also sentinel values used as a "none" item to work around the v2 throw (`'__none__'`, `'none'`, `'all'`).

**Rewrite rules.**
- `rootContext.modelValue.value = x`: replace with `rootContext.setModelValue(x)`. `rootContext.open.value = x`: replace with `rootContext.onOpenChange(x)`.
- `rootContext.optionsSet.value` reads: replace with `rootContext.labels.entries()` (entries are `{ value, label, disabled }`; v2 used `textContent` for `label`). Remove `onOptionAdd` / `onOptionRemove` calls and register with `rootContext.labels.register(value, label, disabled)` instead.
- Old content ids in selectors or snapshots: select by `role="listbox"` or the trigger's `aria-controls`; update snapshots.
- In-place mutation of the `v-model` array of an uncontrolled `multiple` select that expected an emit: assign a new array. Leave controlled models unchanged.
- A test that expects an emit for re-pressing the selected item: assert that nothing was emitted and that the content closed. *Ask* if the app relied on the emit.
- Single-value handlers on a `multiple` select: type them as arrays. Do not change runtime logic.
- Checks on a single select's model must accept `null` too, since the select can now emit it, and keep their polarity: a "nothing selected" check (`value === ''`) becomes `value == null || value === ''`; a "has a selection" check (`value !== ''`) becomes `value != null && value !== ''`. Leave initial or cleared `''` values (`ref('')`, `model.value = ''`) as they are; they still show the placeholder. Only touch empty strings that belong to a `SelectRoot`. A sentinel "none" item (`value="__none__"`): *ask* before replacing it with `:value="null"`, since the submitted form value changes from the sentinel to `''`.

**Verify.** Each select opens, selects and closes as before; forms submit the selected values; a cleared select (model `null` or `''`) shows its placeholder; the type-check passes.

### 20. Date and time fields

**What changed.**
- `DateFieldRoot`, `TimeFieldRoot`, `DateRangeFieldRoot`, `TimeRangeFieldRoot`, `DatePickerRoot` and `DateRangePickerRoot` emit `update:modelValue(value, details)` and `update:placeholder(value, details)`, with a cancellable `beforeUpdate:*` before each (section 2). A picker emits one pair per change, from the root, carrying the field's reason (`segment-*`, `step-snap`) or the calendar's (`cell-press`, `cell-keydown`); `details.cancel()` on the picker root cancels the typed change too. A cancelled change keeps the last committed value, and the segments keep what the user typed, so typing can continue to a value the handler accepts. The segments only follow the model when it actually changes: a controlled parent that ignores an update leaves them showing the typed value, as in v2.
- `DatePickerRoot` and `DateRangePickerRoot` no longer render a `PopoverRoot` component; they provide the Popover context themselves.
- `:model-value="null"` is a controlled empty value (also on `CalendarRoot`, as in v2; a controlled-empty `DatePickerRoot` keeps its calendar controlled). For a controlled `null`, `modelValue` on the `DateFieldRoot`, `TimeFieldRoot` and `DatePickerRoot` contexts reads `undefined`; the `DateRangeFieldRoot` and `TimeRangeFieldRoot` contexts have no `modelValue` and read `undefined` from `startValue` and `endValue`; `modelValue` on the `DateRangePickerRoot` context reads the empty range `{ start: undefined, end: undefined }`. A cleared field emits `undefined` (single) or `{ start: undefined, end: undefined }` (range). The range roots' `modelValue` slot prop is typed `DateRange` / `TimeRange` (v2: `DateRange | null` / `TimeRange | undefined`).
- A model set to a value equal to the current one emits nothing.
- `update:startValue` on `RangeCalendarRoot` and `DateRangePickerRoot` is `[date, details]`. `beforeUpdate:startValue` on `DateRangePickerRoot` is new; cancelling it suppresses only that `update:startValue`.
- `TimeFieldRoot` emits `update:placeholder` with a time (`Temporal.PlainTime` in v3, see section 30) when the placeholder is one (v2: a `CalendarDateTime`).
- Root contexts: `modelValue` / `placeholder` (and `startValue` / `endValue` on the range field contexts) are writable computeds that report `'imperative-action'`. New: `setModelValue(value, reason?, event?)`, `setPlaceholder(value, reason?, event?)`, `setRangeValue(type, value, reason?, event?)` (range fields), all returning a boolean. On the picker contexts, `onDateChange(date, reason?, event?)` and `onPlaceholderChange(date, reason?, event?)` return a boolean, and `onStartValueChange(date, details?)` takes the details.
- The time zone segment renders `data-readonly=""` (v2: `data-readonly="true"`).
- A `DateFieldRoot` or `DatePickerRoot` with a `name` and a `Temporal.ZonedDateTime` value submits the full ISO string with the offset and the time zone (`2026-11-30T23:59:00-05:00[America/New_York]`) at any `granularity`; v2 submitted the wall-clock value (`2026-11-30T23:59`, or `2026-11-30` with `granularity="day"`). A second `type="hidden"` input carries the `name` and the value while the value is zoned; the native `date` / `datetime-local` input stays without a `name` and keeps validating. Plain date and date-time values, the range fields and the time fields submit what they did.
- `DateFieldRoot`, `DateRangeFieldRoot`, `DatePickerRoot` and `DateRangePickerRoot`: without a `locale` prop and a `placeholder`, the default placeholder uses the `ConfigProvider` locale, including its calendar system: under a `th-TH`, `fa-IR`, `ar-SA` (or other non-Gregorian) `ConfigProvider` the emitted values are in that calendar, and `.year` is that calendar's year. `TimeFieldRoot` and `TimeRangeFieldRoot` are unaffected: their default placeholder is a `Temporal.PlainTime`, and a `PlainDateTime` or `ZonedDateTime` placeholder or model keeps the calendar it was created with.
- `TimeRangeFieldRoot` / `useTimeRangeField()` with `isTimeUnavailable`: the range is also invalid when a time between its ends is unavailable (v2: only the ends were checked). Checked at every unit of the `granularity` (each minute by default), whatever the `step`; a range of more than 1,440 units is sampled at a wider interval. `allowNonContiguousRanges` (new, default `false`) restores the ends-only check.
- Rendered attributes can come in a different order; update snapshots.
- Additive: `isTimeUnavailable` on `TimeFieldRoot`; `stepSnapping` on `DateRangeFieldRoot`, `TimeRangeFieldRoot` and `DateRangePickerRoot`; `stepSnapping` on the picker roots now reaches the field; `useDateField()`, `useTimeField()`, `useDateRangeField()`, `useTimeRangeField()`, `useDatePicker()`, `useDateRangePicker()`.

**How to find it.**
- `@update:model-value`, `@update:placeholder` and `@update:start-value` on the six roots and on `RangeCalendarRoot`; `'update:modelValue'`, `'update:placeholder'`, `'update:startValue'` in emit types of components that wrap them.
- `findComponent(PopoverRoot)` / `findAllComponents(PopoverRoot)` in date picker tests.
- `=== null` / `!== null` checks on the `modelValue` slot prop of `DateRangeFieldRoot` / `TimeRangeFieldRoot`, and handlers that expect `null` from a cleared field.
- `injectDateFieldRootContext(`, `injectTimeFieldRootContext(`, `injectDateRangeFieldRootContext(`, `injectTimeRangeFieldRootContext(`, `injectDatePickerRootContext(`, `injectDateRangePickerRootContext(` in custom parts.
- `instanceof CalendarDateTime`, `isPlainDateTime(` or `'day' in` checks on a `TimeFieldRoot` `update:placeholder` payload.
- `data-readonly="true"` in selectors, styles and snapshots.
- A `name` on a `DateFieldRoot` or `DatePickerRoot` whose value is zoned (`ZonedDateTime`, `now(`, `parseZonedDateTime(`, `toZoned(`, `Temporal.Now.zonedDateTimeISO(`), together with the code that reads that form field: a server action or API route, `new FormData(`, `formData.get(`, and tests that query `input[name="…"]`.
- A `ConfigProvider` with a `locale` whose default calendar is not Gregorian (`th`, `fa`, `ar-SA`, …) above a date or time field or picker that has no `locale` and no `placeholder` prop, and code that reads `.year`, compares, stores or serializes the field's values.
- `is-date-unavailable` / `isDateUnavailable` on `TimeFieldRoot` (it was never applied there).
- `is-time-unavailable` / `isTimeUnavailable` on `TimeRangeFieldRoot` or in a `useTimeRangeField()` call.

**Rewrite rules.**
- Wrapper emit types: add a `details` argument typed with the root's own union, imported from `reka-ui`: `ChangeEventDetails<DateFieldChangeReason>` on `DateFieldRoot`, `TimeFieldChangeReason` on `TimeFieldRoot`, `DateRangeFieldChangeReason` on `DateRangeFieldRoot`, `TimeRangeFieldChangeReason` on `TimeRangeFieldRoot`, `DatePickerChangeReason` on `DatePickerRoot` and `DateRangePickerChangeReason` on `DateRangePickerRoot`, for both `update:modelValue` and `update:placeholder` (for example `[date: DateRange]` on `DateRangeFieldRoot` becomes `[date: DateRange, details: ChangeEventDetails<DateRangeFieldChangeReason>]`). `'update:startValue': [date: DateValue | undefined]` gets `details: ChangeEventDetails<RangeCalendarChangeReason>` on both `RangeCalendarRoot` and `DateRangePickerRoot`.
- `findComponent(PopoverRoot)` under a picker: assert on the picker root's `update:open` or on the rendered `[role=dialog]` instead.
- A `null` check on a range slot's `modelValue`: replace with a check on `modelValue.start` / `modelValue.end`.
- Context writes such as `ctx.modelValue.value = date` keep working; leave them. Replace them with `ctx.setModelValue(date, reason, event)` only where a reason is wanted. Code that awaited `onDateChange` or ignored its return value keeps working.
- A `TimeFieldRoot` placeholder handler that needs a date: convert with `Temporal.Now.plainDateISO(tz).toPlainDateTime(time)`. *Ask* if the intent is unclear.
- `[data-readonly="true"]`: replace with `[data-readonly]`; update snapshots.
- Code that parses the submitted value of a zoned `DateFieldRoot` / `DatePickerRoot`: it now receives `2026-11-30T23:59:00-05:00[America/New_York]`. Where it built an instant from the wall-clock string and an assumed zone, replace that with `Temporal.ZonedDateTime.from(value)`. Where it passes the string to `new Date()` or another parser that rejects the bracketed zone, strip the annotation first (`value.replace(/\[.*\]$/, '')`). If the parsing code is outside the project (another service), *ask* the developer. A test that reads `input[name="…"]` under a zoned field now finds the `type="hidden"` input; update its expected value.
- A field under a non-Gregorian `ConfigProvider` locale whose values are consumed as Gregorian (stored, sent to an API, compared with `.year`): *ask* the developer. If they want Gregorian values, bind a `placeholder` created in `<script setup>` with `Temporal.Now.plainDateISO()` (or add `locale="en-US"`) to the root, or convert with `value.withCalendar('iso8601')`.
- A `beforeUpdate:modelValue` guard on a field: leave it. A cancelled typed change keeps the typed segments, so the user can keep typing to an accepted value.
- `isDateUnavailable` on `TimeFieldRoot`: rename to `isTimeUnavailable` (it receives a date-time). It now applies, so *ask* before keeping it if the matcher's result was never tested.
- `isTimeUnavailable` on `TimeRangeFieldRoot`: leave it. A range that spans an unavailable time is now invalid, which is usually what the matcher meant. Add `allow-non-contiguous-ranges` only if the developer confirms that such ranges must stay valid; *ask*.
- Do not add `stepSnapping` or `beforeUpdate:*` handlers on your own.

**Verify.** The type-check passes. Typing in each field and picking a day in each picker still updates the bound model, a cleared field reads as empty, and tests that assert on `update:*` payloads of these roots pass.

### 21. Tree, Pagination and Stepper

**What changed.**
- `TreeRoot`, `PaginationRoot` and `StepperRoot` follow section 2: `beforeUpdate:modelValue` / `update:modelValue(value, details)` and `beforeUpdate:expanded` / `update:expanded(value, details)` on Tree, `beforeUpdate:page` / `update:page(value, details)` on Pagination, `beforeUpdate:modelValue` / `update:modelValue(value, details)` on Stepper. No emit when the value is unchanged; Tree selections compare by `getKey`.
- With `propagateSelect` or `bubbleSelect`, a key that is already selected is no longer added a second time. v2 could list a parent (bubble) or a child (propagate) twice, and the next press removed only one copy. A press still emits once, as in v2, now synchronously with details and after one cancellable `beforeUpdate:modelValue`.
- `TreeRoot` with `:model-value` and no `update:modelValue` listener no longer changes its selection on click (v2 kept a local copy). `expanded` already behaved this way. Mutating either array in place (`modelValue.push(…)` on the slot value) no longer emits.
- Root contexts: Tree `modelValue` and `expanded` are read-only, `onSelect(value, reason?, event?)` / `onToggle(value, reason?, event?)` return a boolean, `handleMultipleReplace` takes the keyboard event as a fifth argument, `setModelValue(value, reason?, event?)` and `setExpanded(keys, reason?, event?)` are new and write in one change, and `items` is typed `T[] | undefined`; Pagination `page` is read-only and `onPageChange(value, reason?, event?)` returns a boolean; Stepper `modelValue` is read-only and `changeModelValue(value, reason?, event?)` returns a boolean, and the `StepperItem` context's refs are read-only.
- `goToStep`, `nextStep` and `prevStep` (StepperRoot slot props and template ref) return `false` when blocked, unchanged or cancelled. v2 returned `undefined`.
- `goToStep(step)` onto a disabled step (its `StepperItem` has `disabled`) is blocked: it returns `false` and emits nothing. v2's check never fired, so it moved there.
- `StepperItem` no longer renders `aria-current="true"`. With a `StepperTrigger` inside, the item has no `aria-current` and the trigger carries `aria-current="step"`; without one, the item carries `aria-current="step"`. Rewrite item selectors on `[aria-current='true']` / `aria-[current=true]:` to `:is([aria-current='step'], :has([aria-current='step']))` (Tailwind: `aria-[current=step]:` plus `has-[[aria-current=step]]:`), which matches the current item with or without a trigger, completed or not. Do not rewrite to `[data-state='current']`: a current step that is `completed` reports `data-state="completed"`. A bare `[aria-current]` selector on the item keeps matching only for items without a trigger.
- `StepperTitle` renders a `div` (v2: `h4`). Add `as="h4"` to a `StepperTitle` without `as` or `as-child` only where the project relies on the heading (a `h4` selector, heading navigation in tests); otherwise leave it.
- New and additive: `useTree()`, `usePagination()`, `useStepper()`, `useToolbar()`.

**How to find it.**
- `TreeRoot` usages with `:model-value` / `:modelValue` and no `@update:model-value`, `@update:modelValue` or `v-model`.
- `TreeRoot` with `propagate-select` or `bubble-select`, and code reading its selection that removes duplicates by hand or counts entries.
- Calls to `goToStep(` with a step that can be disabled.
- `injectTreeRootContext(`, `injectPaginationRootContext(`, `injectStepperRootContext(`, `injectStepperItemContext(` in custom parts; within them, assignments to `.modelValue.value`, `.expanded.value`, `.page.value`, `.step.value`, `.state.value`, `.disabled.value`, `.isFocusable.value`, and calls to `handleMultipleReplace`.
- In-place mutation of a tree's selection or expanded array: `.push(`, `.splice(`, `.pop(` on the `TreeRoot` slot's `modelValue` / `expanded` or on the bound `v-model` array.
- Uses of the return value of `goToStep(`, `nextStep(` or `prevStep(`.
- Emit types in components that wrap these roots (`'update:modelValue'`, `'update:expanded'`, `'update:page'`).

**Rewrite rules.**
- A `TreeRoot` bound with `:model-value` and no listener: if the developer meant it to be interactive, replace it with `v-model`; if only an initial selection was intended, replace it with `:default-value`. *Ask* when the intent is unclear.
- Hand-written de-duplication of a propagated or bubbled selection: leave it (it is now a no-op). Code that counted duplicated entries: *ask*.
- A `goToStep(` that relied on reaching a disabled step: *ask* whether the step should stay disabled.
- Custom parts: `ctx.modelValue.value = v` on Tree → `ctx.onSelect(item)` for a toggle-style selection, or `ctx.setModelValue(v)` when the code writes a whole selection (select-all, clear). `ctx.expanded.value = keys` → `ctx.setExpanded(keys)` (expand-all, collapse-all), or `ctx.onToggle(item)` for a single item. `ctx.page.value = n` → `ctx.onPageChange(n)`. Stepper `ctx.modelValue.value = n` → `ctx.changeModelValue(n)`.
- In-place mutation of a tree's selection or expanded array: replace it with an assignment of a new array (`model.value = [...model.value, item]`).
- Code that tested the result of `goToStep`, `nextStep` or `prevStep` against `undefined`: compare against `false` instead. Leave calls whose result is ignored.
- Wrapper emit types: add the `details` element, importing `ChangeEventDetails` and the reason union (`TreeChangeReason`, `TreeExpandedChangeReason`, `PaginationChangeReason`, `StepperChangeReason`) from `reka-ui`. Wrappers that use `useForwardPropsEmits` need no change.

**Verify.** The type-check passes; selecting, expanding and Shift-range-selecting in each tree, paging, and stepping behave as before; a propagated or bubbled selection lists each key once; a disabled step cannot be reached through `goToStep`.

### 22. Splitter layout model and Progress corrections

**What changed.**
- `SplitterGroup` has a `layout` model: a new `layout` prop (`v-model:layout`), a cancellable `beforeUpdate:layout` and `update:layout(value, details)` with `SplitterLayoutChangeReason` (`'drag' | 'keyboard' | 'panel-change' | 'group-resize'`, plus `'imperative-action'` for the panel `collapse()` / `expand()` / `resize()` methods). Values are in each panel's `sizeUnit`, the same as `@layout`. `@layout` is unchanged and still fires for every applied layout, including the initial one.
- Only `drag`, `keyboard` and `imperative-action` are cancellable. `panel-change` (including the initial layout and a controlled layout corrected to fit the constraints) and `group-resize` are structural: they skip `beforeUpdate:layout`, are always applied, and still emit `update:layout`.
- A controlled `layout` is a request: one that breaks the constraints is applied as corrected and the correction emitted once; one with the wrong length is ignored with a development warning; `autoSaveId` storage is neither read nor written while controlled; and a user change applies (with `@layout`, the panel events and `getSize()`) only after the parent passes it back.
- Enter on a `SplitterResizeHandle` (collapse toggle) now emits `update:layout` with reason `'keyboard'`, `@layout` and the panel `collapse` / `expand` / `resize` events. v2 changed the layout silently.
- A focused `SplitterResizeHandle` now has `data-resize-handle-active="keyboard"` (v2 never set it).
- `ProgressRoot` renders an invalid `modelValue` (negative, above `max`, `NaN`) as indeterminate and an invalid `max` as `100` straight away; v2 rendered the invalid value until the parent applied the correction. The value is validated against the corrected `max`, so lowering `max` below the value renders indeterminate and emits `update:modelValue(null)`. The correction emits are unchanged and stay single-argument; `update:modelValue` is now typed `[value: number | null]` (v2: `[value: string[] | undefined]`).
- `ToolbarSeparator` runs perpendicular to its toolbar (Radix parity): `data-orientation` / `aria-orientation` are `vertical` in a horizontal toolbar. v2 used the toolbar's orientation.
- `AvatarFallback` with `delayMs` `0` renders immediately; v2 never rendered it.

**How to find it.**
- `@layout` handlers on `SplitterGroup` that write the layout back into the panels (for example through `default-size` and a cookie).
- `@collapse` / `@expand` / `@resize` handlers on `SplitterPanel`, and `@layout` handlers, that assumed Enter did not trigger them.
- CSS or tests that select `[data-resize-handle-active]`.
- `beforeUpdate:layout` handlers that cancel `panel-change` or `group-resize`.
- `ToolbarSeparator` styles or tests keyed on `[data-orientation]`.
- Wrapper components that re-declare the `ProgressRoot` emits, or handlers typed against `string[]`.

**Rewrite rules.**
- Leave `@layout` handlers unchanged. Suggest `v-model:layout` only where the code mirrors the layout into its own state *and* the developer agrees: *ask*.
- Handlers that must ignore keyboard collapses: *ask*.
- `[data-resize-handle-active]` styles meant for the pointer only: change the selector to `[data-resize-handle-active="pointer"]`.
- Cancelling `panel-change` / `group-resize`: the cancel has no effect; *ask* before removing it.
- `ToolbarSeparator` selectors on `[data-orientation]`: swap `horizontal` and `vertical` in the selector.
- Progress wrapper emit types: `'update:modelValue': [value: string[] | undefined]` → `'update:modelValue': [value: number | null]`.

**Verify.** The type-check passes, and the Splitter, Progress, Toolbar and Avatar tests pass.

### 23. NavigationMenu and Toast

**What changed.**
- `update:modelValue` on `NavigationMenuRoot` and `NavigationMenuSub`, and `update:open` on `ToastRoot`, carry details, and `beforeUpdate:modelValue` / `beforeUpdate:open` are new (section 2). Reasons: `NavigationMenuChangeReason` (`'trigger-press' | 'trigger-hover' | 'pointer-leave' | 'escape-key' | 'outside-press' | 'focus-outside' | 'link-press'`) and `ToastOpenChangeReason` (`'timeout' | 'close-press' | 'action-press' | 'swipe' | 'escape-key'`). Toasts from the toast manager emit them too.
- A controlled `NavigationMenuRoot` no longer emits `update:modelValue` with its current value, and a managed toast no longer emits a second `update:open` when its timer runs out after it closed.
- `NavigationMenuContent` emits `pointerDownOutside` and `focusOutside` once per interaction (v2 emitted each twice), and `interactOutside` once for an outside press and once for a focus move outside (v2 emitted it only for the focus move, twice). `preventDefault()` in `interactOutside` keeps the menu open.
- A press on a trigger whose hover open was cancelled opens the menu with `trigger-press`.
- Trigger `id` and `aria-controls` render from the first render instead of after mount.
- NavigationMenu context (`injectNavigationMenuContext()`): `modelValue`, `dir`, `disableClickTrigger`, `disableHoverTrigger` and `unmountOnHide` are read-only refs; `onItemSelect(value, reason?, event?)` and `onItemDismiss(reason?, event?)` return a boolean; `onTriggerEnter`, `onTriggerLeave` and `onContentLeave` take an optional event.
- Toast root context (`injectToastRootContext()`): `onClose(event?, reason?)` takes an optional reason and returns a boolean. The `ToastProviderContext` settings refs are read-only, and `isFocusedToastEscapeKeyDownRef` is removed.
- A cancelled toast timeout, or one a controlled parent ignores, restarts the timer with the full `duration`, so the toast asks again later; a cancelled swipe snaps back.
- Toast text is selectable (#2071): `ToastRoot` no longer sets an inline `user-select: none` all the time. It sets `user-select: none` (and `-webkit-user-select: none`) inline only while a swipe is in progress, and removes it on release. The `swipe` surface of `useToastSwipe()` no longer includes `userSelect`; it keeps `touchAction: 'none'`.
- Toast manager: `ToastObject.onClose(details)` receives the close details (`details.reason` is a `ToastOpenChangeReason` or `'imperative-action'`). `manager.close(id)` closes a rendered toast through its `ToastRoot`: `beforeUpdate:open` (cancellable) and `update:open` fire with `'imperative-action'`.
- New and additive: `useNavigationMenu()`, `useNavigationMenuSub()` and the NavigationMenu part composables; `useToastProvider()`, `useToastRoot()`, `useToastTimer()`, `useToastSwipe()` and `useToastViewport()`. The `--reka-navigation-menu-viewport-cross-offset` and `--reka-navigation-menu-indicator-cross-offset` CSS variables (the active trigger's far edge on the cross axis, for wrapped lists) are new; the existing NavigationMenu variables keep their values, so no rewrite is needed.

**How to find it.**
- `injectNavigationMenuContext(` in custom parts; within them, assignments to `modelValue.value`.
- `injectToastRootContext(` in custom parts that call `onClose`.
- `@pointer-down-outside`, `@focus-outside` or `@interact-outside` handlers on `NavigationMenuContent` that count calls, or that assume `interactOutside` only follows a focus move.
- `onClose` callbacks in `toast.add(...)` / `useToastManager()` calls, and `beforeUpdate:open` / `update:open` handlers on managed `ToastRoot`s that switch on `details.reason`.
- `isFocusedToastEscapeKeyDownRef` in custom Toast parts.
- Tests that count `update:modelValue` emits on a controlled `NavigationMenuRoot`, or `update:open` emits on a `ToastRoot` with a `toast` prop.
- Snapshots of `NavigationMenuTrigger` rendered on the server or before mount.
- Snapshots or tests of `ToastRoot`, or of an element bound to `useToastSwipe()`'s `swipe` surface, that expect `user-select: none` in the inline style; styles or UX that relied on toast text being unselectable.

**Rewrite rules.**
- `context.modelValue.value = x` on the NavigationMenu context: replace with `context.onItemSelect(x)` (or `context.onItemDismiss()` for `''`).
- `toastRootContext.onClose(event)`: leave unchanged. Add a reason only if the custom part should report one other than `'imperative-action'`.
- A handler on `NavigationMenuContent` that compensated for the double emit (for example, ignoring every second call): remove the compensation. If unsure: *ask*.
- A test expecting an emit for an unchanged value: assert that nothing was emitted.
- An `@interact-outside` handler on `NavigationMenuContent` that should only react to focus moves: check `event.type` (or move it to `@focus-outside`). If unsure: *ask*.
- A `beforeUpdate:open` / `update:open` handler on a managed `ToastRoot` that should not react to `manager.close(id)`: skip `details.reason === 'imperative-action'`.
- `isFocusedToastEscapeKeyDownRef`: remove the reference; nothing read it.
- A snapshot that lacked the trigger `id` / `aria-controls`: update the snapshot.
- A snapshot or test expecting `user-select: none` on a toast at rest: update it; the inline style now has only `touch-action: none` (plus the stacking variables).
- A design that needs toast text to stay unselectable: add `user-select: none; -webkit-user-select: none;` to the `ToastRoot` class in CSS. Otherwise leave it; selectable text is the new default. If unsure: *ask*.

**Verify.** Each navigation menu opens on hover and press and closes on Escape, outside press and link press as before; toasts time out, close, swipe away and pause on hover as before, and their text can be selected; the type-check passes.

### 24. Auto-imports use per-component entry points

**What changed.**
- Every component family has its own entry point that exports the same objects as the package root. The name is the family in kebab-case: `reka-ui/dialog`, `reka-ui/alert-dialog`, ….
- The Nuxt module (`reka-ui/nuxt`) now imports each auto-imported component from its entry point instead of from `reka-ui`. It adds `reka-ui` and those entry points to the client `optimizeDeps.include`, skipping any the app excludes.
- The `unplugin-vue-components` resolver (`reka-ui/resolver`) is unchanged: it imports from `reka-ui` unless the project opts in with `RekaResolver({ subpaths: true })`.
- `import { X } from 'reka-ui'` is unchanged and keeps working, also mixed with entry-point imports.

**How to find it.**
- `reka-ui/nuxt` in `nuxt.config.*` (or in a Nuxt layer's config).
- In a project that uses the Nuxt module, configuration that matches the exact specifier `reka-ui`:
  - an `alias` / `vite.resolve.alias` entry;
  - `vite.optimizeDeps` or `vite.ssr.noExternal` entries written as regular expressions that end at `reka-ui` (`/^reka-ui$/`);
  - a Vitest or Jest mapping keyed on `^reka-ui$`.

**Rewrite rules.**
- Do not rewrite the project's own `import … from 'reka-ui'` statements; root imports stay valid.
- Exact-specifier configuration: extend the pattern to the subpaths (`/^reka-ui(\/.*)?$/`).
- If an alias redirects `reka-ui` to a local copy or a fork that has no per-component entry points, *ask* whether to set `reka: { subpaths: false }` in `nuxt.config.ts` instead.
- Do not add `subpaths: false` to the Nuxt module, or `subpaths: true` to the resolver, on your own.

**Verify.** The type-check passes. The dev server and the build start without `Failed to resolve import "reka-ui/…"` or `Cannot find module 'reka-ui/…'` errors.

### 25. Exit animations wait for CSS transitions

**What changed.**
- `Presence` (every content, overlay, indicator and toast) keeps a closing element mounted until all of its own CSS transitions and animations have finished (`element.getAnimations()`); v2 only waited for a changed `animation-name`. Elements with no transition or animation, and keyframe exits, behave as before. Descendants' animations and infinite animations are not waited for.
- The managed element carries `data-starting-style` for the first frame after an open mounts it and `data-ending-style` from the close until its exit finishes. Neither is rendered without Web Animations (jsdom).
- Every root with an `open` model emits `update:openComplete` (`true` after the open animations finish, `false` after the close animations finish): `DialogRoot`, `AlertDialogRoot`, `DrawerRoot`, `PopoverRoot`, `TooltipRoot`, `HoverCardRoot`, `DropdownMenuRoot`, `DropdownMenuSub`, `ContextMenuRoot`, `ContextMenuSub`, `MenubarMenu`, `MenubarSub`, `SelectRoot`, `ComboboxRoot`, `AutocompleteRoot`, `DatePickerRoot`, `DateRangePickerRoot`, `CollapsibleRoot`, `AccordionItem`, `ToastRoot`, and `NavigationMenuRoot` (from its `NavigationMenuViewport`). The root composables take `onOpenComplete`; the root contexts have a new optional `notifyOpenComplete(value: boolean)` method.
- Everything running on the element when it closes is waited for, including unrelated transitions (hover colours) and paused animations; there is no timeout, so a close in a background tab completes when the tab's animations run again.
- `DrawerRoot`'s `update:openComplete` fires once all popup animations finish (not on the first `transitionend` / `animationend`), also when nothing animates, and after opening as well as closing.
- `Presence` has a new `appear` prop and a `complete` event; its `after-enter` event fires after the enter transitions finish.

**How to find it.**
- CSS, Tailwind classes and `cva` / `tailwind-variants` definitions that put a `transition` (`transition`, `transition-*`, `transition-all`, `duration-*`) on a Reka UI content, overlay, viewport, indicator, toast or scrollbar element.
- Exit animation workarounds: `forceMount` combined with a hand-written `v-if`, `setTimeout` or `transitionend` listener that delays unmounting a Reka UI part; `<Transition>` wrappers around a Reka UI part that only exist to animate its exit.
- `@update:open-complete` / `onUpdate:openComplete` on `DrawerRoot`.
- Real-browser tests (Playwright, Cypress, Vitest browser mode) that assert a part is removed right after closing it, and real-browser DOM snapshots of opening or closing parts.

**Rewrite rules.**
- A `transition` on a part that is meant to animate open and close: leave it, and if the enter or exit state is expressed with `data-state="closed"` or a hand-made class, *ask* whether to move it to `[data-starting-style]` / `[data-ending-style]` (Tailwind: `data-[starting-style]:…` / `data-[ending-style]:…`).
- A `transition` on a part that is only meant for hover or focus feedback (for example `transition-colors` on a menu content): leave it. The close now waits for any of those transitions that are running, which is at most their duration. *Ask* if the developer wants the content to disappear instantly; then scope the transition to the hovered state.
- A workaround that delays unmounting by hand: *ask* before replacing it with `data-ending-style` styles, since it may coordinate more than the animation.
- A `DrawerRoot` `update:openComplete` handler that assumed it fires only after closing: add a check on the emitted value (`if (!value) …`).
- A real-browser test that expects a part to be gone immediately after closing: wait for its removal (`expect.poll`, `vi.waitFor`, `await expect(locator).toBeHidden()`) instead of asserting it synchronously.
- A real-browser snapshot that now contains `data-starting-style` or `data-ending-style`: take it after the animation settled, or update it.

**Verify.** Open and close each animated part: enter and exit transitions play, and the part leaves the DOM once they end. The type-check passes. jsdom unit tests and their snapshots are unchanged.

### 26. Closed popups render no portal

**What changed.**
- The portal of a closed popup (`DialogPortal`, `AlertDialogPortal`, `DrawerPortal`, `PopoverPortal`, `HoverCardPortal`, `TooltipPortal`, `DropdownMenuPortal`, `ContextMenuPortal`, `MenubarPortal`, `ComboboxPortal`) renders nothing until the popup first opens: no Teleport anchors in `<body>` and no content or overlay component instance. It stays rendered from then on. This applies only when the portal holds nothing but its family's content and overlay parts; with `forceMount` on the portal or on one of those parts, with `unmountOnHide: false` (Dialog, Combobox), or with anything else inside (an element, a `<Transition>`, a custom component), the portal renders right away as before.
- An unchecked or unselected `CheckboxIndicator`, `RadioGroupIndicator`, `SelectItemIndicator` and menu item indicator mounts no `Presence` until it is first shown.

**How to find it.**
- Template refs on `*Content` / `*Overlay` parts inside one of these portals that are read while the popup has never been opened.
- Tests that count elements in `<body>` or look up content component instances (`findComponent(DialogContent)`) before the first open.

**Rewrite rules.**
- A template ref read before the first open: it is `undefined` until then. Read it in a `watch` on the ref, after opening, or add `force-mount` to the portal if the content must exist while closed.
- A test that finds a content component instance before opening: open first, or assert that it does not exist.

**Verify.** The type-check passes. Each popup opens with its enter animation, including the first time, and closes with its exit animation.

### 27. Shadow DOM

Apart from the `forceMount` timing in the last bullet below, skip this section when the project never renders Reka UI inside a shadow root (no `attachShadow(`, no `defineCustomElement(`, no web-component or micro-frontend mounting).

**What changed.**
- A portal (`DialogPortal`, `PopoverPortal`, `SelectPortal`, `TooltipPortal`, any `*Portal` or `Teleport` part) rendered inside a shadow root teleports into that shadow root by default. v2 teleported to `document.body`, outside the shadow root.
- A string `to` on a portal, or `teleportTo` on `ConfigProvider`, is looked up inside the shadow root first and then in the document. An explicit `to="body"` still targets the document body.
- A modal layer also sets `aria-hidden` on its siblings inside the shadow root, not only on the page around the shadow host. With modals open in two shadow roots, the most recently opened one stays exposed.
- Pointer, focus and dismissal checks follow the rendered (flat) tree: a press inside a web component nested in a trigger, Splitter handle or popup counts as a press on that element, and light-DOM content slotted into a popup counts as inside it.
- `TooltipContent` and `HoverCardContent` close when a scroll container inside the shadow root, or the page, scrolls their trigger.
- Combobox mouse selection, focus trapping and focus guards, outside-press and focus-outside dismissal, and `aria-*` id references work inside an open shadow root without workarounds.
- Light DOM too: a portal with `forceMount` and the default target (no `to`, or a selector) that renders during the app's first client render mounts its content right after the portal mounts (a microtask later), as a portal without `forceMount` does, instead of during that first render. A parent's template ref to that content is `undefined` in the parent's `onMounted`. Portals with `disabled` or an element `to`, server rendering, hydration and portals created after the app mounted are unchanged.

**How to find it.**
- `attachShadow(`, `defineCustomElement(` and custom-element registration that mounts a Vue app using Reka UI.
- `teleportTo` on `ConfigProvider`, or `to` on `*Portal` parts, in those apps, especially a target element created only to keep portalled content inside the shadow root.
- Stylesheets for portalled content (dialogs, popovers, menus, tooltips, toasts) of a shadow-mounted app that are loaded into the document rather than the shadow root.
- Tests of a shadow-mounted app that query portalled content with `document.querySelector`, `document.getElementById` or testing-library `screen` queries.
- Tests that mount an app whose `*Portal` has `forceMount` and query the portalled content synchronously right after `mount()`.
- `onMounted` hooks that read a template ref placed inside force-mounted portal content (a `*Portal` with `forceMount` and no element `to`) rendered by the same component or a child.
- Workarounds for shadow DOM bugs: patches of `reka-ui` (for example `patches/reka-ui@*.patch` touching `ComboboxInput` or `getElementById`), `touchstart` / `touchmove` `stopPropagation()` on dialog content, or code that re-parents portalled content into a shadow root.

**Rewrite rules.**
- A `teleportTo` / `to` that points at an element inside the shadow root: leave it unchanged; it keeps working. If the target element exists only to keep content inside the shadow root, *ask* whether to remove it together with the prop.
- Styles for portalled content of a shadow-mounted app that live in the document: *ask* whether to move them into the shadow root (recommended) or to keep the content in the document with `teleportTo="body"`.
- A test that finds portalled content of a shadow-mounted app through `document`: when the portal has no `to` / `teleportTo`, or one that resolves inside the shadow root, query the shadow root instead (`host.shadowRoot.querySelector(...)`). Leave document queries for content teleported to `body` or another element outside the shadow root.
- A workaround or patch for one of the fixes listed under *What changed*: *ask* before removing it, and remove it only after the verify step passes without it.
- A test that reads force-mounted portal content synchronously after `mount()`: add `await nextTick()` (or `await flushPromises()`) before the query.
- An `onMounted` that reads a template ref into force-mounted portal content: read it after `await nextTick()` inside the hook, or move the code into a `watch` on the ref (`{ once: true }` when it should run once). Do not add `to` or `disabled` only to restore the old timing unless the developer asks.

**Verify.** In each shadow-mounted app, portalled content without an explicit target outside the shadow root renders inside the shadow root with its styles applied; dialogs trap focus and close on Escape and outside press; a combobox item can be selected with the mouse; the tests pass.

### 28. Drawer contract and part names, Tree custom children, Combobox blur reset and multiple reset on select, Autocomplete item values

**What changed.**
- `DrawerRoot` follows the change-event contract: the new `beforeUpdate:open` fires before an open change and `details.cancel()` there keeps the drawer as it is; `update:open(value, details)` now fires after the change, so `details.cancel()` inside it has no effect (a development warning says so). `update:snapPoint` gains a `details` argument and the new `beforeUpdate:snapPoint` can cancel a snap; cancelling the `null` snap-point request from a swipe past the last point keeps the drawer open, and a cancelled swipe close, or one a controlled `open` ignores, restores the previous snap point. Closing resets the snap point to `defaultSnapPoint` (else the first snap point). A controlled `snapPoint` latches. `DrawerOpenChangeDetails` is removed; the type is `ChangeEventDetails<DrawerOpenChangeReason>`.
- `DrawerPopup` / `DrawerBackdrop` (and `DrawerPopupProps`, `DrawerPopupEmits`, `DrawerBackdropProps`) replace `DrawerContent` / `DrawerOverlay` and their types, which are removed (no aliases). Props, events and markup are unchanged. `DrawerHandle` is renamed `DrawerGrabber` (`DrawerHandleProps` → `DrawerGrabberProps`, namespaced `Drawer.Handle` → `Drawer.Grabber`, `useDrawer().handle` → `.grabber`, `DrawerHandleState` → `DrawerGrabberState`); there is no `DrawerHandle` export.
- The `activeSnapPoint` option of `useDrawer()` is removed; pass `snapPoint`. Only code that called the composable on `3.0.0-alpha.0` is affected; the `activeSnapPoint` ref on the result stays.
- A `force-mount` popup returns focus to the trigger (or `finalFocus`) on close, as `DialogContent` does, while focus is still inside the popup or on `<body>`.
- `TreeRoot` with `propagate-select` or `bubble-select` reads every level of descendants through `getChildren`; v2 read `item.children` below the first level. It also warns in development when either flag is set without `multiple`.
- With `resetSearchTermOnBlur` (on by default for `ComboboxRoot`, off for `AutocompleteRoot`), `ComboboxRoot` and `AutocompleteRoot` drop the pending blur reset when the user types within a tick of closing, even when `beforeUpdate:open` cancels that reopen; another open request (click, focus) drops it only once the popup opens, and a controlled `open` set back to `true` keeps the text. A cancelled click or focus still resets the input.
- In a `multiple` `ComboboxRoot`, `resetSearchTermOnSelect` (default `true`) now applies: pressing an item or pressing Enter on the highlighted one while filtering clears the input text and the filter (the input emits `''` with `reason: 'input-clear'`); the popup stays open. v2 ignored the prop in `multiple` mode and kept the typed text.
- `AutocompleteRoot` is generic over its item value type `T` (default `string`): `displayValue: (value: T) => string`, `filter: ListboxFilterFunction<T>`, the `highlight` payload's `value: T`, exposed `highlightItem(value: T)`.

**How to find it.**
- `@update:open` / `@update:snap-point` handlers on `DrawerRoot`, especially ones calling `details.cancel()`; `DrawerOpenChangeDetails` imports.
- `DrawerHandle`, `DrawerHandleProps`, `DrawerHandleState`, `Drawer.Handle`, `.handle` on a `useDrawer()` result; `DrawerContent`, `DrawerOverlay`, `DrawerContentProps`, `DrawerContentEmits`, `DrawerOverlayProps`, `Drawer.Content`, `Drawer.Overlay`.
- `useDrawer({` calls that pass `activeSnapPoint`.
- `TreeRoot` with a `get-children` / `getChildren` that reads a key other than `children`, together with `propagate-select` or `bubble-select`; and either flag without `multiple`.
- `AutocompleteRoot` with a `display-value` / `filter` / `@highlight` handler and items whose `value` is not a string.
- `highlightItem(` calls on an `AutocompleteRoot` ref, and the argument each one passes.
- `ComboboxRoot` without `:reset-search-term-on-blur="false"` (the reset is on by default) and `AutocompleteRoot` with `reset-search-term-on-blur` / `resetSearchTermOnBlur` set, especially ones with a `@before-update:open` handler that cancels opening or a parent that reopens through `v-model:open`.
- `ComboboxRoot` with `multiple` and without `:reset-search-term-on-select="false"`; and hand-written resets of the input text or `filterSearch` in a `watch` on a multiple combobox's value (the #2151 workaround).

**Rewrite rules.**
- A `details.cancel()` call in an `@update:open` handler on `DrawerRoot`: move that handler (or the cancelling branch) to `@before-update:open`. A controlled drawer that guarded `:open` by hand only to support cancelling can go back to `v-model:open`; *ask* if it does more.
- An `@update:snap-point` handler that took one argument: leave it; the new second argument is optional to read.
- `DrawerHandle` → `DrawerGrabber`, `DrawerHandleProps` → `DrawerGrabberProps`, `DrawerHandleState` → `DrawerGrabberState`, `Drawer.Handle` → `Drawer.Grabber`, `.handle` → `.grabber`. Rename CSS class names only if the project wants them to match.
- `DrawerContent` → `DrawerPopup`, `DrawerOverlay` → `DrawerBackdrop`, `DrawerContentProps` → `DrawerPopupProps`, `DrawerContentEmits` → `DrawerPopupEmits`, `DrawerOverlayProps` → `DrawerBackdropProps`, `Drawer.Content` → `Drawer.Popup`, `Drawer.Overlay` → `Drawer.Backdrop`. Required: the old names are removed. Match whole identifiers only: `DrawerContentState`, `DrawerOverlayState`, `useDrawerContent` and `UseDrawerContent*` keep their names.
- `DrawerOpenChangeDetails` → `ChangeEventDetails<DrawerOpenChangeReason>`, importing both types from `reka-ui`. Required: the alias is removed.
- `useDrawer({ activeSnapPoint: x })` → `useDrawer({ snapPoint: x })`. Required: the option is ignored.
- Focus moved to the trigger by hand after closing a `force-mount` drawer: remove it.
- Code that selected a tree's grandchildren by hand to work around `propagateSelect`: *ask* before removing it.
- `propagate-select` / `bubble-select` without `multiple`: *ask* whether the tree should be `multiple`; otherwise remove the flag.
- An `AutocompleteRoot` `displayValue` / `filter` / `highlight` handler typed with `string` while items carry other values: type its parameter from the item value type.
- A `highlightItem(value)` call: pass the same `value` the matching `AutocompleteItem` gets. Where that value is not a string and the type-check rejects it, type the root's `displayValue` or `filter` parameter from the item value type so `T` is inferred; *ask* before casting.
- `resetSearchTermOnBlur` usage: no rewrite. Remove a hand-written workaround that restored the typed text after a quick close and reopen only after *asking*.
- A `multiple` combobox: no rewrite. A hand-written watch that cleared the input text or `filterSearch` after a selection is now redundant for item presses and Enter. The built-in reset does not run for Shift+arrow range selection (`'range-select'`) or Meta/Ctrl+A (`'select-all'`), so keep a watch that also clears after those; *ask* before removing one you cannot attribute. If the project relied on the text staying after a pick (picking several matches of one search), *ask*, then add `:reset-search-term-on-select="false"`.

**Verify.** The type-check passes; no `DrawerHandle` import remains; a cancelled `beforeUpdate:open` keeps each drawer as it was, with `v-model:open` too; a `force-mount` drawer returns focus on close; propagated and bubbled tree selections include every level. For each `ComboboxRoot` and `AutocompleteRoot` with the blur reset on: close the popup and type straight away, and the typed text stays, also when a `beforeUpdate:open` handler cancels the reopen; close it and click the trigger with the reopen cancelled, and the input shows the selected value again. For an `AutocompleteRoot` with non-string item values: `displayValue`, `filter`, `@highlight` and `highlightItem` receive the item value unchanged, and `highlightItem(value)` highlights that item. In each `multiple` combobox, type to filter and pick an item: the input empties and every item shows again, unless the root sets `:reset-search-term-on-select="false"`.

### 29. Change details coverage

**What changed.**
- The `CheckboxItem` and `RadioGroup` parts of `DropdownMenu`, `ContextMenu` and `Menubar` emit `beforeUpdate:modelValue` (cancellable) and `update:modelValue(value, details)`, with `details.reason === 'item-press'` (`MenuCheckboxItemChangeReason`, `MenuRadioGroupChangeReason`) and the click as `details.event`. Pressing the radio item that is already checked no longer emits `update:modelValue`. The `select` event of every menu item carries the click as `event.detail.originalEvent`.
- `ListboxRoot`'s `update:modelValue` / `beforeUpdate:modelValue` are typed by `multiple` (`T[]` with it, `T | undefined` without it; new `ListboxModelValue<T, M>` type). Type-only.
- `useFilter()` (and the default Combobox / Autocomplete filter) collates in the `ConfigProvider` locale instead of `'en'`.
- New and opt-in: `SelectVirtualizer` (requires `position="popper"`), grouped virtualizer `options` (the `grouped` prop, `VirtualGroup`, `group` slot) on `ListboxVirtualizer`, `ComboboxVirtualizer` and `SelectVirtualizer`. Without `grouped`, `options` is always flat. A function `estimateSize` on a grouped virtualizer receives the row index, header rows included. Object options need `text-content` (the option text for typeahead and filtering). Separately, the virtualizers register no label per option, and on long object lists a key `by` (`by="id"`) is expected: `by` only decides value equality, and a function `by` compares values one by one.
- `ComboboxInput` and `AutocompleteInput` emit `update:modelValue(text, details)` with `ComboboxInputChangeReason` / `AutocompleteInputChangeReason`: `'input-change' | 'input-clear' | 'clear-press' | 'escape-key' | 'item-press'`, plus `'none'`. `ComboboxInput` also emits a cancellable `beforeUpdate:modelValue`; `AutocompleteInput` has none. `ComboboxCancel` now also clears the `ComboboxInput` `v-model`. `FieldControl` emits `update:modelValue(value, details)` with `reason: 'none'` and the native `input` event, and no `beforeUpdate`.
- An uncontrolled `AutocompleteRoot` (no `v-model`) ignores `details.cancel()` in `beforeUpdate:modelValue`. A controlled one still keeps its text.
- These keep a single-argument `update:*` on purpose: `ListboxFilter` and `DropdownMenuFilter` (`modelValue`, the input text), `RovingFocusGroup` (`currentTabStopId`), `update:color` / `update:hex` on the color roots, `update:state` on `EditableRoot`, `update:validModelValue` on `RangeCalendarRoot`, `update:openComplete` on the roots with an `open` model (section 25), and `ProgressRoot` (section 22).
- `CarouselRoot` emits `beforeUpdate:modelValue` and `beforeUpdate:playing` (cancellable) and `update:modelValue(value, details)` / `update:playing(value, details)`. `CarouselChangeReason`: `'next-press' | 'prev-press' | 'indicator-press' | 'keyboard' | 'drag' | 'swipe' | 'wheel' | 'scroll' | 'autoplay' | 'auto-scroll' | 'missing'`. `CarouselPlayingChangeReason`: `'toggle-press' | 'interaction' | 'keyboard-focus' | 'reduced-motion' | 'end-reached'`. The slot's `scrollTo`, `scrollPrev`, `scrollNext`, `play` and `stop` report `'imperative-action'`. In a controlled carousel, a step back to the current index before the parent has written back an earlier step from the same tick still emits, because it undoes that pending step.

**How to find it.**
- `@update:model-value`, `@update:modelValue`, `onUpdate:modelValue` and `defineEmits` on `DropdownMenuCheckboxItem`, `DropdownMenuRadioGroup`, `ContextMenuCheckboxItem`, `ContextMenuRadioGroup`, `MenubarCheckboxItem` and `MenubarRadioGroup`, and tests that assert their emitted payloads.
- Explicit type annotations on `ListboxRoot` `update:modelValue` handlers.
- `useFilter(` calls and `ComboboxRoot` / `AutocompleteRoot` without a `filter` prop, in apps that set a non-English `ConfigProvider` locale.
- `ListboxVirtualizer`, `ComboboxVirtualizer`, `AutocompleteVirtualizer` and `SelectVirtualizer` usages whose `options` are `{ label, options }` groups.
- `beforeUpdate:modelValue` listeners on an `AutocompleteRoot` without `v-model` that call `details.cancel()`.
- Wrappers that re-declare `CarouselRootEmits` or its `update:modelValue` / `update:playing` tuples, and tests that assert their exact arguments.
- Wrappers that re-declare `ComboboxInputEmits`, `AutocompleteInputEmits` or `FieldControlEmits`, and tests that assert the exact `update:modelValue` arguments of `ComboboxInput`, `AutocompleteInput` or `FieldControl`.

**Rewrite rules.**
- Menu checkbox / radio listeners that only read the first argument: leave unchanged. Wrappers that re-declare the emit types: use `[value: boolean, details: ChangeEventDetails<MenuCheckboxItemChangeReason>]` and `[value: AcceptableValue, details: ChangeEventDetails<MenuRadioGroupChangeReason>]`, as in section 2.
- Tests expecting `update:modelValue` when the checked radio item is pressed again: assert that nothing was emitted.
- `ListboxRoot` handlers: no change; narrow the parameter type only if the type-check now asks for it.
- `useFilter` / default filtering under a non-English locale: leave unchanged unless a test or the developer relies on English matching. If one does: *ask* whether to pass a `filter` function or wrap the component in `<ConfigProvider locale="en">`.
- Do not add `SelectVirtualizer` or grouped `options` on your own; mention long `SelectContent` lists in the report as optional candidates for `SelectVirtualizer`.
- A virtualizer whose `options` are groups: add `grouped`.
- An uncontrolled `AutocompleteRoot` whose `beforeUpdate:modelValue` cancels: *ask* whether to bind `v-model` on it so the veto keeps working.
- `CarouselRoot` listeners that only read the first argument: leave unchanged. Wrappers that re-declare the emit types: use `[value: number, details: ChangeEventDetails<CarouselChangeReason>]` and `[value: boolean, details: ChangeEventDetails<CarouselPlayingChangeReason>]`; wrappers that use `useForwardPropsEmits` need no change. Tests that assert `toEqual([index])` on these emits: compare the first argument, or add `expect.objectContaining({ reason })`.
- Input text listeners that only read the first argument: leave unchanged. Tests that assert `toHaveBeenCalledWith(text)` on these parts: add `expect.anything()` (or `expect.objectContaining({ reason })`) for the second argument.

**Verify.** The type-check passes; menu checkbox items and radio groups still toggle with `v-model`; filtered lists match as before under the app's locale, or the developer confirmed the change.

### 30. Temporal instead of `@internationalized/date`

**What changed.**
- The date components (`Calendar`, `RangeCalendar`, `DateField`, `DateRangeField`, `DatePicker`, `DateRangePicker`, `TimeField`, `TimeRangeField`) take and emit [Temporal](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Temporal) values instead of `@internationalized/date` objects. Reka UI no longer depends on `@internationalized/date`.
- `DateValue` (exported from `reka-ui`) is `Temporal.PlainDate | Temporal.PlainDateTime | Temporal.ZonedDateTime`. `TimeValue` is `Temporal.PlainTime | Temporal.PlainDateTime | Temporal.ZonedDateTime`. Every `modelValue`, `placeholder`, `minValue`, `maxValue`, matcher argument, slot prop, context value and emitted value uses these types.
- Reka UI reads the global `Temporal` and bundles no polyfill. A date component that mounts without a global `Temporal` throws `[Reka UI] The date components need the Temporal API…` in development and `[Reka UI] Temporal is not defined…` in production.
- The types come from TypeScript 6's `esnext.temporal` lib. Projects need TypeScript 6 with `ESNext` (or `ESNext.Temporal`) in `lib`, or a polyfill's global types.
- `Temporal.PlainDate.year` is the arithmetic year. In calendars with eras the year a user reads is `eraYear`: Reiwa 6 has `year` 2024 and `eraYear` 6, and 1 BCE in `gregory` has `year` 0 and `eraYear` 1. `@internationalized/date`'s `year` was the year of the era. The year segment of the fields still shows and edits the year of the era.
- New values for Gregorian locales (the default placeholder, today) use the `iso8601` calendar instead of `gregory`. `calendarId` is `'iso8601'` and `era` is `undefined`. Non-Gregorian locales still get their calendar (`th-TH` → `buddhist`).
- `era` is a lower-case Temporal era code, and `undefined` for an `iso8601` value. Changed codes: `gregory` `AD` / `BC` → `ce` / `bce`; `roc` `minguo` / `before_minguo` → `roc` / `broc`; `buddhist` `BE` → `be`, `persian` `AP` → `ap`, `islamic-*` `AH` → `ah`, `hebrew` `AM` → `am`. Japanese era names (`reiwa`, `heisei`, …) are unchanged.
- The first day of the week comes from `Intl.Locale.prototype.getWeekInfo()`, with a CLDR table as fallback. A few regions differ from v2, for example `AE` now starts on Monday. `weekStartsOn` still overrides it.
- `reka-ui/date`: `isCalendarDateTime` is renamed `isPlainDateTime` (the old name is removed). `isWeekend`, `isPlainDate`, `isPlainTime`, `isDateValue`, `compareDateValues`, `compareDays`, `isSameDay`, `isSameMonth`, `isToday`, `today`, `getLocalTimeZone`, `toCalendar`, `toPlainDate`, `toPlainDateTime`, `toIsoString`, `startOfMonth`, `endOfMonth`, `startOfYear`, `endOfYear`, `startOfWeek`, `getDayOfWeek`, `getLocaleWeekStart`, `getFieldValue`, `setFields` and `cycleField` are new. `toDate(value, timeZone?)` keeps its signature.
- `useDateFormatter()` methods accept Temporal values (and still `Date`). A plain value is formatted from its own fields, a `ZonedDateTime` in its own zone and a non-ISO value in its calendar.
- Unchanged: hidden form input values and `data-value` attributes are ISO strings without a calendar annotation, as v2's `toString()` produced.

**How to find it.**
- `@internationalized/date` in imports, `package.json`, `optimizeDeps`, `ssr.noExternal`, auto-import presets and Vitest `deps`/`server.deps` config.
- Its names in code: `CalendarDate`, `CalendarDateTime`, `ZonedDateTime`, `Time`, `parseDate`, `parseDateTime`, `parseTime`, `parseZonedDateTime`, `parseAbsolute`, `parseAbsoluteToLocal`, `today(`, `now(`, `getLocalTimeZone(`, `fromDate(`, `toZoned(`, `toCalendarDate(`, `toCalendarDateTime(`, `toTime(`, `toCalendar(`, `isSameDay(`, `isSameMonth(`, `isEqualDay(`, `isToday(`, `isWeekend(`, `getDayOfWeek(`, `startOfMonth(`, `endOfMonth(`, `startOfWeek(`, `DateFormatter`, `createCalendar(`, and `new GregorianCalendar()` (or any other `*Calendar` class).
- Methods on date values: `.set(`, `.cycle(`, `.copy(`, `.compare(`, `.toDate(`, `.calendar.identifier`, `.timeZone`, `.offset`.
- `isCalendarDateTime` imported from `reka-ui/date`.
- `DateValue` imported from `@internationalized/date`.
- Code that reads `.year` or `.era` of a date value in a calendar with eras (`japanese`, `roc`, `gregory` BCE dates), comparisons of `.era` with a string (`'AD'`, `'BC'`, `'minguo'`, …), and `calendar.identifier === 'gregory'` checks.
- `<`, `>`, `===` or `==` between two date values, and `+date` / `Number(date)` / `date.valueOf()` (Temporal throws on `valueOf`).
- `tsconfig*.json` files: their `lib` setting and the `typescript` version in `package.json`.
- Test files and stories that build date values. Snapshots that print them.

**Rewrite rules.**

| `@internationalized/date` | Temporal |
| --- | --- |
| `import type { DateValue } from '@internationalized/date'` | `import type { DateValue } from 'reka-ui'` |
| `CalendarDate` / `CalendarDateTime` / `ZonedDateTime` / `Time` (types) | `Temporal.PlainDate` / `Temporal.PlainDateTime` / `Temporal.ZonedDateTime` / `Temporal.PlainTime` |
| `new CalendarDate(2024, 7, 10)` | `new Temporal.PlainDate(2024, 7, 10)` |
| `new CalendarDateTime(2024, 7, 10, 12, 30)` | `new Temporal.PlainDateTime(2024, 7, 10, 12, 30)` |
| `new Time(9, 30)` | `new Temporal.PlainTime(9, 30)` |
| `new ZonedDateTime(2024, 7, 10, 'America/New_York', offset, 12, 30)` | `Temporal.ZonedDateTime.from({ year: 2024, month: 7, day: 10, hour: 12, minute: 30, timeZone: 'America/New_York' })` |
| `new CalendarDate(new JapaneseCalendar(), 'reiwa', 6, 5, 1)` | `Temporal.PlainDate.from({ calendar: 'japanese', era: 'reiwa', eraYear: 6, month: 5, day: 1 })` |
| `new CalendarDate(new HebrewCalendar(), 5784, 7, 1)` | `Temporal.PlainDate.from({ calendar: 'hebrew', year: 5784, month: 7, day: 1 })` |
| `parseDate(s)` / `parseDateTime(s)` / `parseTime(s)` / `parseZonedDateTime(s)` | `Temporal.PlainDate.from(s)` / `Temporal.PlainDateTime.from(s)` / `Temporal.PlainTime.from(s)` / `Temporal.ZonedDateTime.from(s)` |
| `parseAbsolute(s, tz)` | `Temporal.Instant.from(s).toZonedDateTimeISO(tz)` |
| `parseAbsoluteToLocal(s)` | `Temporal.Instant.from(s).toZonedDateTimeISO(Temporal.Now.timeZoneId())` |
| `today(tz)` / `now(tz)` | `Temporal.Now.plainDateISO(tz)` / `Temporal.Now.zonedDateTimeISO(tz)` |
| `getLocalTimeZone()` | `Temporal.Now.timeZoneId()` |
| `fromDate(date, tz)` | `Temporal.Instant.fromEpochMilliseconds(date.getTime()).toZonedDateTimeISO(tz)` |
| `value.toDate(tz)` | `toDate(value, tz)` from `reka-ui/date` |
| `toZoned(value, tz)` | `value.toZonedDateTime(tz)` for a `PlainDate` (the start of that day) or a `PlainDateTime`; `value.withTimeZone(tz)` for a `ZonedDateTime` |
| `toCalendarDate(value)` | `toPlainDate(value)` from `reka-ui/date` (works on every `DateValue`; Temporal's `PlainDate` has no `toPlainDate()` method) |
| `toTime(value)` | `value.toPlainTime()` (`value` is a `PlainDateTime` or `ZonedDateTime`) |
| `toCalendarDateTime(date, time)` | `date.toPlainDateTime(time)` when `date` is a `PlainDate`; `toPlainDateTime(value)` from `reka-ui/date` when it may be any `DateValue` and there is no `time` |
| `toCalendar(value, new GregorianCalendar())` | `value.withCalendar('gregory')`, or `'iso8601'` for an unannotated ISO date |
| `value.calendar.identifier` | `value.calendarId` |
| `value.set({ month: 8 })` | `value.with({ month: 8 })` (in a calendar with eras, set `era` and `eraYear` instead of `year`) |
| `value.add(…)` / `value.subtract(…)` | unchanged |
| `value.cycle('month', 1)` | `cycleField(value, 'month', 1)` from `reka-ui/date` |
| `value.copy()` | `value` (Temporal values are immutable; share them) |
| `a.compare(b)` | `compareDateValues(a, b)` from `reka-ui/date`; or `Temporal.<Type>.compare(a, b)` with the type of both values (`Temporal.PlainDate.compare` ignores the time of a `PlainDateTime`). Both return `-1`, `0` or `1`, where v2 returned a difference: keep only sign tests (`< 0`, `> 0`, `=== 0`) |
| `isSameDay(a, b)` / `isSameMonth(a, b)` / `isEqualDay(a, b)` / `isToday(value, tz)` | `isSameDay` / `isSameMonth` / `isSameDay` / `isToday` from `reka-ui/date` |
| `startOfMonth` / `endOfMonth` / `startOfYear` / `endOfYear` / `startOfWeek(value, locale)` / `getDayOfWeek(value, locale)` | the functions of the same names in `reka-ui/date` |
| `isWeekend(value, locale)` | `isWeekend(value, locale)` from `reka-ui/date` |
| `value.timeZone` / `value.offset` | `value.timeZoneId` / `value.offsetNanoseconds / 1e6` |
| `value.toString()` | unchanged for ISO dates; `value.toString({ calendarName: 'never' })` (or `toIsoString(value)` from `reka-ui/date`) for the v2 string of a non-ISO date |
| `value instanceof CalendarDate` (or any other class) | `isPlainDate(value)` / `isPlainDateTime(value)` / `isZonedDateTime(value)` / `isPlainTime(value)` from `reka-ui/date` |
| `isCalendarDateTime(value)` from `reka-ui/date` | `isPlainDateTime(value)` (`isCalendarDateTime` is removed) |
| `new DateFormatter(locale, options).format(value.toDate(tz))` | `useDateFormatter(locale).custom(value, options)`, or `value.toLocaleString(locale, options)` |

- Install a Temporal polyfill if the project runs anywhere without native Temporal (most browsers today, Node.js before 26): add `temporal-polyfill-lite` to `dependencies` and load it first in the app entry (`main.ts`, a Nuxt client plugin, the test setup file):
  ```ts
  import { install } from 'temporal-polyfill-lite/shim'

  install(false)
  ```
  Use `temporal-polyfill-lite/calendars-full/shim` if the app uses a non-Gregorian calendar or a locale whose default calendar is not Gregorian (`th`, `fa`, `ar-SA`, …). *Ask* before adding it if the project already loads another Temporal polyfill (`temporal-polyfill`, `@js-temporal/polyfill`); keep that one instead.
- Server rendering: the polyfill must load on the server too (an SSR entry or a universal Nuxt plugin).
- TypeScript: on TypeScript 6, make sure every `tsconfig` that type-checks app code has `ESNext` (or `ESNext.Temporal`) in `lib`. A `tsconfig` extending `@vue/tsconfig/tsconfig.dom.json` inherits `lib: ["ES2022", "DOM", "DOM.Iterable"]`: set `lib` in it explicitly. With `skipLibCheck: true`, a missing Temporal lib gives no error, only `any` date types, so check that `DateValue` is not `any` (for example, `const x: DateValue = 42` must fail). On TypeScript 5, add `import 'temporal-polyfill-lite/types/global'` to a `.d.ts` file instead, or *ask* about upgrading TypeScript. Do not add both.
- Remove `@internationalized/date` from `package.json` once nothing imports it. Keep it if the app uses it for its own purposes and *ask* whether to migrate those uses.
- `.year` on a value in a calendar with eras: replace with `.eraYear` where the code wants the year as displayed, and keep `.year` where it does arithmetic. For a Gregorian/ISO date after year 0 they are equal.
- `calendar.identifier === 'gregory'` checks: also accept `'iso8601'`, the calendar new values use.
- `.era` compared with a v2 era code: use the new code from **What changed** (`'AD'` → `'ce'`, and for an `iso8601` value, which has no era, test `value.year > 0`). Text shown to users: `formatter.part(value, 'era')` instead of the code.
- `<`, `>` or `===` between date values: replace with `compareDateValues` / `equals`.
- `ref<CalendarDate>(…) as Ref<DateValue>` casts: write `ref<DateValue>(…)` or `shallowRef<DateValue>(…)`. Vue does not proxy Temporal values, so no `markRaw` or `.copy()` is needed.
- Templates cannot read the `Temporal` global (Vue only exposes an allow-list of globals), so a v2 binding such as `:min-value="new CalendarDate(2024, 1, 1)"` becomes a constant created in `<script setup>` and bound by name.
- Snapshots that print a date value: update them. Temporal values print as their ISO string.
- Out-of-range fields: `@internationalized/date` constructors clamped them silently (`new CalendarDate(2024, 0, 20)` became January 20), but Temporal constructors throw a `RangeError` (`new Temporal.PlainDate(2024, 0, 20)`). When a v2 constructor call can receive an out-of-range value (a month index from `Date#getMonth()`, a computed day, demo data), write the value the v2 code produced (`new Temporal.PlainDate(2024, 1, 20)`). `Temporal.PlainDate.from({ year, month, day }, { overflow: 'constrain' })` clamps fields that are too large (month 13 → 12, February 31 → 29), but a zero or negative month or day still throws, so fix those at the source. Arithmetic belongs in `add()` / `subtract()`, which carry into the next month or year (`date.add({ months: 1 })` for a v2 `month + 1`), not in constructor arguments. `with()` only replaces fields: `date.with({ month: date.month + 1 })` is not arithmetic and fails or clamps in December.
- Libraries, component kits and copy-paste registries (code other projects install): you cannot load the polyfill for your users. Declare `reka-ui@^3.0.0-alpha.1` while v3 is a prerelease (`^3` does not match prereleases) and `^3` once it is stable, say in the install instructions that the app must provide a global `Temporal` (with the polyfill and TypeScript notes above), and do not import a polyfill from a component file. *Ask* before adding the polyfill as a dependency of a published package.

**Verify.** The type-check passes with no `Cannot find name 'Temporal'` error. Nothing imports `@internationalized/date` (unless the developer chose to keep it). The app mounts in a browser without native Temporal, with no `[Reka UI] The date components need the Temporal API` error in the console. Each date component shows today's month and emits values of the type it was given. Tests pass after their setup file loads the polyfill.

### 31. Tabs select the first tab

**What changed.**
- A `TabsRoot` with no `default-value` that is uncontrolled (no `v-model`, or a `v-model` that has been `undefined` since mount) selects the first enabled `TabsTrigger` in document order after mount. In v2 no tab and no panel were shown. It also moves to the first enabled tab when the selected one is removed or becomes disabled, or when `default-value` matches no trigger. An explicit `default-value` that points at a disabled tab is kept. Controlled tabs (a defined `v-model` / `:model-value`) never change by themselves.
- These automatic selections emit `update:modelValue` (and `beforeUpdate:modelValue`) with the new `TabsChangeReason` values `'initial'`, `'missing'` and `'disabled'`.
- `default-value` and `model-value` accept `null`, which selects no tab.
- `activation-mode` defaults to `"manual"`. The arrow keys only move focus; Enter, Space or a click selects. A mouse press selects on `click` (on release over the tab), not on `mousedown`. `activation-mode="automatic"` keeps v2's behaviour (focus selects, so a press selects before release). A click without a press (`element.click()`) now selects in both modes.
- An inactive `TabsContent` renders no element. v2 kept an empty `<div role="tabpanel" hidden>` per inactive panel. A trigger's `aria-controls` is set only while its panel is rendered. `:unmount-on-hide="false"` still keeps every panel mounted with `hidden`.

**How to find it.**
- `TabsRoot` / `<Tabs.Root>` without `default-value` / `defaultValue`, and those with a `v-model` whose initial value is `undefined` (`ref()`, `ref<string>()`).
- Computed `default-value` bindings that pick the first visible tab by hand.
- `@update:model-value` / `@before-update:model-value` handlers on `TabsRoot`, especially ones that `switch` on `details.reason`, log analytics or navigate (for example, write the tab to the URL).
- `TabsRoot` / `<Tabs.Root>` without `activation-mode` / `activationMode`, and those with `activation-mode="manual"` (now the default).
- Tests that fire `mousedown` on a `TabsTrigger` (`trigger('mousedown')`, `fireEvent.mouseDown`) or move focus and expect the tab selected.
- CSS or code that relies on inactive panels being in the DOM: selectors such as `[role=tabpanel][hidden]`, `[data-state=unchecked]` / `data-[state=unchecked]:` on `TabsContent`, `querySelectorAll('[role=tabpanel]')` counts, or refs to an inactive panel's element. Also `[hidden]` workarounds such as `data-[state=inactive]:hidden` on `TabsContent`.

**Rewrite rules.**
- `TabsRoot` without a default where the project wants a tab shown: no rewrite.
- `TabsRoot` that relied on no tab being selected at first (a "pick a tab" placeholder, panels hidden until a click): add `:default-value="null"` (uncontrolled) or start the `v-model` at `null`. *Ask* if you cannot tell from the code whether the empty state is intended.
- A computed `default-value` that only picks the first visible or enabled tab: it can be removed; *ask* before removing it if it does more.
- A `switch` over `details.reason` on `TabsRoot`: add cases for `'initial'`, `'missing'` and `'disabled'`. A handler with side effects that should only follow user input (URL sync, analytics): skip those reasons, or *ask*.
- `TabsRoot` without `activation-mode`: leave it (manual is the new default) unless the project relies on arrow keys switching panels, for example a test or an inline comment that says so; then add `activation-mode="automatic"`. *Ask* if you cannot tell.
- `activation-mode="manual"`: it can be removed; it is the default.
- Tests that select a tab with `mousedown`: fire `click` instead (or `mousedown` then `click`). Tests that select a tab by focusing it or pressing arrow keys: add Enter, or set `activation-mode="automatic"` on that root.
- Code that reads an inactive panel's element, or CSS that styles inactive panels (other than hiding them): add `:unmount-on-hide="false"` to that `TabsRoot` if the element is needed, or *ask*. Workarounds that hide inactive panels (`data-[state=unchecked]:hidden`, `[data-state=inactive] { display: none }`) can be removed when the root keeps the default `unmount-on-hide`.

**Verify.** Each `TabsRoot` without a default shows its first enabled panel on load; each one that had `:default-value="null"` added shows none; only the active panel is in the DOM unless `unmount-on-hide` is `false`; the arrow keys select tabs only where `activation-mode="automatic"` is set; the type-check passes.

### 32. Select closes on Tab

**What changed.**
- Tab in an open `SelectContent` closes the select with `details.reason === 'focus-outside'` and moves focus to the next tabbable element after `SelectTrigger`. Shift+Tab closes it and focuses the trigger. The highlighted item is **not** selected. v2 swallowed Tab, so focus stayed in the open list.
- `SelectOpenChangeReason` gains `'focus-outside'`.

**How to find it.**
- `switch (details.reason)` over `SelectOpenChangeReason` without a default branch.
- Tests that press Tab inside an open select and expect it to stay open, or to select the highlighted item.

**Rewrite rules.**
- Exhaustive switches: add `'focus-outside'`.
- Tests expecting the content to stay open on Tab: expect it closed. For Tab, expect focus on the next tabbable element after `SelectTrigger`, or on the trigger when there is none (or it cannot take focus). For Shift+Tab, expect focus on the trigger. Leave tests unchanged where a `beforeUpdate:open` handler cancels the close: the select stays open. Do not add code that selects on Tab; if the developer wants that, *ask*.

**Verify.** The type-check passes; Tab out of an open select lands on the next field.

### 33. NumberField updates while typing

**What changed.**
- `NumberFieldRoot` emits `update:modelValue` (and `beforeUpdate:modelValue`) on each keystroke whose text parses to a value different from the current one, with `details.reason` `'input-change'`, and `undefined` with `'input-clear'` when the input is emptied. v2 emitted only on blur or Enter. The value is the one blur would commit: clamped to `min`/`max` unless `allowInvalid`, and snapped to `step` only when `stepSnapping` is on (the default); the displayed text is formatted on blur, Enter, or a step (arrow keys, wheel, buttons).
- New `valueCommit(value)` event: blur or Enter after typing, release of an increment/decrement press (once per hold), and together with `update:modelValue` for keyboard and wheel steps. `useNumberField()` takes `onValueCommit` and returns `commitValue()`.
- `NumberFieldChangeReason` gains `'input-change' | 'input-clear'`.

**How to find it.**
- `@update:model-value` / `@update:modelValue` / `onUpdate:modelValue` / `watch` on a `NumberFieldRoot` `v-model` that triggers side effects: network requests, saving, analytics, toasts, undo history.
- `switch (details.reason)` on `NumberFieldChangeReason` without a default branch.
- Tests that type into a `NumberFieldInput` and assert how many times `update:modelValue` fired, or that it did not fire before blur.

**Rewrite rules.**
- A listener that only mirrors the value into state: leave unchanged.
- A listener with a side effect that should run once per edit: move it to `@value-commit`. If unsure, *ask*.
- `valueCommit` reports only user edits. A `watch` whose side effect must also run when the app sets the value itself: keep that path (keep the watcher, or run the side effect where the app assigns the value). If unsure, *ask*.
- A side effect that must run on each step of a held increment/decrement button: keep it on `update:modelValue`, which fires on every repeat; `valueCommit` fires once on release.
- Exhaustive switches over `NumberFieldChangeReason`: add the two new reasons.
- Tests: expect one `update:modelValue` per keystroke that changes the parsed value (none for `12.` after `12`), or assert on `valueCommit` instead.

**Verify.** The type-check passes; typing in a number field updates bound state live; side effects moved to `valueCommit` still run once per edit.

### 34. ComboboxCancel clears the value

**What changed.**
- `reset-model-value-on-clear` on `ComboboxRoot` defaults to `true` (v2: `false`), so `ComboboxCancel` clears the selected value as well as the input text: it emits `update:modelValue` with `null` (`[]` with `multiple`) and `details.reason === 'clear-press'`, then empties the input. v2 only emptied the input and kept the selection.
- `useComboboxRoot()` defaults `resetModelValueOnClear` to `true` too.
- `AutocompleteRoot` and `AutocompleteCancel` are unchanged: an autocomplete's value is its input text, which Cancel already cleared.
- `ComboboxCancel` and `AutocompleteCancel` do nothing while the root is `disabled` (v2 still emptied the input) and render `disabled` / `aria-disabled`. No rewrite needed.

**How to find it.**
- Every `ComboboxRoot` with a `ComboboxCancel` inside it (also `Combobox.Root` / `Combobox.Cancel` in the namespaced import, and `reka-combobox-root` / `reka-combobox-cancel` custom elements). Note whether the root sets `reset-model-value-on-clear`, `:reset-model-value-on-clear` or `resetModelValueOnClear`.
- `useComboboxRoot(` calls, and whether they pass `resetModelValueOnClear`.
- Tests that press a `ComboboxCancel` and expect the selected value to stay, or expect no `update:modelValue` from the root.

**Rewrite rules.**
- A root that already sets `reset-model-value-on-clear` (bare, or bound to `true`): remove the attribute; it is the default.
- A root that binds it to `false` or to a variable: leave unchanged.
- A root with a `ComboboxCancel` and without the prop: add `:reset-model-value-on-clear="false"` when the code relies on the selection surviving the press, for example a label or comment that says the button only clears the search, a test that expects the value to stay, or a model typed so it cannot hold `null` / `[]`. Leave it unchanged when the button is labelled or documented as clearing the selection. *Ask* if you cannot tell.
- `useComboboxRoot()` calls without `resetModelValueOnClear` whose cancel surface must keep the value: pass `resetModelValueOnClear: false`. *Ask* if you cannot tell.
- Tests that expect the value to stay after Cancel on a root you left on the default: expect `null` (or `[]`) and a `'clear-press'` reason instead.

**Verify.** The type-check passes; Cancel on each root you left on the default clears the selection and the input; Cancel on each root with `:reset-model-value-on-clear="false"` clears only the input.

### 35. `strictTemplates` support

**What changed.**
- Component props types include, type-only (no runtime props; they still fall through), exactly: every `aria-*` attribute; `class`, `style`, `id`, `role`, `tabindex`, `title`, `lang`, `hidden`, `inert`, `draggable`, `spellcheck`, `autofocus`, `contenteditable`, `accesskey`, `enterkeyhint`, `inputmode`, `nonce`, `slot`, `part`; and the listeners `onClick`, `onDblclick`, `onContextmenu`, `onKeydown`, `onKeyup`, `onFocus`, `onBlur`, `onFocusin`, `onFocusout`, `onPointerdown`, `onPointerup`, `onPointermove`, `onPointerenter`, `onPointerleave`, `onMouseenter`, `onMouseleave`, `onMousedown`, `onMouseup`, `onTouchstart`, `onTouchend`, `onWheel`, `onScroll`, `onCopy`, `onPaste`, `onAnimationend`, `onTransitionend`. `strictTemplates`, `checkUnknownProps` and `checkUnknownEvents` accept them on every component that renders an element. Components that render no element of their own (`ConfigProvider`, the providers, `*Portal`, and roots such as `DialogRoot`, `PopoverRoot`, `TooltipRoot` or `HoverCardRoot`) do not type them, since there is no element to receive them.
- A component's own prop of the same name keeps its type; an emit keeps its payload.
- New exported type `PrimitiveHTMLAttributes`: the set above.

**How to find it.**
- `vueCompilerOptions` with `strictTemplates`, `checkUnknownProps` or `checkUnknownEvents`, and the type errors they reported on Reka components.
- `// @ts-expect-error`, `<!-- @vue-expect-error -->`, `as any` casts or similar that silenced unknown-attribute or unknown-event errors on Reka components.
- `ref()` / `reactive()` holding a type that extends a Reka props type together with VNodes or components.

**Rewrite rules.**
- Remove casts and expect-error comments that only silenced an attribute or listener from the set above, on a component that renders an element. Leave the ones on renderless components.
- Keep them for anything outside it: other DOM listeners (`@input`, `@drag`, …) and element-specific attributes (`href`, `alt`, `type`, `name`, …). Do not add types for them. If the developer wants them gone, *ask* whether to set `checkUnknownEvents: false` / `checkUnknownProps: false`, or to move them to their own element with `as-child` or a wrapper.
- `data-*` errors on components: add `"dataAttributes": ["data-*"]` to `vueCompilerOptions`; `vue-tsc` checks camelized `data-*` names, which no props type can declare.
- Wrapper code reading `props.class`, `props.id` or another attribute that neither the wrapper nor the Reka props type it builds on declares as a prop (`CheckboxRootProps` declares `id`, for example): read it from `useAttrs()` instead, since it is never a runtime prop. Check the Reka component's documented props first; if unsure, *ask*.
- A "Type instantiation is excessively deep" error on a `ref<T>(…)` whose `T` holds Reka props and VNodes: when the state never holds a ref, neither in the initial value (an object literal such as `{ toasts: [] }`) nor in anything assigned into it later, annotate the variable instead (`const state: Ref<T> = ref(initial)`). Otherwise *ask*.

**Verify.** The type-check passes with the removed casts; the rendered attributes are unchanged.

### 36. Form reset restores Reka UI controls

**What changed.**
- A native form reset (`<button type="reset">`, `<input type="reset">`, `form.reset()`) puts the Reka UI form controls listed below back to its `defaultValue`, or to its empty value without one. v2 left the value, the display and the submitted data unchanged; inside a `FormRoot` it only cleared each `FieldRoot`'s touched, dirty and validation state.
- Affected roots: `CheckboxRoot`, `CheckboxGroupRoot`, `SwitchRoot`, `RadioGroupRoot`, `Toggle`, `ToggleGroupRoot`, `SliderRoot`, `NumberFieldRoot`, `PinInputRoot`, `TagsInputRoot`, `SelectRoot`, `ComboboxRoot`, `AutocompleteRoot`, `ListboxRoot`, `EditableRoot`, `DateFieldRoot`, `TimeFieldRoot`, `DateRangeFieldRoot`, `TimeRangeFieldRoot`, `DatePickerRoot`, `DateRangePickerRoot`, `ColorFieldRoot`, `ColorAreaRoot`, `ColorSliderRoot`, `ColorSwatchPickerRoot`, `SliderAreaRoot`. They reset with or without a `name`, and while disabled.
- A controlled root (`v-model` / `modelValue`) emits `update:modelValue` with its `defaultValue`, or with its empty value when it has none: the value an uncontrolled root starts with, for example `false` for `SwitchRoot`, `[]` for `CheckboxGroupRoot` and `undefined` for `RadioGroupRoot`.
- The change has `details.reason === 'none'` and `details.event.type === 'reset'`. `beforeUpdate:modelValue` can cancel it. Nothing is emitted when the value already equals the default.
- A `FieldRoot` clears its state on a reset in a plain `<form>` too. A prevented `reset` event (`preventDefault()`) keeps the values and the `FieldRoot` state; in v2 a `FormRoot` cleared the field state anyway.
- `useForm().reset()` resets the form natively and follows the same rules. In a `FormRoot` rendered as another element it only clears the fields' state. A custom control built with `useFieldControl()` is not reset for the app.

**How to find it.**
- Reset triggers: `grep -rnE "type=\"reset\"|\.reset\(\)|@reset|onReset" --include='*.vue' --include='*.ts' --include='*.tsx' src`.
- For each one, the Reka UI roots listed above inside the same `<form>` or `FormRoot`.
- Hand-written workarounds that restored Reka UI values after a reset (a `@reset` handler that assigns the bound refs).
- Custom controls built with `useFieldControl(` that keep their own value and sit in a form that can be reset.

**Rewrite rules.**
- An uncontrolled root (`default-value`, no `v-model`): no rewrite.
- A controlled root in a form that can be reset, without `default-value`: *ask* which value a reset should restore, then add `default-value` (or `:default-value`) with it. Without it the bound state receives the empty value.
- A controlled root whose bound type cannot hold the empty value the reset emits (for example `ref<string>` on a `RadioGroupRoot`): add `default-value`, or widen the type.
- A root that must keep its value through a reset (for example a view toggle that lives inside a `<form>`): add `@before-update:model-value="(value, details) => details.event?.type === 'reset' && details.cancel()"`, or move it out of the form. *Ask* if you cannot tell whether it is form data.
- A `@reset` handler that only re-assigns the default values of Reka UI controls: remove those assignments once each root has the matching `default-value`. Keep the rest of the handler.
- A custom control that keeps its own value: add a `reset` listener on its form that puts the value back (`element.closest('form')?.addEventListener('reset', ...)` in `onMounted`), unless the value lives in a native element inside it, which the browser resets.
- Tests that expect a Reka UI control to keep its value after a reset: expect the default instead.

**Verify.** The type-check passes; in each form with a reset trigger, change every affected Reka UI control, reset, and each one shows and submits its default; a control you gave a cancelling `beforeUpdate:modelValue` keeps its value.

### 37. Pagination keeps the page within the page count

**What changed.**
- `clampPage` on `PaginationRoot` defaults to `true` (v2: `false`). When `total` or `itemsPerPage` drops below the current page, the root moves the page to the last page and emits `update:page` (`'imperative-action'`); a page out of range at mount is moved too, and a `total` of `0` resets the page to `1`. v2 kept the page and only kept navigation in range.
- `usePagination()` defaults `clampPage` to `true` too.

**How to find it.**
- Every `PaginationRoot` (also `Pagination.Root` and `reka-pagination-root`) and `usePagination(` call. Note whether it sets `clamp-page`, `:clamp-page` or `clampPage`.
- Where `total` comes from: a request whose `total` is `0` or `undefined` while it loads, or a page read from the URL before the data arrives.

**Rewrite rules.**
- A root that already sets `clamp-page` (bare, or bound to `true`): remove the attribute; it is the default.
- A root that binds it to `false` or to a variable: leave unchanged.
- A root without the prop whose `total` can drop to `0` (or shrink) while data loads and whose page must survive that: add `:clamp-page="false"`, or keep the previous `total` while loading. *Ask* if you cannot tell.
- Tests that shrink `total` and expect the page to stay past the last page: expect the last page and an `update:page` emit instead, or pass `clampPage: false`.

**Verify.** The type-check passes; shrinking `total` below the current page moves each default root to the last page; a root with `:clamp-page="false"` keeps its page.

### 38. NavigationMenu viewport avoids clipping ancestors

**What changed.**
- `avoidClipping` on `NavigationMenuViewport` defaults to `true` (v2: `false`): the viewport is kept inside its clipping ancestors (an `overflow` other than `visible`, or paint containment), and inside the document when there is none.
- `--reka-navigation-menu-viewport-left` and `--reka-navigation-menu-viewport-top` are measured from the viewport's containing block, not the root. When the root is that block, they differ by the root's border.
- `useNavigationMenuViewport()` defaults `avoidClipping` to `true` too.

**How to find it.**
- Every `NavigationMenuViewport` (also `NavigationMenu.Viewport` and `reka-navigation-menu-viewport`) and `useNavigationMenuViewport(` call. Note whether it sets `avoid-clipping`, `:avoid-clipping` or `avoidClipping`.
- Styles that use `--reka-navigation-menu-viewport-left` / `-top` with a hand-tuned offset (for example a `calc(... - 1px)` for the root's border), and roots with a border.

**Rewrite rules.**
- A viewport that already sets `avoid-clipping` (bare, or bound to `true`): remove the attribute; it is the default.
- A viewport that binds it to `false` or to a variable: leave unchanged.
- A viewport without the prop whose styles compensate for the root's border or otherwise depend on root-relative variables: add `:avoid-clipping="false"`, or remove the compensation. *Ask* if you cannot tell.
- A viewport inside a clipping container that relied on overflowing it (the container is meant to be scrolled or the overflow is intended): add `:avoid-clipping="false"`. *Ask* if you cannot tell.

**Verify.** The type-check passes; each menu's viewport opens under its trigger and, inside a clipping container, stays within it.

### 39. A required PinInput needs every input

**What changed.**
- `requireComplete` on `PinInputRoot` defaults to `true` (v2: `false`). A `required` PinInput is invalid until every mounted input has a value: the form does not submit and the hidden input's `validationMessage` is `Please fill in every PIN field.` (the new `pinInputIncomplete` translation key). v2 accepted any nonempty PIN.
- A PinInput without `required` is unchanged.

**How to find it.**
- Every `PinInputRoot` (also `PinInput.Root` and `reka-pin-input-root`) with `required`, or inside a required `FieldRoot`. Note whether it sets `require-complete`, `:require-complete` or `requireComplete`.
- Code that accepts a variable-length PIN: fewer characters than inputs, a length check such as `code.length >= 4`, or a `complete` handler that is not the only submit path.

**Rewrite rules.**
- A root that already sets `require-complete` (bare, or bound to `true`): remove the attribute; it is the default.
- A root that binds it to `false` or to a variable: leave unchanged.
- A required root that must accept a PIN shorter than its number of inputs: add `:require-complete="false"`. *Ask* if you cannot tell whether the PIN has a fixed length.
- A `ConfigProvider` `translations` object for a non-English app: add `pinInputIncomplete` when the app has required PinInputs.
- Tests that submit a partly filled required PinInput and expect it to submit: fill every input, or pass `requireComplete: false`.

**Verify.** The type-check passes; a required PIN with an empty input blocks submission on each default root; a root with `:require-complete="false"` submits a partial PIN.

### 40. Listbox keeps focus when its value changes

**What changed.**
- `keepFocusOnValueChange` on `ListboxRoot` defaults to `true` (v2: `false`). A `modelValue` set from code while focus is outside the listbox highlights the item and makes it the tab stop, without focusing it or scrolling the page to it. v2 focused the item and called `scrollIntoView`.
- With focus inside the listbox, and for clicks, keyboard navigation and typeahead, nothing changed.
- `useListboxRoot()` defaults `keepFocusOnValueChange` to `true` too. `ColorSwatchPickerRoot` gains the same prop with the same default. `ComboboxRoot`, `AutocompleteRoot` and `useComboboxRoot()` are unchanged.
- `useListboxRoot()` keeps focus only when its `element` option is passed. Without it, a programmatic change still moves focus as in v2.

**How to find it.**
- Every `ListboxRoot` (also `Listbox.Root` and `reka-listbox-root`), `ColorSwatchPickerRoot` (also `ColorSwatchPicker.Root` and `reka-color-swatch-picker-root`) and `useListboxRoot(` call. Note whether it sets `keep-focus-on-value-change`, `:keep-focus-on-value-change` or `keepFocusOnValueChange`.
- Code that assigns a listbox's bound value and then relies on focus being on the selected option (keyboard handling right after, a test asserting `document.activeElement`, a `focusin` handler on the listbox).

**Rewrite rules.**
- A root that already sets `keep-focus-on-value-change` (bare, or bound to `true`): remove the attribute; it is the default.
- A root that binds it to `false` or to a variable: leave unchanged.
- A root without the prop whose code relies on a programmatic value change moving focus or scrolling to the item: add `:keep-focus-on-value-change="false"`. *Ask* if you cannot tell.
- A `useListboxRoot(` call without `element` keeps the v2 focus move; pass `element` to get the new default.
- Tests that set the value from code with focus outside and expect the item to be focused: expect focus to stay, or pass `keepFocusOnValueChange: false`.

**Verify.** The type-check passes; setting the value from code while typing in another input keeps focus in that input for each default root.

### 41. Disabled controls in an invalid Field

**What changed.**
- Inside an invalid `FieldRoot`, a disabled `CheckboxRoot` and the `SelectTrigger` of a disabled `SelectRoot` (or a disabled trigger) no longer render `aria-invalid="true"`, as other disabled controls already did. v2 marked them invalid.
- `data-invalid` still describes the field's state on both. An `aria-invalid` passed by the app still wins.

**How to find it.**
- `CheckboxRoot` and `SelectRoot` / `SelectTrigger` inside a `FieldRoot` that can be disabled, together with CSS selectors (`[aria-invalid]`, `aria-invalid:` variants) and tests that read `aria-invalid` on them.

**Rewrite rules.**
- A style keyed on `[aria-invalid="true"]` that must still apply while the control is disabled: keep that selector and add the same control selector with `[data-invalid]:not([aria-invalid])` next to it, for example `.checkbox[aria-invalid="true"], .checkbox[data-invalid]:not([aria-invalid])`. Scope it to the control: a bare `[data-invalid]` also matches the invalid `FieldRoot`. The `:not([aria-invalid])` lets an `aria-invalid` the app sets itself (`"true"` or `"false"`) still decide.
- A test that expects `aria-invalid="true"` on a disabled checkbox or select trigger that does not set `aria-invalid` itself: expect it to be absent, or assert `data-invalid`.
- Everything else: leave unchanged.

**Verify.** The type-check and tests pass; a disabled checkbox or select trigger in an invalid field keeps `data-invalid`, and has no `aria-invalid` unless the app sets one.

### Report

When you are done, give the developer:

1. The list of files you changed, grouped by the section above that required the change.
2. Every `active` / `inactive` selector, every open or closed selector you could not attribute to a popup trigger or its content, every `require()`, every hand-built month or year switcher, every color model kept as a hex string, every gradient helper call, every prop read off a part ref, every other `--scrollbar-width` use, every overlay-less modal dialog, every combobox whose app code depends on focus returning to the trigger on close with the input outside the content from section 16, every form-input context assignment from section 17, every TagsInput / Editable handler from section 18, every app reliance on a re-press emit from section 19, every date or time field under a non-Gregorian `ConfigProvider` locale and every `TimeFieldRoot` placeholder handler from section 20, every count of duplicated tree selection entries or `goToStep` onto a disabled step from section 21, every Splitter handler that ignores keyboard collapses, cancelled structural layout change or `v-model:layout` suggestion from section 22, every `NavigationMenuContent` double-emit compensation or focus-only `interactOutside` handler from section 23, every alias to a copy without per-component entry points from section 24, every transition on a part, hover-only transition and hand-written unmount delay from section 25, every shadow-root teleport target, document stylesheet for portalled content or shadow DOM workaround from section 27, every drawer `update:open` handler that does more than cancel, hand-written tree selection workaround or select flag without `multiple` from section 28, and every cancelling `beforeUpdate:modelValue` on an uncontrolled `AutocompleteRoot` from section 29, every kept `@internationalized/date` use, existing Temporal polyfill or TypeScript 5 project from section 30, every `TabsRoot` whose empty initial state you could not confirm, every `TabsRoot` whose reliance on automatic activation you could not confirm, every read of an inactive `TabsContent` element from section 31, and every `ComboboxRoot` or `useComboboxRoot()` call from section 34 whose Cancel behavior you could not confirm, every cast kept for an attribute or listener outside the typed set from section 35, and every `PaginationRoot`, `NavigationMenuViewport`, `PinInputRoot` or `ListboxRoot` from sections 37 to 40 whose reliance on the v2 default you could not confirm, that you left unchanged because the rule said to ask, with file and line.
3. The result of the type-check, lint and test commands, compared with the baseline you recorded at the start.
