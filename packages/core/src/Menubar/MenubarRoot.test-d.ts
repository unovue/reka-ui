import type { MenubarRoot } from '.'
import { expectTypeOf } from 'vitest'

type MenubarProps = InstanceType<typeof MenubarRoot>['$props']

expectTypeOf<NonNullable<MenubarProps['onUpdate:modelValue']>>()
  .parameter(0)
  .toEqualTypeOf<string>()
