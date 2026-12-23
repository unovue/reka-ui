import type { FieldRootContext } from './FieldRoot.vue'

function mergeIds(consumerIds: unknown, fieldIds: string | undefined) {
  return [consumerIds, fieldIds].filter(Boolean).join(' ') || undefined
}

// Read consumer attributes during render so updates to fallthrough attributes are reflected.
export function getFieldAriaAttrs(field: FieldRootContext | null, attrs: Record<string, unknown>) {
  return {
    'aria-labelledby': mergeIds(attrs['aria-labelledby'], field?.labelId.value),
    'aria-describedby': mergeIds(attrs['aria-describedby'], field?.describedBy.value),
    'aria-invalid': attrs['aria-invalid'] ?? (field?.invalid.value || undefined),
  }
}
