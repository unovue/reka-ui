import type { SidebarItem } from './sidebar'
import { useData } from 'vitepress'
import { computed } from 'vue'
import { flatten } from '../functions/flatten'

export interface DocSection {
  text: string
  icon?: string
  /** Where the section's tab leads: its index page, or its first page. */
  link: string
  /** Path every page of the section starts with. */
  base: string
  items: SidebarItem[]
}

const LAST_SEGMENT_RE = /\/[^/]*$/

/** The top-level sections of the docs, and the one the current page is in. */
export function useDocSections() {
  const { theme, page } = useData()

  const sections = computed<DocSection[]>(() => (theme.value.sidebar as (SidebarItem & { icon?: string })[]).map((section) => {
    const items = section.items ?? []
    const firstLink = flatten(items, 'items').find(item => item.link)?.link ?? '/'
    return {
      text: section.text ?? '',
      icon: section.icon,
      link: section.link ?? firstLink,
      base: firstLink.replace(LAST_SEGMENT_RE, ''),
      items,
    }
  }))

  const activeSection = computed(() => sections.value.find(section => `/${page.value.relativePath}`.startsWith(section.base)))

  return { sections, activeSection }
}
