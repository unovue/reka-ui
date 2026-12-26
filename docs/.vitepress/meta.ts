// noinspection ES6PreferShortImport: IntelliJ IDE hint to avoid warning to use `~/contributors`, will fail on build if changed

/* Texts */
export const rekaName = 'Reka'
export const rekaShortName = 'Reka UI'
export const rekaDescription
  = 'An open-source library with unstyled, primitive components, accompanied by a variety of examples & use cases ready to be integrated into your projects.'

/* CDN fonts and styles */
export const googleapis = 'https://fonts.googleapis.com'
export const gstatic = 'https://fonts.gstatic.com'

/* vitepress head */
export const ogUrl = 'https://reka-ui.com/'
export const ogImage = `${ogUrl}og.jpg`

/* The branch these docs are written on, for the "Edit this page" links */
export const repoBranch = 'v3'

/* The stable major, while v3 is a prerelease */
export const stableVersion = 'v2 docs (stable)'
export const stableLink = 'https://github.com/unovue/reka-ui/tree/v2/docs/content/docs'

/* Legacy Radix Vue */
export const legacyVersion = 'Radix Vue v1.9.x'
export const legacyLink = 'https://radix-vue.com/'

/* GitHub and social links */
export const github = 'https://github.com/unovue/reka-ui'
export const releases = 'https://github.com/unovue/reka-ui/releases'
export const contributing = 'https://github.com/unovue/reka-ui/blob/main/CONTRIBUTING.md'
export const discord = 'https://chat.unovue.com'
// export const mastodon = "https://elk.zone/m.webtoo.ls/@vitest";
// export const twitter = "https://twitter.com/vitest_dev";

/* Avatar/Image/Sponsors servers */
export const sponsor = 'https://github.com/sponsors/zernonia'
export const openCollective = 'https://opencollective.com/unovue'
export const preconnectLinks = [googleapis, gstatic]
export const preconnectHomeLinks = [googleapis, gstatic]

/* PWA runtime caching urlPattern regular expressions */
export const pwaFontsRegex = new RegExp(`^${googleapis}/.*`, 'i')
export const pwaFontStylesRegex = new RegExp(`^${gstatic}/.*`, 'i')
// eslint-disable-next-line prefer-regex-literals
export const githubusercontentRegex = new RegExp(
  '^https://((i.ibb.co)|((raw|user-images).githubusercontent.com))/.*',
  'i',
)
