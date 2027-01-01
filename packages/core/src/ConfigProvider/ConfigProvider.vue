<script lang="ts">
import type { Ref } from 'vue'
import type { Translate, Translations } from '@/shared/translations'
import type { Direction, ScrollBodyOption } from '@/shared/types'
import { createRekaContext } from '@/shared'
import { createTranslate } from '@/shared/translations'

interface ConfigProviderContextValue {
  dir?: Ref<Direction>
  locale?: Ref<string>
  scrollBody?: Ref<boolean | ScrollBodyOption>
  nonce?: Ref<string | undefined>
  teleportTo?: Ref<string | HTMLElement | undefined>
  bodyPointerEvents?: Ref<boolean>
  useId?: () => string
  translate?: Translate
}

export const [injectConfigProviderContext, provideConfigProviderContext]
  = createRekaContext<ConfigProviderContextValue>('ConfigProvider')

export interface ConfigProviderProps {
  /**
   * The global reading direction of your application. This will be inherited by all primitives.
   * @defaultValue 'ltr'
   */
  dir?: Direction
  /**
   * The global locale of your application. This will be inherited by all primitives.
   * @defaultValue 'en'
   */
  locale?: string
  /**
   * How the body makes up for the scrollbar while scroll is locked. This will be inherited by the related primitives.
   * `true` adds the scrollbar width to the body's right padding, and `false` leaves its padding and margin alone.
   * An object sets `padding` and `margin` separately: `true` adds the scrollbar width to the existing value,
   * a number is in px, and a string is used as written. With only `margin: true`, the margin makes up for the scrollbar and the padding is left alone.
   * @type boolean | ScrollBodyOption
   */
  scrollBody?: boolean | ScrollBodyOption
  /**
   * The global `nonce` value of your application. This will be inherited by the related primitives.
   * @type string
   */
  nonce?: string
  /**
   * The global default teleport target for all portalled primitives (e.g. `Dialog`, `Popover`, `Tooltip`).
   * Individual `*Portal` components can still override this via their own `to` prop.
   * Useful when rendering inside a custom element / shadow DOM.
   * @type string | HTMLElement
   */
  teleportTo?: string | HTMLElement
  /**
   * The global `useId` injection as a workaround for preventing hydration issue.
   */
  useId?: () => string
  /**
   * How modal primitives keep pointer events away from the rest of the page. `true` sets `pointer-events: none` on the body.
   * `false` leaves the body's style alone and stops pointer and touch input outside the open layers with capture listeners on the window
   * instead, which avoids restyling the whole document on every open and close. The listeners honour inline `pointer-events` values,
   * as the inherited style would, but not ones set in stylesheets or inside closed shadow roots. They cannot stop CSS `:hover` styles,
   * the cursor, the wheel scrolling a container on the page, or input inside iframes.
   * @defaultValue true
   */
  bodyPointerEvents?: boolean
  /**
   * The text the primitives give to assistive technology on their own, by key, in place of the built-in English:
   * a string, with a `{name}` placeholder for each value the message is given, or a function of those values.
   * Keys that are left out keep the text of the nearest `ConfigProvider` above, then the built-in one.
   * A label passed to a part itself (an `aria-label`, or a prop such as `calendarLabel`) still wins.
   * @type Partial<Translations>
   */
  translations?: Partial<Translations>
}
</script>

<script setup lang="ts">
import { toRefs } from 'vue'

defineOptions({
  inheritAttrs: false,
})

const props = withDefaults(defineProps<ConfigProviderProps>(), {
  dir: 'ltr',
  locale: 'en',
  scrollBody: true,
  nonce: undefined,
  teleportTo: undefined,
  useId: undefined,
  bodyPointerEvents: true,
})

const { dir, locale, scrollBody, nonce, teleportTo, bodyPointerEvents } = toRefs(props)

// One function for every primitive below: none of them keeps anything of its own to translate.
const translate = createTranslate(() => props.translations, injectConfigProviderContext(null)?.translate)

provideConfigProviderContext({
  dir,
  locale,
  scrollBody,
  nonce,
  teleportTo,
  bodyPointerEvents,
  useId: props.useId,
  translate,
})
</script>

<template>
  <slot />
</template>
