# Changelog

## 3.6.3

### Patch Changes

- fbc3c2e: Ignore Buildkite, Drone, Travis CI and Bitbucket Pipelines environment variable prefixes by default.
- 2007e2c: explain flag exit code
- 1adbce9: fix: detect every variable in multiname and multiline SvelteKit

## 3.6.2

### Patch Changes

- b942e1f: fix: `**` patterns in `--files`, `--include-files` and `--exclude-files` now match the full path. `**/server/*.ts` no longer matches every `.ts` file, `**/*` matches all files and `**/` also matches zero directories.
- 6837b49: Support multiline quoted values (fx PEM keys) in .env files.
- d461a63: fix: improve secret detection.

## 3.6.1

### Patch Changes

- ce16a5c: Support the `export` prefix in `.env` files, so `export KEY=value` is read as `KEY`.
- ce16a5c: Strip inline comments from `.env` values, so `KEY=value # note` is read as `value`.

## 3.6.0

### Minor Changes

- 49492ab: feat: add `-v, --version` to print the installed version. `--help` now describes the default behavior (scanning the codebase) instead of only comparing `.env` files

### Patch Changes

- 3a8e09e: Fix exclude patterns matching as raw substrings, which silently skipped source files such as `src/latest/`, `src/workbench/`, `rebuild.ts` or `contest.ts` because their path contained a default exclude like `test`, `bench` or `build`. Plain names now match whole path segments, file name fragments like `.test.` or `.d.ts` match within the file name, and globs work as before.
- 3bce699: Strip matching surrounding quotes from `.env` values, so `KEY="x"` and `KEY=x` are treated as the same value. Previously `--check-values` reported a false value mismatch between a quoted and an unquoted value.

## 3.5.2

### Patch Changes

- 9a67064: fix: values in `dotenv-diff.config.json` are now type checked. A value of the wrong type (e.g. `"strict": "yes"` or `"ignore": 123`) is reported on stderr with the expected and received type and is ignored, instead of silently becoming `false` or `"123"`
- 9a67064: fix: a source file with a single long line (e.g. an inline SVG or base64 data URL) is no longer skipped as minified. Previously such files were silently excluded from the scan, so their env usages and hardcoded secrets were not reported. Files are now only skipped when they have a minified file name (`*.min.*`, `*.bundle.*`) or are large with a high average line length; long lines inside scanned files are still ignored individually

## 3.5.1

### Patch Changes

- 7375f1e: fix: `"driftWarnings": false` in `dotenv-diff.config.json` is no longer ignored. CLI flag defaults no longer override config file values, and `--drift-warnings` can now be passed to re-enable drift warnings when the config file disables them
- dc13d94: fix: `"json": true` in `dotenv-diff.config.json` now produces valid JSON on stdout.
- b9ddb50: fix: multi-line `dotenv-diff-ignore-start` / `-end` blocks now work in any comment syntax (`//`, `/* */`, `#`, `<!-- -->`) for both env usages and secrets, and env usages inside multi-line `/* */` comments are no longer reported
- 21e7539: fix: `dotenv-diff.config.json` is now validated. Unknown keys are reported on stderr with a "did you mean" hint for likely typos (e.g. `ignoreRegexp` → `ignoreRegex`) and are ignored. A config file that is not a JSON object is reported as a config error, and an invalid config file now exits with code 1 in `--ci` mode
- 7a0170d: perf: lower memory usage when scanning large codebases. File contents are now only kept for files that use environment variables, instead of for every scanned file
- b0b20fc: fix: a missing `--example` file in `--ci` mode now fails immediately instead of scanning the whole codebase first

## 3.5.0

### Minor Changes

- 666867a: feat: detect Strapi's `env('KEY')` and `env.<cast>('KEY')` helper in config files that receive `env` as a destructured parameter (`({ env }) => ...`)

### Patch Changes

- 5c74793: fix: `--color` now overrides `noColor` from the config file
- eb57231: fix: an unclosed HTML comment or ignore block in one file no longer hides env usages in other files, and multi-line comments are now tracked in line order
- 5c74793: fix: `--strict` was ignored in `--compare` mode, so warnings like duplicate keys never failed the run
- 73c702d: fix: auto-generated `.env.example` no longer copies non-key lines, such as the body of a multi-line quoted value (e.g. a PEM private key)
- 3d5d828: fix: large `--json` output was cut off at 64 KB
- 5f61f87: fix: import from 'dotenv-diff' pointed to a file that didn't exist. also stop shipping tests in the npm package and include LICENSE

## 3.4.2

### Patch Changes

- 890cea6: updated chalk dependency
- 861d131: regex to catch svelte v3 env variables

## 3.4.1

### Patch Changes

- f7b7be4: check the example file for duplicate keys on scan

## 3.4.0

### Minor Changes

- 3e19e9d: fix: scan the example file for committed secrets on every run.

### Patch Changes

- 3e19e9d: fix: drop the unused `kind` field from `SecretFinding`, never used and caused a bug where a secret finding could be duplicated
- 3e19e9d: fix: colour the "Potential secrets detected" heading as an error when a high-severity secret was found.
- 3e19e9d: fix: rank entropy findings in example files by the same rule as in code.

## 3.3.0

### Minor Changes

- 676fbae: add drift warnings

### Patch Changes

- bbee137: add gitignore issues to --json
- bbee137: fixed gitignore warning bug

## 3.2.1

### Patch Changes

- b59022f: Add @optional for .env.example

## 3.2.0

### Minor Changes

- 4b8fa66: add `--comment-warnings` flag (opt-in, off by default) that warns about `.env.example` keys lacking a documenting comment.

### Patch Changes

- 4487e21: fix `@expire` and `--comment-warnings` interaction
- 3ec11e8: updated chalk to 6.0.0

## 3.1.2

### Patch Changes

- e561cb5: fix matrix mode (`--matrix`) misreporting keys that share a name with a built in object member
- 3a2135c: fix `@expire` dates with impossible calendar values (e.g. `2024-13-45`, `2024-02-30`) being silently rolled over into a valid but wrong date, producing a bogus days left count. Such dates are now rejected and the key is skipped.
- 488a403: fix an inconsistent naming warning being silently dropped when a key contained the character `|`.
- 7289da8: Fix quadratic slowdown in secret scanner when processing long lines with `/`.
- 8b4258a: fix env var usages being silently dropped from the scan when their line merely contained the substrings `<!--` or `-->`
- bc6b3af: fix a false positive SvelteKit warning for `process.env` used inside the `$lib/server` (`src/lib/server`) directory.
- d266324: fix duplicate secret warnings for a single `.env.example` key.
- fc0467e: fix shannon entropy miscalculation for values containing astral (non-BMP) characters.

## 3.1.1

### Patch Changes

- 016cdf1: fix secret detector false warnings
- 6a33006: fix: count docker-compose `${VAR}` interpolation as usage to avoid false "unused"
- 8062cf2: add default exclude keys regex
- 050ff8e: fix false warning with jsx secret detector

## 3.1.0

### Minor Changes

- edcf089: Add "did you mean" typo suggestions for missing keys.
- b81c102: Support nested `.env.example` files in monorepos.

### Patch Changes

- 44280a7: Stop flagging config loader variables as unused.
- a4db243: Fix secret detector for false positives
- 8ca674f: Label Vite `loadEnv(...)` usage with the new `"vite"` pattern instead of mislabeling it `"sveltekit"`.

## 3.0.0

### Major Changes

- c310629: drop support for Node.js 20 - minimum supported version is now Node.js 22

### Patch Changes

- 067f2cd: Fix false positive where URL literals are detected as secrets.

## 2.11.0

### Minor Changes

- 353cacf: add --matrix flag to compare 3+ env files side-by-side as a key-presence matrix, auto-discovering all .env\* files when none are given
- 7bae585: added first class support for nuxt

## 2.10.2

### Patch Changes

- 9e73368: add .env.schema to default env candidates

## 2.10.1

### Patch Changes

- 1d5e9d6: updated commander dependency

## 2.10.0

### Minor Changes

- ec888a7: add --baseline flag to suppress known issues

### Patch Changes

- b1c6768: fix no-env prompt file selection and filename display

## 2.9.1

### Patch Changes

- fdfe46a: adjustet --explain ui
- fdfe46a: detects dot notation when line break appears after process.env
- fdfe46a: prevent extra blank line when adding missing keys to empty .env files

## 2.9.0

### Minor Changes

- 32b1876: feat: --explain <key> to show a detailed breakdown of a single environment varaible

## 2.8.2

### Patch Changes

- 9b315f1: added bench and .history to default exclude patterns
- 9e78a12: added .env.development to common environment files
- 9b315f1: added form as an harmless attribute for secret detectors
- 9b315f1: fixed ui bug for --list-all flag
- 9b315f1: missing warning will now only warn first issue instead of all usages

## 2.8.1

### Patch Changes

- 209a7bd: does not include default excludes keys to list-all flag
- cfa00e5: trimmed context for json output
- 32bb3d5: added SLOW_MO to default exclude list

## 2.8.0

### Minor Changes

- 962c90d: added --list-all flag to view all environment variables found in codebase

## 2.7.11

### Patch Changes

- 2e4bab3: fixed false warning in sveltekit alias

## 2.7.10

### Patch Changes

- aa5daed: fix env handle windows styled line endings
- e8b6ed8: fixed false warning an type=password
- 68b66fc: fixed nested env path
- d0eca1f: fixed warning on unsued dynamic sveltekit variables

## 2.7.9

### Patch Changes

- 13f4df6: added more patterns to DEFAULT_EXCLUDE_PATTERNS
- c142351: ignore minified lines for env usage
- 2869c10: removed warning on detecting http URLs
- 3d47c38: improved source secret detection for JSX props
- 2abfab8: added more default exclude keys

## 2.7.8

### Patch Changes

- c4ed883: added CI, GITHUB_ACTIONS and INIT_CWD to default ignore keys
- e664d23: added TZ to default exclude keys
- 277c745: fix false positive secret warnings on charset/alphabet strings
- e664d23: replaced severity with reason for secret detection output
- 101fc04: made suspicious keys more loose
- e664d23: skip minified files in secret detection
- 1804a31: fixed ui space issue if key is too long

## 2.7.7

### Patch Changes

- b4a31d7: fixed ui bug for framework warnings

## 2.7.6

### Patch Changes

- 495e282: fixed false warning in sveltekit config files
- 495e282: sveltekit object destructering from env

## 2.7.5

### Patch Changes

- 540565f: Case sensitive for glob pattern fix
- c01b84c: removed extra space efter framework warnings
- d278b99: fixed interactive prompt may run in non-TTY environments
- 5725302: Fixed expire date calculation may be off by one day due to timezone parsing
- c01b84c: added more label width

## 2.7.4

### Patch Changes

- bb633f2: Added support for lint-staged

## 2.7.3

### Patch Changes

- b448130: Fixed readme links

## 2.7.2

### Patch Changes

- 41f8e5c: Updated dependencies and release scripts for all packages.
- da6fbaf: fixed preserve nested example paths

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## Unreleased

- "You miss 100 percent of the chances you don't take. — Wayne Gretzky" — Michael Scott

## [2.7.1](https://github.com/Chrilleweb/dotenv-diff/compare/v2.7.0...v2.7.1) (2026-03-06)

### 🐛 Bug Fixes

- expire warning ([#299](https://github.com/Chrilleweb/dotenv-diff/issues/299)) ([be0700f](https://github.com/Chrilleweb/dotenv-diff/commit/be0700f4fb27a63da1703f70d2be792e00d84731))
- minor strict ui bug ([#294](https://github.com/Chrilleweb/dotenv-diff/issues/294)) ([7feb116](https://github.com/Chrilleweb/dotenv-diff/commit/7feb116217a5cacbff095dad2b745bdb2348c924))
- removed white space ([#295](https://github.com/Chrilleweb/dotenv-diff/issues/295)) ([015afcc](https://github.com/Chrilleweb/dotenv-diff/commit/015afcc7ff593601d9ba7b87e6e162581180c16b))
- secret detection bug ([#296](https://github.com/Chrilleweb/dotenv-diff/issues/296)) ([be5442b](https://github.com/Chrilleweb/dotenv-diff/commit/be5442b78a6ae99abcfe7eb682c6b1903cdf823f))
- text for inco naming ([#297](https://github.com/Chrilleweb/dotenv-diff/issues/297)) ([8e2a9be](https://github.com/Chrilleweb/dotenv-diff/commit/8e2a9bebfbd07bcb43c364f8295900ad467a5337))
- typo in print unused ([#298](https://github.com/Chrilleweb/dotenv-diff/issues/298)) ([fe56942](https://github.com/Chrilleweb/dotenv-diff/commit/fe56942c4caa3efebc0ee53bc313dbf6449f4484))

## [2.7.0](https://github.com/Chrilleweb/dotenv-diff/compare/v2.6.4...v2.7.0) (2026-03-04)

### ✨ Features

- new UI design ([#293](https://github.com/Chrilleweb/dotenv-diff/issues/293)) ([417b8ef](https://github.com/Chrilleweb/dotenv-diff/commit/417b8ef678bbdf2a8e12b36b030df4bfb8dba8d7))

## [2.6.4](https://github.com/Chrilleweb/dotenv-diff/compare/v2.6.3...v2.6.4) (2026-02-28)

### 🐛 Bug Fixes

- added support for mts and cts ([#288](https://github.com/Chrilleweb/dotenv-diff/issues/288)) ([93874bf](https://github.com/Chrilleweb/dotenv-diff/commit/93874bfeb67999b43bdcb87814fbc080c650f923))

### 📝 Documentation

- updated docs ([#287](https://github.com/Chrilleweb/dotenv-diff/issues/287)) ([d3f36f4](https://github.com/Chrilleweb/dotenv-diff/commit/d3f36f437748218028fe21843aa5b495d31c3639))

## [2.6.3](https://github.com/Chrilleweb/dotenv-diff/compare/v2.6.2...v2.6.3) (2026-02-26)

### 🐛 Bug Fixes

- skip path ([#281](https://github.com/Chrilleweb/dotenv-diff/issues/281)) ([eec0d13](https://github.com/Chrilleweb/dotenv-diff/commit/eec0d13dddb581072f05a1168ad52e65f41693bf))
- variables patterns ([#282](https://github.com/Chrilleweb/dotenv-diff/issues/282)) ([67515a0](https://github.com/Chrilleweb/dotenv-diff/commit/67515a04c46e1f373041cfe434c4eca01eb36c81))

## [2.6.2](https://github.com/Chrilleweb/dotenv-diff/compare/v2.6.1...v2.6.2) (2026-02-24)

### 🐛 Bug Fixes

- emoji health score ([#275](https://github.com/Chrilleweb/dotenv-diff/issues/275)) ([b7d8499](https://github.com/Chrilleweb/dotenv-diff/commit/b7d84997286e44a249461554b6deb55e90d10c8c))
- updated dependencies ([#278](https://github.com/Chrilleweb/dotenv-diff/issues/278)) ([f172462](https://github.com/Chrilleweb/dotenv-diff/commit/f17246285556769996273e090649bf44c838920f))

### 📝 Documentation

- interface docs ([#276](https://github.com/Chrilleweb/dotenv-diff/issues/276)) ([c6789e7](https://github.com/Chrilleweb/dotenv-diff/commit/c6789e75dfe3eae1801cbce52cc6425555a79ab1))
- updated docs ([#279](https://github.com/Chrilleweb/dotenv-diff/issues/279)) ([a2bfeea](https://github.com/Chrilleweb/dotenv-diff/commit/a2bfeea14dec18dc927e902bf2f6e4c9b86c729a))

## [2.6.1](https://github.com/Chrilleweb/dotenv-diff/compare/v2.6.0...v2.6.1) (2026-02-13)

### 🐛 Bug Fixes

- Expire env warning json ([#267](https://github.com/Chrilleweb/dotenv-diff/issues/267)) ([c029e4c](https://github.com/Chrilleweb/dotenv-diff/commit/c029e4ccbfedfdc630afaf28b7dd37b867aa734f))
- logged json output ([#268](https://github.com/Chrilleweb/dotenv-diff/issues/268)) ([4a9107a](https://github.com/Chrilleweb/dotenv-diff/commit/4a9107a9167ab086d13ee4be6f91fe8f0015eeee))

## [2.6.0](https://github.com/Chrilleweb/dotenv-diff/compare/v2.5.9...v2.6.0) (2026-02-06)

### ✨ Features

- prompt if no env file is found ([#262](https://github.com/Chrilleweb/dotenv-diff/issues/262)) ([c14adf4](https://github.com/Chrilleweb/dotenv-diff/commit/c14adf4206fc045833d985f1d599b5ac92a2a399))

### 🐛 Bug Fixes

- Added more space after prompt ([#263](https://github.com/Chrilleweb/dotenv-diff/issues/263)) ([c5e5770](https://github.com/Chrilleweb/dotenv-diff/commit/c5e57700dabb25ef43635c7a53b7d903244fadc0))

### 📝 Documentation

- moved -y flag up ([#261](https://github.com/Chrilleweb/dotenv-diff/issues/261)) ([08d0530](https://github.com/Chrilleweb/dotenv-diff/commit/08d0530a5c4f5aa183540b4b4afd647894f019ca))

## [2.5.9](https://github.com/Chrilleweb/dotenv-diff/compare/v2.5.8...v2.5.9) (2026-02-02)

### 🐛 Bug Fixes

- removed ci warning on missing - duplicate ([#254](https://github.com/Chrilleweb/dotenv-diff/issues/254)) ([b9e70f0](https://github.com/Chrilleweb/dotenv-diff/commit/b9e70f03eeaa764176ae67d4b2b16e6b58cd5c9c))
- **scan:** json output order ([#255](https://github.com/Chrilleweb/dotenv-diff/issues/255)) ([db3fd14](https://github.com/Chrilleweb/dotenv-diff/commit/db3fd1469603e33347bb91da83dded90bb0fefb4))

### 📝 Documentation

- Config and flags ([#256](https://github.com/Chrilleweb/dotenv-diff/issues/256)) ([996e636](https://github.com/Chrilleweb/dotenv-diff/commit/996e6366bea9a0392d029d1f29835c5779ac2556))

## [2.5.8](https://github.com/Chrilleweb/dotenv-diff/compare/v2.5.7...v2.5.8) (2026-02-01)

### 🐛 Bug Fixes

- Fixed --allow-duplicates flag in default ([#249](https://github.com/Chrilleweb/dotenv-diff/issues/249)) ([3cccc35](https://github.com/Chrilleweb/dotenv-diff/commit/3cccc3523cb6c54ea48f3a22a895b887dea58098))
- Fixed bug in --fix for compare mode ([#251](https://github.com/Chrilleweb/dotenv-diff/issues/251)) ([a26d6b5](https://github.com/Chrilleweb/dotenv-diff/commit/a26d6b51f440cede84381c0ea065bc2106979189))
- removed mismatch from only flag ([#250](https://github.com/Chrilleweb/dotenv-diff/issues/250)) ([a4ee8c2](https://github.com/Chrilleweb/dotenv-diff/commit/a4ee8c27ca62c380f9bee7e0444c2c9488a6b7c9))

### 📝 Documentation

- **contribution:** updated PR guidelines ([#248](https://github.com/Chrilleweb/dotenv-diff/issues/248)) ([f3a8209](https://github.com/Chrilleweb/dotenv-diff/commit/f3a8209f22a810b34240250976f18e0c428669e1))

## [2.5.7](https://github.com/Chrilleweb/dotenv-diff/compare/v2.5.6...v2.5.7) (2026-01-29)

### 🐛 Bug Fixes

- Updated inconsistent name text ([#243](https://github.com/Chrilleweb/dotenv-diff/issues/243)) ([c400aac](https://github.com/Chrilleweb/dotenv-diff/commit/c400aac46b434d7525d9ad75a135d374ab737b13))

## [2.5.6](https://github.com/Chrilleweb/dotenv-diff/compare/v2.5.5...v2.5.6) (2026-01-29)

### 🐛 Bug Fixes

- inconsistent naming warning ui ([#241](https://github.com/Chrilleweb/dotenv-diff/issues/241)) ([b672b12](https://github.com/Chrilleweb/dotenv-diff/commit/b672b1206a94b375df1db23a8c0ba4acaa675b84))

## [v2.5.5](https://github.com/Chrilleweb/dotenv-diff/compare/v2.5.4...v2.5.5) (2026-01-28)

### Bug Fixes

- Updated UI for missing env variables ([#238](https://github.com/Chrilleweb/dotenv-diff/issues/238)) ([d87eac0](https://github.com/Chrilleweb/dotenv-diff/commit/d87eac002b6b18dc9962c77d1df3d3941ce73587))

## [v2.5.4](https://github.com/Chrilleweb/dotenv-diff/compare/v2.5.3...v2.5.4) (2026-01-28)

### Bug Fixes

- default exclude keys where not ignored in scan mode ([#236](https://github.com/Chrilleweb/dotenv-diff/issues/236)) ([593e69b](https://github.com/Chrilleweb/dotenv-diff/commit/593e69b3a12273c445fa2b365b683cfbe5af283f))

## [v2.5.3](https://github.com/Chrilleweb/dotenv-diff/compare/v2.5.2...v2.5.3) (2026-01-27)

### Bug Fixes

- changed color of scanning header to cyan ([ed6cad1](https://github.com/Chrilleweb/dotenv-diff/commit/ed6cad1502a8c340ddcbcb45a63c20d1ba9feb26))
- Expire warning text ui ([90caa27](https://github.com/Chrilleweb/dotenv-diff/commit/90caa27762cb1e1a7a81ec4fa978e26af8e46a5c))

### Documentation

- docs folder instead of public ([f88ad42](https://github.com/Chrilleweb/dotenv-diff/commit/f88ad422a5119cf50b6e27e2ddb7ffd7489e28d4))
- updated readme gif links ([c45c2df](https://github.com/Chrilleweb/dotenv-diff/commit/c45c2df166139ad2c7a83af3df56032d4f81b310))

## [v2.5.2](https://github.com/Chrilleweb/dotenv-diff/compare/v2.5.1...v2.5.2) (2026-01-26)

### Bug Fixes

- scanning color magenta ([b90107b](https://github.com/Chrilleweb/dotenv-diff/commit/b90107b0163de3e0ce5def6f235bc40510be71b7))

#### [v2.5.1](https://github.com/Chrilleweb/dotenv-diff/compare/v2.5.0...v2.5.1)

> 26 January 2026

- chore: removed publish fra package manager [`#220`](https://github.com/Chrilleweb/dotenv-diff/pull/220)
- chore: npm publish false [`#219`](https://github.com/Chrilleweb/dotenv-diff/pull/219)
- chore: package.json [`#217`](https://github.com/Chrilleweb/dotenv-diff/pull/217)
- chore: skipChek npm [`#216`](https://github.com/Chrilleweb/dotenv-diff/pull/216)
- chore: release yml [`#215`](https://github.com/Chrilleweb/dotenv-diff/pull/215)
- chore: release yml file [`#214`](https://github.com/Chrilleweb/dotenv-diff/pull/214)
- chore: updated release.yml [`#213`](https://github.com/Chrilleweb/dotenv-diff/pull/213)
- chore: updated pnpm in workflows [`#212`](https://github.com/Chrilleweb/dotenv-diff/pull/212)
- chore: pnpm frozen lockfile [`#211`](https://github.com/Chrilleweb/dotenv-diff/pull/211)
- chore: debug release yml file [`#210`](https://github.com/Chrilleweb/dotenv-diff/pull/210)
- chore: updated gitignore [`#209`](https://github.com/Chrilleweb/dotenv-diff/pull/209)
- fix: removed tests from release-it [`#208`](https://github.com/Chrilleweb/dotenv-diff/pull/208)
- fix: modifed release.yml [`#207`](https://github.com/Chrilleweb/dotenv-diff/pull/207)
- fix: standardize scan output colors [`#206`](https://github.com/Chrilleweb/dotenv-diff/pull/206)
- chore: setup release-it [`#204`](https://github.com/Chrilleweb/dotenv-diff/pull/204)
- chore: release v2.5.1 [`68723f6`](https://github.com/Chrilleweb/dotenv-diff/commit/68723f61dc7c426341fc13545de9f461aa964b5a)
- ci: release yml [`a1db55f`](https://github.com/Chrilleweb/dotenv-diff/commit/a1db55f7701f3328396359f90154cc3ecab5cb69)
- chore: release npm outside og release-it [`b685037`](https://github.com/Chrilleweb/dotenv-diff/commit/b685037b8a8f1e5a5fd59d21e7a877d11dc75196)

#### [v2.5.0](https://github.com/Chrilleweb/dotenv-diff/compare/v2.4.11...v2.5.0)

> 24 January 2026

- v2.5.0 [`#203`](https://github.com/Chrilleweb/dotenv-diff/pull/203)
- codecov in readme [`#202`](https://github.com/Chrilleweb/dotenv-diff/pull/202)
- added lcov for coverage data [`#201`](https://github.com/Chrilleweb/dotenv-diff/pull/201)
- coverage token [`#200`](https://github.com/Chrilleweb/dotenv-diff/pull/200)
- JSDoc for interface [`#199`](https://github.com/Chrilleweb/dotenv-diff/pull/199)
- JSDoc for diffEnv type [`#198`](https://github.com/Chrilleweb/dotenv-diff/pull/198)
- Improve documentation [`#197`](https://github.com/Chrilleweb/dotenv-diff/pull/197)
- added default exclude keys / framework rules / ISSUE templates [`#193`](https://github.com/Chrilleweb/dotenv-diff/pull/193)
- deter unit tests [`a5135e4`](https://github.com/Chrilleweb/dotenv-diff/commit/a5135e4b029ce86ad63a13593d21d9741e0299f9)
- calculate stats for compare [`70c8608`](https://github.com/Chrilleweb/dotenv-diff/commit/70c8608467f911c536f4d33864727bea2d8fae4a)
- updated tests [`6b0d0a2`](https://github.com/Chrilleweb/dotenv-diff/commit/6b0d0a226135b9a2884076f588eb0a8372a6e3b4)

#### [v2.4.11](https://github.com/Chrilleweb/dotenv-diff/compare/v2.4.10...v2.4.11)

> 20 January 2026

- v2.4.11 [`#192`](https://github.com/Chrilleweb/dotenv-diff/pull/192)
- sveltekit rules update [`#191`](https://github.com/Chrilleweb/dotenv-diff/pull/191)
- refactor of compareMany [`#190`](https://github.com/Chrilleweb/dotenv-diff/pull/190)
- scanJsonOutput tests coverage [`#189`](https://github.com/Chrilleweb/dotenv-diff/pull/189)
- changed image on clean output [`#188`](https://github.com/Chrilleweb/dotenv-diff/pull/188)
- secretDetectors unit tests [`bc73926`](https://github.com/Chrilleweb/dotenv-diff/commit/bc73926ee3d9ba574b9938daaf7f9af995bb8215)
- sveltekit rules opdate [`ef2f590`](https://github.com/Chrilleweb/dotenv-diff/commit/ef2f5906eeeaeda90ed79e40e102b8ba4659820c)
- sveltekit rules improved [`9db94dd`](https://github.com/Chrilleweb/dotenv-diff/commit/9db94dd7ee1bd1c8ea5ffb52583dc9e65bff8e7f)

#### [v2.4.10](https://github.com/Chrilleweb/dotenv-diff/compare/v2.4.9...v2.4.10)

> 19 January 2026

- Updated dependencies + v2.4.10 [`#187`](https://github.com/Chrilleweb/dotenv-diff/pull/187)
- Fixed prompt bug [`#186`](https://github.com/Chrilleweb/dotenv-diff/pull/186)
- Compare tests and json fix [`#185`](https://github.com/Chrilleweb/dotenv-diff/pull/185)
- envPairing tests and rename [`#183`](https://github.com/Chrilleweb/dotenv-diff/pull/183)
- envDiscovery tests and moved to service folder [`#182`](https://github.com/Chrilleweb/dotenv-diff/pull/182)
- detectEnvExp [`#181`](https://github.com/Chrilleweb/dotenv-diff/pull/181)
- compareScan unit tests [`#180`](https://github.com/Chrilleweb/dotenv-diff/pull/180)
- scanCodebase tests + optinal files [`#179`](https://github.com/Chrilleweb/dotenv-diff/pull/179)
- frameworkValidator 100% test coverage [`#178`](https://github.com/Chrilleweb/dotenv-diff/pull/178)
- frameworkDetector unit tests [`#177`](https://github.com/Chrilleweb/dotenv-diff/pull/177)
- Secret detector unit tests [`#176`](https://github.com/Chrilleweb/dotenv-diff/pull/176)
- code of conduct [`#174`](https://github.com/Chrilleweb/dotenv-diff/pull/174)
- added test for scanFile + fixed regex for .env matches [`#173`](https://github.com/Chrilleweb/dotenv-diff/pull/173)
- Test coverage [`#172`](https://github.com/Chrilleweb/dotenv-diff/pull/172)
- compare unit tests [`4631d29`](https://github.com/Chrilleweb/dotenv-diff/commit/4631d29c368151ba6e50d18f4e2f05a27a3fd772)
- filwalker test coverage [`9a2a20d`](https://github.com/Chrilleweb/dotenv-diff/commit/9a2a20d4a5f6f48215ec703fa903a77888f30bce)
- updated dependencies + v2.4.10 [`251ebad`](https://github.com/Chrilleweb/dotenv-diff/commit/251ebad56acc34cecf3a5b1eb2472c1b930c8ddb)

#### [v2.4.9](https://github.com/Chrilleweb/dotenv-diff/compare/v2.4.8...v2.4.9)

> 13 January 2026

- fixed repo url in package json [`#171`](https://github.com/Chrilleweb/dotenv-diff/pull/171)
- fixed sveltekit bug [`#170`](https://github.com/Chrilleweb/dotenv-diff/pull/170)
- updated dev depen [`12fc9b4`](https://github.com/Chrilleweb/dotenv-diff/commit/12fc9b4818fe66ca97f6bdb1a58d7a6151095162)

#### [v2.4.8](https://github.com/Chrilleweb/dotenv-diff/compare/v2.4.7...v2.4.8)

> 13 January 2026

- Fixed test [`#169`](https://github.com/Chrilleweb/dotenv-diff/pull/169)
- Fixed Sveltekit rules [`#168`](https://github.com/Chrilleweb/dotenv-diff/pull/168)
- Renamed function [`#166`](https://github.com/Chrilleweb/dotenv-diff/pull/166)
- moved framework core files to framework folder [`#165`](https://github.com/Chrilleweb/dotenv-diff/pull/165)
- test coverage [`3bd5312`](https://github.com/Chrilleweb/dotenv-diff/commit/3bd53126617e9d58b08e1cc79412f3450199b79d)
- updated sveltekit rules [`3db16fe`](https://github.com/Chrilleweb/dotenv-diff/commit/3db16fee1a05fc1f6dcbc3cbf4152e5cfbd22c36)
- parseEnv error handling [`14dc4f7`](https://github.com/Chrilleweb/dotenv-diff/commit/14dc4f7daa65c18945fc1c92a4905d63c802cba8)

#### [v2.4.7](https://github.com/Chrilleweb/dotenv-diff/compare/v2.4.6...v2.4.7)

> 11 January 2026

- v2.4.7 [`#164`](https://github.com/Chrilleweb/dotenv-diff/pull/164)
- Updated README [`#163`](https://github.com/Chrilleweb/dotenv-diff/pull/163)
- Added Progressbar for scan mode [`#162`](https://github.com/Chrilleweb/dotenv-diff/pull/162)
- Moved constants to constants file [`#161`](https://github.com/Chrilleweb/dotenv-diff/pull/161)
- exitresult + type + exit decision [`#160`](https://github.com/Chrilleweb/dotenv-diff/pull/160)
- interfaces, types and documentation + constants [`#159`](https://github.com/Chrilleweb/dotenv-diff/pull/159)
- Fixed path normalization issue [`#158`](https://github.com/Chrilleweb/dotenv-diff/pull/158)
- Added PR template [`#156`](https://github.com/Chrilleweb/dotenv-diff/pull/156)
- moved scanjson output out of types [`e0d80c0`](https://github.com/Chrilleweb/dotenv-diff/commit/e0d80c09c1d6d8d3a62a1e606cad4bf5ae22bd1b)
- Moved types arround for better readability [`e9d6424`](https://github.com/Chrilleweb/dotenv-diff/commit/e9d6424477a702798182efee46f7634996310471)
- framework rules cross-platform consistency. [`4939788`](https://github.com/Chrilleweb/dotenv-diff/commit/4939788e120fb17fcb0d807ade599bf9f7af88ad)

#### [v2.4.6](https://github.com/Chrilleweb/dotenv-diff/compare/v2.4.5...v2.4.6)

> 6 January 2026

- added BOM hadnling [`#155`](https://github.com/Chrilleweb/dotenv-diff/pull/155)
- removed unused await + added comment for documentation [`#153`](https://github.com/Chrilleweb/dotenv-diff/pull/153)
- bump(deps-dev): bump the dev-dependencies group with 2 updates [`#154`](https://github.com/Chrilleweb/dotenv-diff/pull/154)
- scan output to json modified [`#152`](https://github.com/Chrilleweb/dotenv-diff/pull/152)
- scanFile [`#151`](https://github.com/Chrilleweb/dotenv-diff/pull/151)
- Maintiance code [`#150`](https://github.com/Chrilleweb/dotenv-diff/pull/150)
- refactor [`#149`](https://github.com/Chrilleweb/dotenv-diff/pull/149)
- README update [`#148`](https://github.com/Chrilleweb/dotenv-diff/pull/148)
- updated vitest timeout + Set array + maintaince [`c117cb2`](https://github.com/Chrilleweb/dotenv-diff/commit/c117cb27a1df7736a97e40bdab4994fd7c833338)
- updated readme [`2f8abb8`](https://github.com/Chrilleweb/dotenv-diff/commit/2f8abb84084d129414456e2cf47f6a8297625fcd)
- Discovery type into types file [`32ff023`](https://github.com/Chrilleweb/dotenv-diff/commit/32ff02364e54e8b63e9fece82c2bd955eb68ef89)

#### [v2.4.5](https://github.com/Chrilleweb/dotenv-diff/compare/v2.4.4...v2.4.5)

> 29 December 2025

- bump(deps-dev): bump the dev-dependencies group with 2 updates [`#146`](https://github.com/Chrilleweb/dotenv-diff/pull/146)
- v2.4.5 [`#147`](https://github.com/Chrilleweb/dotenv-diff/pull/147)
- Update framework rules. [`#145`](https://github.com/Chrilleweb/dotenv-diff/pull/145)
- Changed UI for framework warnings [`#144`](https://github.com/Chrilleweb/dotenv-diff/pull/144)
- updated next js rules reason text [`ce91701`](https://github.com/Chrilleweb/dotenv-diff/commit/ce9170122a59779d5811cd0f4f463a52fb258e9e)
- updated sveltekit framework warnings [`ffaa28b`](https://github.com/Chrilleweb/dotenv-diff/commit/ffaa28bcbcf8fa3e910baa3d5eb20abfd757314b)
- updated changelog [`0af3bce`](https://github.com/Chrilleweb/dotenv-diff/commit/0af3bced6f5783b73bb9139efe313b9c91a0262b)

#### [v2.4.4](https://github.com/Chrilleweb/dotenv-diff/compare/v2.4.3...v2.4.4)

> 27 December 2025

- Fixed bug in next js framework rules [`#143`](https://github.com/Chrilleweb/dotenv-diff/pull/143)
- fixed nextjs warnings bug [`53df709`](https://github.com/Chrilleweb/dotenv-diff/commit/53df709714f99359061bb9b99a02e30e7c0c3c62)

#### [v2.4.3](https://github.com/Chrilleweb/dotenv-diff/compare/v2.4.1...v2.4.3)

> 27 December 2025

- removed t3-env integration [`#142`](https://github.com/Chrilleweb/dotenv-diff/pull/142)
- fixed t3env bugs [`#141`](https://github.com/Chrilleweb/dotenv-diff/pull/141)

#### [v2.4.1](https://github.com/Chrilleweb/dotenv-diff/compare/v2.4.0...v2.4.1)

> 27 December 2025

- v2.4.1 [`#140`](https://github.com/Chrilleweb/dotenv-diff/pull/140)
- T3-env bug fix på false positive in secret detection [`#139`](https://github.com/Chrilleweb/dotenv-diff/pull/139)
- Scan stats [`#138`](https://github.com/Chrilleweb/dotenv-diff/pull/138)
- fixed t3env mutible bug + secret detection false potitive warning [`01f0c13`](https://github.com/Chrilleweb/dotenv-diff/commit/01f0c1313b8449d33e6f91ddfd738f614df5856d)
- changed scan stats name [`c821d85`](https://github.com/Chrilleweb/dotenv-diff/commit/c821d8564bfef9c6826c7d00a357022b507cc745)

#### [v2.4.0](https://github.com/Chrilleweb/dotenv-diff/compare/v2.3.12...v2.4.0)

> 27 December 2025

- Example warnings to json [`#137`](https://github.com/Chrilleweb/dotenv-diff/pull/137)
- fixed bug where it would give double warnings on framework specific w… [`#136`](https://github.com/Chrilleweb/dotenv-diff/pull/136)
- v2.4.0 [`#135`](https://github.com/Chrilleweb/dotenv-diff/pull/135)
- Fixed compare mode value mismatch count [`#134`](https://github.com/Chrilleweb/dotenv-diff/pull/134)
- fixed CLI UI bug [`#133`](https://github.com/Chrilleweb/dotenv-diff/pull/133)
- nextjs and t3env rules fixed [`3678e4d`](https://github.com/Chrilleweb/dotenv-diff/commit/3678e4d83ab97c25ac4bc9e44dfdaad9e14196a6)
- fixed bug where it would give double warnings on framework specific warnings [`21c5d73`](https://github.com/Chrilleweb/dotenv-diff/commit/21c5d7367de064d4a2ff1c7f3d777ea2dd142db9)
- also added test for sveltekit for double warnings [`4d311ff`](https://github.com/Chrilleweb/dotenv-diff/commit/4d311ff28763b056dcfc671b1ebc43d668d9d389)

#### [v2.3.12](https://github.com/Chrilleweb/dotenv-diff/compare/v2.3.11...v2.3.12)

> 18 December 2025

- v2.3.12 [`#131`](https://github.com/Chrilleweb/dotenv-diff/pull/131)
- bump(deps-dev): bump @types/node from 24.10.4 to 25.0.2 in the dev-dependencies group across 1 directory [`#119`](https://github.com/Chrilleweb/dotenv-diff/pull/119)
- Updated README [`#130`](https://github.com/Chrilleweb/dotenv-diff/pull/130)
- Changelog + Fixed false positive secret detection [`#129`](https://github.com/Chrilleweb/dotenv-diff/pull/129)
- Removed used variables output from scan usage to reduce noise. [`#128`](https://github.com/Chrilleweb/dotenv-diff/pull/128)
- Added warnings to scan stats. [`#126`](https://github.com/Chrilleweb/dotenv-diff/pull/126)
- Shortened config file path in CLI output to show only the filename. [`#127`](https://github.com/Chrilleweb/dotenv-diff/pull/127)
- Moved healthscore down on output [`#125`](https://github.com/Chrilleweb/dotenv-diff/pull/125)
- docs: shorten resolveFromCwd JSDoc [`#123`](https://github.com/Chrilleweb/dotenv-diff/pull/123)
- Updated dependencies [`#118`](https://github.com/Chrilleweb/dotenv-diff/pull/118)
- Format code for tests --format flag [`#115`](https://github.com/Chrilleweb/dotenv-diff/pull/115)
- small fix for runScanMode function [`#111`](https://github.com/Chrilleweb/dotenv-diff/pull/111)
- test(sveltekit): allow private env vars in +page.server.ts [`#112`](https://github.com/Chrilleweb/dotenv-diff/pull/112)
- docs: improve README wording and clarity [`#109`](https://github.com/Chrilleweb/dotenv-diff/pull/109)
- added contribution.md [`#106`](https://github.com/Chrilleweb/dotenv-diff/pull/106)
- Codebase + readme update + security.md [`#104`](https://github.com/Chrilleweb/dotenv-diff/pull/104)
- code maintaince [`#102`](https://github.com/Chrilleweb/dotenv-diff/pull/102)
- format code for tests --format flag [`48a9b55`](https://github.com/Chrilleweb/dotenv-diff/commit/48a9b55b9b063649dc3f2693bfd53d47c1643567)
- Fixed false positive secret detection [`0591e7e`](https://github.com/Chrilleweb/dotenv-diff/commit/0591e7ef8584380bd0cc501778fc5c047c244758)
- bump(deps-dev): bump @types/node [`09abdb8`](https://github.com/Chrilleweb/dotenv-diff/commit/09abdb8857b818a2c7c8641a0e65976ffe0bfcf8)

#### [v2.3.11](https://github.com/Chrilleweb/dotenv-diff/compare/v2.3.10...v2.3.11)

> 13 December 2025

- Removed low severity secrets from codebase scanner results, because i… [`#101`](https://github.com/Chrilleweb/dotenv-diff/pull/101)
- Removed low severity secrets from codebase scanner results, because it made too much noise. [`8ccbe16`](https://github.com/Chrilleweb/dotenv-diff/commit/8ccbe16a1942065a6b187fe48e0c14426aa7e312)

#### [v2.3.10](https://github.com/Chrilleweb/dotenv-diff/compare/v2.3.9...v2.3.10)

> 11 December 2025

- fix spelling mistake [`#100`](https://github.com/Chrilleweb/dotenv-diff/pull/100)
- t3-env integration [`#99`](https://github.com/Chrilleweb/dotenv-diff/pull/99)
- small refactor for old noCompare option [`484de37`](https://github.com/Chrilleweb/dotenv-diff/commit/484de37f3e8c18835e2aee3190a569f8d5de38b1)
- format [`f834df6`](https://github.com/Chrilleweb/dotenv-diff/commit/f834df67edea193812aabeb2343f15f48e7731c5)
- detect also with pacakge.json [`bc06522`](https://github.com/Chrilleweb/dotenv-diff/commit/bc0652207e0fe4d6b1d5c35e838a5b4b81278ee1)

#### [v2.3.9](https://github.com/Chrilleweb/dotenv-diff/compare/v2.3.8...v2.3.9)

> 9 December 2025

- v2.3.9 [`#98`](https://github.com/Chrilleweb/dotenv-diff/pull/98)
- Added dotenv-diff to ci + more tests [`#97`](https://github.com/Chrilleweb/dotenv-diff/pull/97)
- added CHANGELOG.md to package.json files [`#96`](https://github.com/Chrilleweb/dotenv-diff/pull/96)
- added inconsistent naming warning for env codebase scanner [`f5acae0`](https://github.com/Chrilleweb/dotenv-diff/commit/f5acae000c80c5e33765e090ac944c9171af857b)
- expiration date warnings for .env files [`7a3727e`](https://github.com/Chrilleweb/dotenv-diff/commit/7a3727e237e0dd41ce36944145b8e160f3bc937f)
- removed csp because of backend frameworks [`592b8a2`](https://github.com/Chrilleweb/dotenv-diff/commit/592b8a268c1c6f609b7dc55c6f98e5d268e46abf)

#### [v2.3.8](https://github.com/Chrilleweb/dotenv-diff/compare/v2.3.7...v2.3.8)

> 8 December 2025

- updated dependencies [`#95`](https://github.com/Chrilleweb/dotenv-diff/pull/95)
- healthscore 2.3.8 [`#94`](https://github.com/Chrilleweb/dotenv-diff/pull/94)
- caps warning [`#93`](https://github.com/Chrilleweb/dotenv-diff/pull/93)
- warning on env var that are not uppercase + config fix [`41278d0`](https://github.com/Chrilleweb/dotenv-diff/commit/41278d0a8d6b362e112e72520eaa2b6999eefee2)
- new ui for potential secret detected [`68f1a9a`](https://github.com/Chrilleweb/dotenv-diff/commit/68f1a9a4a1089ee90cff671bffd155d62003d3cb)
- changed ui for missing keys [`23f4a15`](https://github.com/Chrilleweb/dotenv-diff/commit/23f4a1520970beba8274a5a99c04855ab87da554)

#### [v2.3.7](https://github.com/Chrilleweb/dotenv-diff/compare/v2.3.6...v2.3.7)

> 4 December 2025

- v2.3.7 [`#92`](https://github.com/Chrilleweb/dotenv-diff/pull/92)
- format code + better type safety [`#91`](https://github.com/Chrilleweb/dotenv-diff/pull/91)
- updated dependencies [`01b1097`](https://github.com/Chrilleweb/dotenv-diff/commit/01b1097b0425905a575dd692476b581f33900611)
- console log warnings [`55227ba`](https://github.com/Chrilleweb/dotenv-diff/commit/55227ba8dc58e2981593ddfdaaec88bcabc957c4)
- updated dependencies [`938298c`](https://github.com/Chrilleweb/dotenv-diff/commit/938298c30b2418675d9f5c6884d59643d9a3040a)

#### [v2.3.6](https://github.com/Chrilleweb/dotenv-diff/compare/v2.3.5...v2.3.6)

> 2 December 2025

- modifed changelog [`#90`](https://github.com/Chrilleweb/dotenv-diff/pull/90)
- Framework for sveltekit and next.js [`#89`](https://github.com/Chrilleweb/dotenv-diff/pull/89)
- framework for sveltekit and angular [`db202a3`](https://github.com/Chrilleweb/dotenv-diff/commit/db202a315fe4c9c9cd125685a9e6aaa3af99634c)
- switched to next insted of angular [`15f6fff`](https://github.com/Chrilleweb/dotenv-diff/commit/15f6fffd914f0b8a3836093c750ae10a1aa9a20a)
- fixed strixt mode framework validator [`c2a0b83`](https://github.com/Chrilleweb/dotenv-diff/commit/c2a0b837e9fbbeb9b7620231e91eea359ed85dd1)

#### [v2.3.5](https://github.com/Chrilleweb/dotenv-diff/compare/v2.3.4...v2.3.5)

> 1 December 2025

- bump(deps-dev): bump the dev-dependencies group with 4 updates [`#87`](https://github.com/Chrilleweb/dotenv-diff/pull/87)
- Cmn/dev [`#88`](https://github.com/Chrilleweb/dotenv-diff/pull/88)
- warning on potential secrets in .env.example file [`8ccf9fa`](https://github.com/Chrilleweb/dotenv-diff/commit/8ccf9fa04b6c68e5ea677fc8d0d55760384026c2)
- sveltekit warnings [`3fa3d57`](https://github.com/Chrilleweb/dotenv-diff/commit/3fa3d5722f67608dda59b259ca28b25239d00944)
- more sveltekit rules [`40d7cda`](https://github.com/Chrilleweb/dotenv-diff/commit/40d7cda46e208611e7a31d29e560c986e613b60f)

#### [v2.3.4](https://github.com/Chrilleweb/dotenv-diff/compare/v2.3.2...v2.3.4)

> 30 November 2025

- updated version [`#86`](https://github.com/Chrilleweb/dotenv-diff/pull/86)
- fixed csp [`#85`](https://github.com/Chrilleweb/dotenv-diff/pull/85)
- csp detector [`#84`](https://github.com/Chrilleweb/dotenv-diff/pull/84)
- bump(deps): bump actions/checkout from 5 to 6 [`#83`](https://github.com/Chrilleweb/dotenv-diff/pull/83)
- bump(deps-dev): bump the dev-dependencies group across 1 directory with 5 updates [`#82`](https://github.com/Chrilleweb/dotenv-diff/pull/82)
- updated version to 2.3.3 [`90d5afb`](https://github.com/Chrilleweb/dotenv-diff/commit/90d5afba613b5357638eb81ef02e434c7871df9b)

#### [v2.3.2](https://github.com/Chrilleweb/dotenv-diff/compare/v2.3.1...v2.3.2)

> 6 November 2025

- bump(deps-dev): bump the dev-dependencies group with 3 updates [`#80`](https://github.com/Chrilleweb/dotenv-diff/pull/80)
- added duration + serverity levels [`#79`](https://github.com/Chrilleweb/dotenv-diff/pull/79)
- bump(deps): bump commander from 14.0.1 to 14.0.2 in the production-dependencies group [`#78`](https://github.com/Chrilleweb/dotenv-diff/pull/78)
- bump(deps-dev): bump the dev-dependencies group with 4 updates [`#77`](https://github.com/Chrilleweb/dotenv-diff/pull/77)
- bump(deps-dev): bump the dev-dependencies group with 4 updates [`#76`](https://github.com/Chrilleweb/dotenv-diff/pull/76)
- bump(deps): bump actions/setup-node from 5 to 6 [`#75`](https://github.com/Chrilleweb/dotenv-diff/pull/75)
- severity for secrets findings: high, medium, low. [`74dfc86`](https://github.com/Chrilleweb/dotenv-diff/commit/74dfc86d5384ebdca6c229769a85855ac334e4ba)
- added duration [`3b45599`](https://github.com/Chrilleweb/dotenv-diff/commit/3b45599c1c2db1385b5f62b1c017a547410bee4c)
- bump(deps): bump commander in the production-dependencies group [`b6a53eb`](https://github.com/Chrilleweb/dotenv-diff/commit/b6a53ebc92aa30394e66f08519ff5802d36a1068)

#### v2.3.1

> 16 October 2025

- bump(deps-dev): bump the dev-dependencies group with 3 updates [`#74`](https://github.com/Chrilleweb/dotenv-diff/pull/74)
- fixed issue where config not found in monorepo [`#73`](https://github.com/Chrilleweb/dotenv-diff/pull/73)
- bump(deps-dev): bump the dev-dependencies group with 5 updates [`#72`](https://github.com/Chrilleweb/dotenv-diff/pull/72)
- small fixes [`#71`](https://github.com/Chrilleweb/dotenv-diff/pull/71)
- moved to shared folder [`#70`](https://github.com/Chrilleweb/dotenv-diff/pull/70)
- hook timeout increased [`#69`](https://github.com/Chrilleweb/dotenv-diff/pull/69)
- fix flag for .env not ignored på .gitignore [`#68`](https://github.com/Chrilleweb/dotenv-diff/pull/68)
- refactor code [`#67`](https://github.com/Chrilleweb/dotenv-diff/pull/67)
- dotenv-diff-ignore [`#66`](https://github.com/Chrilleweb/dotenv-diff/pull/66)
- added warning on .env missing on gitignore [`#65`](https://github.com/Chrilleweb/dotenv-diff/pull/65)
- bump(deps): bump actions/setup-node from 4 to 5 [`#54`](https://github.com/Chrilleweb/dotenv-diff/pull/54)
- bump(deps): bump pnpm/action-setup from 2 to 4 [`#53`](https://github.com/Chrilleweb/dotenv-diff/pull/53)
- fixed --strict output [`#64`](https://github.com/Chrilleweb/dotenv-diff/pull/64)
- bump(deps-dev): bump the dev-dependencies group with 3 updates [`#63`](https://github.com/Chrilleweb/dotenv-diff/pull/63)
- bump(deps): bump the production-dependencies group with 2 updates [`#62`](https://github.com/Chrilleweb/dotenv-diff/pull/62)
- dependabot update [`#61`](https://github.com/Chrilleweb/dotenv-diff/pull/61)
- bump(deps): bump actions/checkout from 4 to 5 [`#55`](https://github.com/Chrilleweb/dotenv-diff/pull/55)
- bump(deps-dev): bump eslint from 9.32.0 to 9.36.0 [`#58`](https://github.com/Chrilleweb/dotenv-diff/pull/58)
- dependabot [`#52`](https://github.com/Chrilleweb/dotenv-diff/pull/52)
- Cmn/dev [`#51`](https://github.com/Chrilleweb/dotenv-diff/pull/51)
- Refactor [`#50`](https://github.com/Chrilleweb/dotenv-diff/pull/50)
- Cmn/dev [`#49`](https://github.com/Chrilleweb/dotenv-diff/pull/49)
- Cmn/dev [`#48`](https://github.com/Chrilleweb/dotenv-diff/pull/48)
- Cmn/dev [`#47`](https://github.com/Chrilleweb/dotenv-diff/pull/47)
- fixed .svelte-kit + false warning [`#46`](https://github.com/Chrilleweb/dotenv-diff/pull/46)
- updated tsconfig [`#45`](https://github.com/Chrilleweb/dotenv-diff/pull/45)
- default behavior is now scan usage [`#44`](https://github.com/Chrilleweb/dotenv-diff/pull/44)
- updated readme with gif [`#39`](https://github.com/Chrilleweb/dotenv-diff/pull/39)
- fixed --env and --example to create file if not exist [`#38`](https://github.com/Chrilleweb/dotenv-diff/pull/38)
- added --no-color flag [`#36`](https://github.com/Chrilleweb/dotenv-diff/pull/36)
- --fix flag [`#34`](https://github.com/Chrilleweb/dotenv-diff/pull/34)
- Small fixes - version 2.1.3 [`#33`](https://github.com/Chrilleweb/dotenv-diff/pull/33)
- readme update [`#32`](https://github.com/Chrilleweb/dotenv-diff/pull/32)
- --files and changed --include-files behavior [`#31`](https://github.com/Chrilleweb/dotenv-diff/pull/31)
- --ci flag [`#30`](https://github.com/Chrilleweb/dotenv-diff/pull/30)
- Version 2 scan usage [`#26`](https://github.com/Chrilleweb/dotenv-diff/pull/26)
- -- only flag [`#25`](https://github.com/Chrilleweb/dotenv-diff/pull/25)
- Cmn/dev [`#24`](https://github.com/Chrilleweb/dotenv-diff/pull/24)
- feat: allow ignoring env keys [`#23`](https://github.com/Chrilleweb/dotenv-diff/pull/23)
- test: reorganize and expand test suite [`#22`](https://github.com/Chrilleweb/dotenv-diff/pull/22)
- json flag [`#20`](https://github.com/Chrilleweb/dotenv-diff/pull/20)
- Cmn/dev [`#19`](https://github.com/Chrilleweb/dotenv-diff/pull/19)
- feat: warn on duplicate env keys [`#18`](https://github.com/Chrilleweb/dotenv-diff/pull/18)
- Refactor: reorganize CLI entry [`#17`](https://github.com/Chrilleweb/dotenv-diff/pull/17)
- feat: add env/example flags for targeted comparisons [`#16`](https://github.com/Chrilleweb/dotenv-diff/pull/16)
- CI-mode (--ci / --yes) [`#15`](https://github.com/Chrilleweb/dotenv-diff/pull/15)
- Add CI and yes non-interactive modes to dotenv-diff CLI [`#14`](https://github.com/Chrilleweb/dotenv-diff/pull/14)
- added issue 8 feature [`#10`](https://github.com/Chrilleweb/dotenv-diff/pull/10)
- check gitIgnore feature [`#9`](https://github.com/Chrilleweb/dotenv-diff/pull/9)
- eslint + new feature [`#6`](https://github.com/Chrilleweb/dotenv-diff/pull/6)
- initial commit [`e827a13`](https://github.com/Chrilleweb/dotenv-diff/commit/e827a136c13eaae64c744b9db0b3f2dcacf009a4)
- scan-usage [`e947336`](https://github.com/Chrilleweb/dotenv-diff/commit/e947336e28f1b5856ad63df41a256c9025c6b3c9)
- src + chalk [`1f867d7`](https://github.com/Chrilleweb/dotenv-diff/commit/1f867d7f750d1bcab217d7acf139cf36304d3955)
