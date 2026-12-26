import { readFileSync } from 'node:fs'
import { defineLoader } from 'vitepress'

export interface Sponsor {
  name: string
  link: string
  /** Where the avatar sits in `sponsors.svg`, in the units of its view box. */
  x: number
  y: number
  size: number
}

export interface SponsorTier {
  title: string
  sponsors: Sponsor[]
}

export interface SponsorsData {
  /** Width of the view box of `sponsors.svg`. */
  width: number
  tiers: SponsorTier[]
}

declare const data: SponsorsData
export { data }

const WIDTH_RE = /viewBox="0 0 ([\d.]+)/
const ENTRY_RE = /<text[^>]*sponsorkit-tier-title[^>]*>([^<]+)<\/text>|<a href="([^"]+)"[^>]* id="([^"]+)"[^>]*>(.*?)<\/a>/gs
const NAME_RE = /sponsorkit-name[^>]*>([^<]+)</
const IMAGE_RE = /<image x="([\d.]+)" y="([\d.]+)" width="([\d.]+)"/
const PUBLIC_LINK_RE = /^https?:\/\/(?!localhost)/
const ENTITY_RE = /&(?:#x([\da-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'' }

/** The text an XML parser would read. */
function decodeXml(text: string) {
  return text.replace(ENTITY_RE, (_, hex, decimal, name) =>
    name ? ENTITIES[name.toLowerCase()] : String.fromCodePoint(hex ? Number.parseInt(hex, 16) : Number(decimal)))
}

/**
 * Reads the tiers and sponsors out of the image `pnpm docs:sponsors` vendors, so
 * the page can lay them out itself and only use the image for the avatars.
 */
export default defineLoader({
  watch: ['../../content/public/sponsors.svg'],
  load([file]): SponsorsData {
    const svg = readFileSync(file, 'utf8')
    const tiers: SponsorTier[] = []

    for (const [, title, link, id, body] of svg.matchAll(ENTRY_RE)) {
      if (title) {
        tiers.push({ title: decodeXml(title), sponsors: [] })
        continue
      }
      const image = body.match(IMAGE_RE)
      if (!image)
        continue
      tiers.at(-1)?.sponsors.push({
        name: decodeXml(body.match(NAME_RE)?.[1] ?? id),
        link: PUBLIC_LINK_RE.test(link) ? decodeXml(link) : `https://github.com/${id}`,
        x: Number(image[1]),
        y: Number(image[2]),
        size: Number(image[3]),
      })
    }

    return { width: Number(svg.match(WIDTH_RE)?.[1]), tiers: tiers.filter(tier => tier.sponsors.length) }
  },
})
