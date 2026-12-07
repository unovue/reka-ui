// Prints the npm dist-tag a version publishes under. Used by `pub:release`
// and the release workflow, so the two publish paths cannot drift.
//
// - A prerelease goes out under its prerelease id (`2.12.0-beta.1` -> `beta`),
//   never `latest`: npm 11 refuses a prerelease without `--tag`, and before
//   that it would have replaced the stable release for every install.
// - A stable version can advance `latest`. A release from an older major uses
//   `v<major>-latest` (for example `v2-latest` after 3.0.0 ships). An older
//   minor or patch of the current major uses `backport`.
// - If npm's `latest` can't be read for a stable version, the script exits
//   with an error instead of guessing: an explicit `--tag latest` would skip
//   npm's own check against moving `latest` backwards.
//
//   node scripts/npm-dist-tag.mjs                  # version from package.json, latest from npm
//   node scripts/npm-dist-tag.mjs 2.12.0 3.0.0     # explicit version and current `latest`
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
 * The npm dist-tag `version` publishes under.
 * @param {string} version a semver version, e.g. `2.12.0` or `2.12.0-beta.1`
 * @param {string} [currentLatest] the version npm's `latest` points at, if known
 * @returns {string} the prerelease id, `latest`, `v<major>-latest`, `backport`, or `next`
 */
export function distTag(version, currentLatest) {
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
    const [major, minor, patch] = releaseNumbers(release)
    const [latestMajor, latestMinor, latestPatch] = releaseNumbers(currentLatest)
    if (major < latestMajor)
      return `v${major}-latest`
    if (major === latestMajor && (minor < latestMinor || (minor === latestMinor && patch < latestPatch)))
      return 'backport'
  }
  return 'latest'
}

/**
 * The version npm's `latest` dist-tag points at.
 * @param {string} name the package name
 * @returns {string} the version
 */
function npmLatest(name) {
  return execFileSync('npm', ['view', name, 'dist-tags.latest'], { encoding: 'utf8' }).trim()
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
  const version = process.argv[2] ?? pkg.version
  let currentLatest = process.argv[3]
  // A stable release needs npm's current `latest` to pick its tag. Publishing
  // with an explicit `--tag latest` skips npm's check against moving `latest`
  // backwards, so if the lookup fails, stop rather than guess.
  if (currentLatest === undefined && !version.split('+')[0].includes('-')) {
    try {
      currentLatest = npmLatest(pkg.name)
    }
    catch (error) {
      process.stderr.write(`Could not read the \`latest\` dist-tag of ${pkg.name} from npm, refusing to pick a tag: ${error.message}\n`)
      process.exit(1)
    }
    if (!currentLatest) {
      process.stderr.write(`npm returned no \`latest\` dist-tag for ${pkg.name}, refusing to pick a tag\n`)
      process.exit(1)
    }
  }
  process.stdout.write(`${distTag(version, currentLatest)}\n`)
}
