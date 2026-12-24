# `reka-ui/vapor` (experimental)

The Vapor entry is the unchanged `src/` SFCs compiled a second time, in Vue Vapor mode, by
`vite build -c vapor/vite.config.mjs`. That step is part of `pnpm --filter reka-ui build`, so a `src/`
change can fail the main build. This page covers what to do when it does.

- `plugins.mjs`: the module overrides and the build transforms
- `src/`: the Vapor versions of `Primitive`, `Presence`, `Collection` and a few composables, plus
  `shared/internals.ts`, the only file that touches Vue internals
- `tests/`: the Vitest browser suite (`pnpm test:vapor`)
- `transform-expectations.json`: what each transform rewrote, per file

## When the Vapor build fails after a `src/` change

Every error starts with `[reka-vapor]` and names the file and the transform.

**"rewrote src/ differently than vapor/transform-expectations.json records"**

The build counts what each transform rewrote, per file, and compares the counts with
`transform-expectations.json`. Each line names the file, the transform and the two counts.

- If your change explains the difference, regenerate the file and commit it with your change:
  ```bash
  pnpm --filter reka-ui vapor:expectations
  ```
  For example, you added an `asChild` Primitive to a template, added a component to a family the Vapor
  entry exports, or removed a `v-show`.
- If a count dropped although the code still needs the rewrite, the transform no longer recognises the
  new source. Fix the transform in `plugins.mjs`, not the expectations. For example, a component still
  imports `defineAsyncComponent`, but the async-component count for it is now 0.

**"dist/vapor would import VDOM-only Vue APIs"**

A module in the Vapor output imports something like `h`, `cloneVNode`, `defineAsyncComponent` or
`getCurrentInstance` from `vue`, which cannot work in a Vapor app. Either a transform missed it, or a
new `.ts` module renders VNodes and needs a Vapor version in `MODULE_OVERRIDES`.

**"the patch for … no longer applies"**

`PATCHES` in `plugins.mjs` edits a few files by text. Update the patch to the new source of that file. If the
edit is a branch rather than a template rewrite, move it into `src/` behind `IS_VAPOR` instead (see
below).

**"MODULE_OVERRIDES … no longer exists"**

A module that has a Vapor version was moved or renamed. Point the override at its new path.

**"src claims '…': add it to REFERENCED_KEYS"** (`pnpm test:vapor:node`)

A part in `src/` calls `claimReferencedId` with a new context key. The Vapor version
(`vapor/src/shared/useReferencedId.ts`) prepares those keys when the context is provided, so add the
key to `REFERENCED_KEYS` there.

**Other `renderAsToPrimitive`, `presenceRootAttrs`, `vShowOnComponents` or `exposeElementPlugin` errors**

The message says what the transform could not handle and how to fix the template by hand.

## Vapor-only code in `src/`

The build defines `__VAPOR__`: `true` in the Vapor build (`vapor/vite.config.mjs`,
`vitest.vapor.config.ts`), `false` in the main build and the jsdom and browser test configs. A module
that needs a Vapor-only branch declares it once, at module level, and branches on it:

```ts
// `true` only in the `reka-ui/vapor` build (see vapor/README.md)
const IS_VAPOR = !!(typeof __VAPOR__ === 'boolean' && __VAPOR__)
```

- `typeof` keeps `src/` working when it is compiled without the define (`false` then).
- Module-local, not imported from a shared file: the main build folds a constant only within its
  own module, so an imported flag would ship both branches. With the local constant the main
  `dist/` is byte-for-byte what it would be without the branch.
- `!!(…)` rather than a bare `&&`, so that an SFC template can read it: the SFC compiler treats a
  `&&` constant as a possible ref and wraps it in `unref()`, which the build cannot fold.

Prefer this to a new `PATCHES` entry. `Tabs/utils.ts`, `shared/usePartId.ts`, `shared/formReset.ts` and
`Combobox/ComboboxContentImpl.vue` use it. The remaining `PATCHES` entries are rewrites a branch can't
express:

- `shared/createContext.ts`: `provide` goes through `prepareReferencedIds` from
  `vapor/src/shared/useReferencedId.ts`, which `src/` cannot import. Registering it from
  `vapor/src/shared/internals.ts` instead closes an import cycle (`internals` → `useReferencedId` →
  `Primitive` → `internals`) that fails at load.
- `ScrollArea/ScrollAreaVirtualizer.vue`, `Tree/TreeVirtualizer.vue`, `Listbox/useListVirtualizer.ts`
  and `Listbox/ListboxVirtualizer.vue`: the template renders each row by cloning the slot VNode, which
  Vapor cannot do, so the Vapor build renders an `asChild` `Primitive` per row instead.
  For the same reason a Shift range can only leave out the disabled options of a disabled group and those
  that are rendered: without a slot VNode, the `disabled` of an option outside the view is unknown.

## Checking a change

```bash
pnpm --filter reka-ui test:vapor                     # the suite, compiled from src/
VAPOR_PARITY=vdom pnpm --filter reka-ui test:vapor   # the same tests against the VDOM components
pnpm --filter reka-ui build && pnpm --filter reka-ui test:vapor:dist   # against the built dist/vapor
pnpm --filter reka-ui build && pnpm --filter reka-ui test:vapor:interop   # popup portals of the built reka-ui entry in a Vapor app (vaporInteropPlugin)
```

A family is exported from `vapor/src/index.ts` only once its tests pass.
