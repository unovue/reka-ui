import { ref } from 'vue'

/** The tooltip content's `ariaLabel`, set from the test without a click (which would dismiss it). */
export const label = ref<string | undefined>('a')
