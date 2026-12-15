import { createRekaContext } from '@/shared'

/**
 * Provided by `FieldControl` to what it renders. A Reka control rendered through it
 * (`<FieldControl as-child>`) leaves the Field wiring to the `FieldControl`.
 */
export const [injectFieldControlContext, provideFieldControlContext]
  = createRekaContext<true>('FieldControl')
