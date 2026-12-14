// Prints the npm dist-tag a version publishes under. Used by `pub:release`
// and the release workflow, so the two publish paths cannot drift.
//
// - A prerelease goes out under its prerelease id (`2.12.0-beta.1` -> `beta`),
//   never `latest`: npm 11 refuses a prerelease without `--tag`, and before
//   that it would have replaced the stable release for every install.
// - A stable version can advance `latest`. A release from an older major uses
//   `v<major>-latest` (for example `v2-latest` after 3.0.0 ships).
// - A stable version lower than the tag it would take (`latest`, or
//   `v<major>-latest` on an older major) uses `backport`, so neither tag moves
//   backwards.
// - If npm's `latest` (or, on an older major, `v<major>-latest`) can't be read
//   for a stable version, the script exits with an error instead of guessing:
//   an explicit `--tag` skips npm's own check against moving a tag backwards.
//
//   node scripts/npm-dist-tag.mjs                     # version from package.json, tags from npm
//   node scripts/npm-dist-tag.mjs 2.12.0 3.0.0        # explicit version and current `latest`
//   node scripts/npm-dist-tag.mjs 2.11.9 3.0.0 2.12.3 # ... and current `v2-latest`
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import process from 'node:process'
import { pathToFileURL } from 'node:url'

// npm rejects a dist-tag that reads as a semver range (`0`, `v3`, `x`), so only
// lowercase words are taken as the tag; anything else goes to `next`.
const WORD_TAG = /^[a-z]+(?:-[a-z]+)*$/
const LEADING_V = /^v/
const VERSION_SUFFIX = /[+-]/

/**
 * @param {string} version a semver version
 * @returns {number[]} its major, minor and patch numbers
 */
function releaseNumbers(version) {
  return version.replace(LEADING_V, '').split(VERSION_SUFFIX, 1)[0].split('.').map(Number)
}

/**
 * @param {number[]} a major, minor and patch numbers
 * @param {number[]} b major, minor and patch numbers
 * @returns {boolean} whether `a` is a lower version than `b`
 */
function isLower([major, minor, patch], [otherMajor, otherMinor, otherPatch]) {
  if (major !== otherMajor)
    return major < otherMajor
  return minor < otherMinor || (minor === otherMinor && patch < otherPatch)
}

/**
 * The npm dist-tag `version` publishes under.
 * @param {string} version a semver version, e.g. `2.12.0` or `2.12.0-beta.1`
 * @param {string} [currentLatest] the version npm's `latest` points at, if known
 * @param {string} [currentMaintenance] the version npm's `v<major>-latest` points at
 *   for the major of `version`, if that tag exists
 * @returns {string} the prerelease id, `latest`, `v<major>-latest`, `backport`, or `next`
 */
export function distTag(version, currentLatest, currentMaintenance) {
  // Build metadata (`+build-1`) is not part of the prerelease.
  const release = version.split('+')[0]
  const dash = release.indexOf('-')
  if (dash !== -1) {
    const id = release.slice(dash + 1).split('.')[0]
    if (WORD_TAG.test(id) && id !== 'latest' && id !== 'x')
      return id
    return 'next'
  }
  if (currentLatest) {
    const numbers = releaseNumbers(release)
    const latest = releaseNumbers(currentLatest)
    if (numbers[0] < latest[0]) {
      // An older major: its own maintenance tag must not move backwards either.
      if (currentMaintenance && isLower(numbers, releaseNumbers(currentMaintenance)))
        return 'backport'
      return `v${numbers[0]}-latest`
    }
    if (isLower(numbers, latest))
      return 'backport'
  }
  return 'latest'
}

/**
 * The version one of the package's npm dist-tags points at.
 * @param {string} name the package name
 * @param {string} tag the dist-tag, e.g. `latest` or `v2-latest`
 * @returns {string} the version, or an empty string if the tag does not exist
 */
function npmDistTag(name, tag) {
  return execFileSync('npm', ['view', name, `dist-tags.${tag}`], { encoding: 'utf8' }).trim()
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  const version = process.argv[2] ?? pkg.version
  let currentLatest = process.argv[3]
  let currentMaintenance = process.argv[4]
  // A stable release needs npm's current tags to pick its own. Publishing with
  // an explicit `--tag` skips npm's check against moving a tag backwards, so
  // if a lookup fails, stop rather than guess.
  if (currentLatest === undefined && !version.split('+')[0].includes('-')) {
    const read = (tag) => {
      try {
        return npmDistTag(pkg.name, tag)
      }
      catch (error) {
        process.stderr.write(`Could not read the \`${tag}\` dist-tag of ${pkg.name} from npm, refusing to pick a tag: ${error.message}\n`)
        process.exit(1)
      }
    }
    currentLatest = read('latest')
    if (!currentLatest) {
      process.stderr.write(`npm returned no \`latest\` dist-tag for ${pkg.name}, refusing to pick a tag\n`)
      process.exit(1)
    }
    // On an older major the release takes `v<major>-latest`, which does not
    // exist until the first such release: an empty answer is expected then.
    const major = releaseNumbers(version)[0]
    if (major < releaseNumbers(currentLatest)[0])
      currentMaintenance = read(`v${major}-latest`)
  }
  process.stdout.write(`${distTag(version, currentLatest, currentMaintenance)}\n`)
}
