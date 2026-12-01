import type { InjectionKey, VNode } from 'vue'
import { getCurrentInstance, inject, provide } from 'vue'

// `true` only in the `reka-ui/vapor` build (see vapor/README.md)
const IS_VAPOR = !!(typeof __VAPOR__ === 'boolean' && __VAPOR__)

/** Called with the native `reset` event of the form the element is associated with. */
export type FormResetHandler = (event: Event) => void

// One entry per mounted control (or `FieldRoot`), keyed by its element, so
// nothing is unregistered: the entry goes with the element.
const controls = new WeakMap<Element, FormResetHandler>()
const fields = new WeakMap<Element, FormResetHandler>()
const listening = new WeakSet<EventTarget>()
const handled = new WeakSet<Event>()

/**
 * Whether `element` is reset with `form`: a descendant belongs to it unless
 * its own `form` attribute points elsewhere, as for a native control.
 */
function isResetWith(element: Element, form: HTMLFormElement) {
  return !element.hasAttribute('form') || (element as HTMLButtonElement).form === form
}

function collect(parent: Element, form: HTMLFormElement, handlers: FormResetHandler[]) {
  for (let element = parent.firstElementChild; element; element = element.nextElementSibling) {
    const field = fields.get(element)
    if (field)
      handlers.push(field)
    const control = controls.get(element)
    if (!control) {
      collect(element, form, handlers)
    }
    // A control owns what is composed inside it (the checkboxes of a group,
    // the field of a picker), so its subtree is not searched.
    else if (isResetWith(element, form)) {
      handlers.push(control)
    }
  }
}

/**
 * The one `reset` listener of a document (or shadow root). It runs where the
 * event stops bubbling, so a `preventDefault()` anywhere on the way is seen,
 * and before the browser resets the native controls.
 */
function handleFormReset(event: Event) {
  const form = event.target as HTMLFormElement | null
  if (event.defaultPrevented || handled.has(event) || form?.localName !== 'form')
    return
  handled.add(event)

  // Collected first: a handler may emit to code that changes the tree.
  const handlers: FormResetHandler[] = []
  collect(form, form, handlers)
  // Controls associated by `form="id"` from outside the form.
  for (const element of Array.from(form.elements)) {
    const control = !form.contains(element) && controls.get(element)
    if (control)
      handlers.push(control)
  }
  for (const handler of handlers)
    handler(event)
}

function listen(target: EventTarget | null | undefined) {
  if (!target || listening.has(target))
    return
  listening.add(target)
  target.addEventListener('reset', handleFormReset)
}

function bind(element: Element | null | undefined, handler: FormResetHandler, registry: WeakMap<Element, FormResetHandler>) {
  if (element?.nodeType !== 1)
    return
  registry.set(element, handler)
  // `reset` does not cross a shadow root, and never reaches the window from a
  // tree that is not in the document.
  listen(element.ownerDocument.defaultView)
  const root = element.getRootNode()
  if (root !== element.ownerDocument)
    listen(root)
}

/**
 * Binds an element to the native reset of the form it belongs to: `handler`
 * runs when that form is reset and the `reset` event was not prevented. One
 * delegated listener per document serves every bound element, and nothing
 * runs on the server.
 *
 * Returns the `onVnodeMounted` hook for the element (`@vue:mounted`), or
 * `undefined` for a falsy handler. A vnode hook rather than a directive:
 * `withDirectives` builds the component's expose proxy, some 0.4 KB a control.
 *
 * - A control (the default): controls rendered inside its element are left to it.
 * - `field`: a wrapper whose own state resets with the form (`FieldRoot`); the
 *   controls inside it are still reset.
 * @internal
 */
export function formResetBinder(handler: FormResetHandler | null | undefined, field = false): ((vnode: VNode) => void) | undefined {
  // Vapor calls a component's `@vue:mounted` hook without a vnode; `Primitive` calls it again
  // with its element (see vapor/src/Primitive.ts), so the call that has none is skipped
  return handler ? vnode => (!IS_VAPOR || vnode) && bind(vnodeElement(vnode), handler, field ? fields : controls) : undefined
}

/**
 * The element a part renders. An `asChild` part with a hidden input renders a
 * fragment (its child, then the input), whose `el` is the opening text anchor:
 * its element is the first one in the fragment, the child the attrs land on.
 */
function vnodeElement(vnode: VNode): Element | null {
  let node = vnode.el as Node | null
  if (node?.nodeType === 1)
    return node as Element
  // Only a fragment has an end anchor; anything else (a comment, a text) is
  // not an element, and what follows it belongs to someone else.
  const end = vnode.component ? vnode.component.subTree.anchor : vnode.anchor
  if (!end)
    return null
  while (node && node !== end && node.nodeType !== 1)
    node = node.nextSibling
  return node && node !== end ? node as Element : null
}

/**
 * Binds `element` as a control (see `formResetBinder`), for a part that
 * already follows its element in an effect. Does nothing without either.
 * @internal
 */
export function bindFormReset(element: Element | null | undefined, handler: FormResetHandler | null | undefined) {
  if (handler)
    bind(element, handler, controls)
}

const FORM_RESET_OWNER: InjectionKey<FormResetHandler> = Symbol('FormResetOwner')

/**
 * Makes this component's handler the one a control it renders as its own
 * element binds (the date field of a picker, the slider of a color slider):
 * that control is driven by this component, which holds the default value.
 * @internal
 */
export function provideFormResetOwner(handler: FormResetHandler) {
  provide(FORM_RESET_OWNER, handler)
}

/** The handler of the component this control is the element of, if any. @internal */
export function injectFormResetOwner(): FormResetHandler | undefined {
  return inject(FORM_RESET_OWNER, undefined)
}

/**
 * `injectFormResetOwner` for a control a component renders as its own root
 * (the slider of a color slider, the listbox of a swatch picker): only the
 * parent's handler counts, so a control placed in another owner's slot (a
 * listbox inside a `SelectRoot`) keeps its own reset.
 * @internal
 */
export function injectParentFormResetOwner(): FormResetHandler | undefined {
  const instance = getCurrentInstance()
  const parent = instance?.parent as { provides?: Record<symbol, unknown> } | null | undefined
  // The parent rendered this control itself only when its render made the
  // vnode: slot content is made by the render of the component that wrote it.
  if (!parent || (instance!.vnode as { ctx?: unknown }).ctx !== parent)
    return undefined
  const provides = parent.provides
  return provides && Object.hasOwn(provides, FORM_RESET_OWNER)
    ? provides[FORM_RESET_OWNER as symbol] as FormResetHandler
    : undefined
}

const FORM_RESET_DEFAULT: InjectionKey<unknown> = Symbol('FormResetDefault')

/**
 * Hands a root's `defaultValue` to the part that renders its controlled field
 * (a picker's `Field`), which passes it on as that field's `defaultValue`: a
 * form reset then puts the field back to it, and the field's change reaches
 * the root like any other. Provided rather than added to the root context:
 * the picker contexts are dictionary-mode objects (they hold accessors), and
 * one more key doubled the table of `DatePickerRoot`'s, 0.9 KB a picker.
 * @internal
 */
export function provideFormResetDefault(value: unknown) {
  provide(FORM_RESET_DEFAULT, value)
}

/** The `defaultValue` of the root this part renders the field of. @internal */
export function injectFormResetDefault<T>(): T | undefined {
  return inject(FORM_RESET_DEFAULT, undefined) as T | undefined
}
