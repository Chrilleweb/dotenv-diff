# Changelog

<!-- changesets: ci-provider-default-excludes.md,quiet-points-turn.md,sveltekit-static-multi-import.md -->
## 2026-12-30

### Highlights
- Ignore Buildkite, Drone, Travis CI and Bitbucket Pipelines environment variable prefixes by default.
- explain flag exit code
- fix: detect every variable in multiname and multiline SvelteKit

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: globstar-patterns.md,multiline-values.md,secret-detection-patterns.md -->
## 2026-12-17

### Highlights
- fix: `**` patterns in `--files`, `--include-files` and `--exclude-files` now match the full path. `**/server/*.ts` no longer matches every `.ts` file, `**/*` matches all files and `**/` also matches zero directories.
- Support multiline quoted values (fx PEM keys) in .env files.
- fix: improve secret detection.

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: fix-export-prefix.md,fix-inline-comments.md -->
## 2026-12-01

### Highlights
- Support the `export` prefix in `.env` files, so `export KEY=value` is read as `KEY`.
- Strip inline comments from `.env` values, so `KEY=value # note` is read as `value`.

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: feat-version-flag.md,fix-exclude-segment-match.md,fix-strip-quoted-values.md -->
## 2026-11-22

### Highlights
- feat: add `-v, --version` to print the installed version. `--help` now describes the default behavior (scanning the codebase) instead of only comparing `.env` files
- Fix exclude patterns matching as raw substrings, which silently skipped source files such as `src/latest/`, `src/workbench/`, `rebuild.ts` or `contest.ts` because their path contained a default exclude like `test`, `bench` or `build`. Plain names now match whole path segments, file name fragments like `.test.` or `.d.ts` match within the file name, and globs work as before.
- Strip matching surrounding quotes from `.env` values, so `KEY="x"` and `KEY=x` are treated as the same value. Previously `--check-values` reported a false value mismatch between a quoted and an unquoted value.

### Package Releases
- dotenv-diff: minor
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | minor
dotenv-diff | patch

<!-- changesets: fix-config-value-types.md,fix-minified-file-detection.md -->
## 2026-11-08

### Highlights
- fix: values in `dotenv-diff.config.json` are now type checked. A value of the wrong type (e.g. `"strict": "yes"` or `"ignore": 123`) is reported on stderr with the expected and received type and is ignored, instead of silently becoming `false` or `"123"`
- fix: a source file with a single long line (e.g. an inline SVG or base64 data URL) is no longer skipped as minified. Previously such files were silently excluded from the scan, so their env usages and hardcoded secrets were not reported. Files are now only skipped when they have a minified file name (`*.min.*`, `*.bundle.*`) or are large with a high average line length; long lines inside scanned files are still ignored individually

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: fix-drift-warnings-config.md,fix-json-config-stdout.md,fix-multiline-comments.md,fix-validate-config-file.md,perf-file-content-memory.md,perf-missing-example-before-scan.md -->
## 2026-11-03

### Highlights
- fix: `"driftWarnings": false` in `dotenv-diff.config.json` is no longer ignored. CLI flag defaults no longer override config file values, and `--drift-warnings` can now be passed to re-enable drift warnings when the config file disables them
- fix: `"json": true` in `dotenv-diff.config.json` now produces valid JSON on stdout.
- fix: multi-line `dotenv-diff-ignore-start` / `-end` blocks now work in any comment syntax (`//`, `/* */`, `#`, `<!-- -->`) for both env usages and secrets, and env usages inside multi-line `/* */` comments are no longer reported
- fix: `dotenv-diff.config.json` is now validated. Unknown keys are reported on stderr with a "did you mean" hint for likely typos (e.g. `ignoreRegexp` → `ignoreRegex`) and are ignored. A config file that is not a JSON object is reported as a config error, and an invalid config file now exits with code 1 in `--ci` mode
- perf: lower memory usage when scanning large codebases. File contents are now only kept for files that use environment variables, instead of for every scanned file
- fix: a missing `--example` file in `--ci` mode now fails immediately instead of scanning the whole codebase first

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: feat-strapi-env-helper.md,fiery-tables-drive.md,fix-comment-state-per-file.md,fix-compare-strict.md,fix-example-monkey.md,fix-json-truncation.md,fix-package-entry.md -->
## 2026-10-31

### Highlights
- feat: detect Strapi's `env('KEY')` and `env.<cast>('KEY')` helper in config files that receive `env` as a destructured parameter (`({ env }) => ...`)
- fix: `--color` now overrides `noColor` from the config file
- fix: an unclosed HTML comment or ignore block in one file no longer hides env usages in other files, and multi-line comments are now tracked in line order
- fix: `--strict` was ignored in `--compare` mode, so warnings like duplicate keys never failed the run
- fix: auto-generated `.env.example` no longer copies non-key lines, such as the body of a multi-line quoted value (e.g. a PEM private key)
- fix: large `--json` output was cut off at 64 KB
- fix: import from 'dotenv-diff' pointed to a file that didn't exist. also stop shipping tests in the npm package and include LICENSE

### Package Releases
- dotenv-diff: minor
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | minor
dotenv-diff | patch

<!-- changesets: bumpy-ants-lose.md,slow-times-sink.md -->
## 2026-10-20

### Highlights
- updated chalk dependency
- regex to catch svelte v3 env variables

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: example-duplicates.md -->
## 2026-09-06

### Highlights
- check the example file for duplicate keys on scan

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: example-secret-scan.md,secret-finding-kind.md,secret-heading-severity.md,secret-severity-parity.md -->
## 2026-08-22

### Highlights
- fix: scan the example file for committed secrets on every run.
- fix: drop the unused `kind` field from `SecretFinding`, never used and caused a bug where a secret finding could be duplicated
- fix: colour the "Potential secrets detected" heading as an error when a high-severity secret was found.
- fix: rank entropy findings in example files by the same rule as in code.

### Package Releases
- dotenv-diff: minor
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | minor
dotenv-diff | patch

<!-- changesets: drift-warnings.md,five-mirrors-marry.md,goofy-stamps-cross.md -->
## 2026-08-19

### Highlights
- add drift warnings
- add gitignore issues to --json
- fixed gitignore warning bug

### Package Releases
- dotenv-diff: minor
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | minor
dotenv-diff | patch

<!-- changesets: thick-results-repair.md -->
## 2026-08-11

### Highlights
- Add @optional for .env.example

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: comments-flag.md,expire-comment-interaction.md,tiny-apples-stare.md -->
## 2026-07-30

### Highlights
- add `--comment-warnings` flag (opt-in, off by default) that warns about `.env.example` keys lacking a documenting comment.
- fix `@expire` and `--comment-warnings` interaction
- updated chalk to 6.0.0

### Package Releases
- dotenv-diff: minor
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | minor
dotenv-diff | patch

<!-- changesets: diffmatrix-prototype-keys.md,gentle-expire-rollover.md,inconsistent-naming-dedup-collision.md,quiet-plants-fuzz.md,skip-commented-usages-markers.md,sveltekit-lib-server-false-positive.md,tidy-secrets-report.md,wise-entropy-codepoints.md -->
## 2026-07-24

### Highlights
- fix matrix mode (`--matrix`) misreporting keys that share a name with a built in object member
- fix `@expire` dates with impossible calendar values (e.g. `2024-13-45`, `2024-02-30`) being silently rolled over into a valid but wrong date, producing a bogus days left count. Such dates are now rejected and the key is skipped.
- fix an inconsistent naming warning being silently dropped when a key contained the character `|`.
- Fix quadratic slowdown in secret scanner when processing long lines with `/`.
- fix env var usages being silently dropped from the scan when their line merely contained the substrings `<!--` or `-->`
- fix a false positive SvelteKit warning for `process.env` used inside the `$lib/server` (`src/lib/server`) directory.
- fix duplicate secret warnings for a single `.env.example` key.
- fix shannon entropy miscalculation for values containing astral (non-BMP) characters.

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: chilly-windows-tease.md,docker-compose-usage.md,giant-foxes-boil.md,real-pans-cry.md -->
## 2026-07-17

### Highlights
- fix secret detector false warnings
- fix: count docker-compose `${VAR}` interpolation as usage to avoid false "unused"
- add default exclude keys regex
- fix false warning with jsx secret detector

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: config-loader-unused.md,fuzzy-typo-suggestions.md,monorepo-nested-example.md,secret-value-shape-gate.md,vite-loadenv-pattern-label.md -->
## 2026-07-16

### Highlights
- Stop flagging config loader variables as unused.
- Add "did you mean" typo suggestions for missing keys.
- Support nested `.env.example` files in monorepos.
- Fix secret detector for false positives
- Label Vite `loadEnv(...)` usage with the new `"vite"` pattern instead of mislabeling it `"sveltekit"`.

### Package Releases
- dotenv-diff: patch
- dotenv-diff: minor

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch
dotenv-diff | minor

<!-- changesets: node-22-minimum.md,secret-url-literal-false-positive.md -->
## 2026-07-06

### Highlights
- drop support for Node.js 20 - minimum supported version is now Node.js 22
- Fix false positive where URL literals are detected as secrets.

### Package Releases
- dotenv-diff: major
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | major
dotenv-diff | patch

<!-- changesets: matrix-comparison.md,ripe-ducks-flash.md -->
## 2026-06-28

### Highlights
- add --matrix flag to compare 3+ env files side-by-side as a key-presence matrix, auto-discovering all .env\* files when none are given
- added first class support for nuxt

### Package Releases
- dotenv-diff: minor

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | minor

<!-- changesets: spicy-experts-own.md -->
## 2026-06-23

### Highlights
- add .env.schema to default env candidates

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: floppy-carrots-cough.md -->
## 2026-06-08

### Highlights
- updated commander dependency

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: cyan-plants-stand.md,metal-houses-pull.md -->
## 2026-05-29

### Highlights
- fix no-env prompt file selection and filename display
- add --baseline flag to suppress known issues

### Package Releases
- dotenv-diff: patch
- dotenv-diff: minor

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch
dotenv-diff | minor

<!-- changesets: bright-parrots-start.md,little-dolls-walk.md,polite-pants-cheer.md -->
## 2026-05-26

### Highlights
- adjustet --explain ui
- detects dot notation when line break appears after process.env
- prevent extra blank line when adding missing keys to empty .env files

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: odd-vans-glow.md -->
## 2026-05-24

### Highlights
- feat: --explain <key> to show a detailed breakdown of a single environment varaible

### Package Releases
- dotenv-diff: minor

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | minor

<!-- changesets: bold-stamps-fall.md,olive-rabbits-design.md,sparkly-wombats-rush.md,sweet-kings-tease.md,thin-points-pump.md -->
## 2026-05-18

### Highlights
- added bench and .history to default exclude patterns
- added .env.development to common environment files
- added form as an harmless attribute for secret detectors
- fixed ui bug for --list-all flag
- missing warning will now only warn first issue instead of all usages

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: fine-facts-dress.md,slow-buttons-grab.md,solid-frogs-sing.md -->
## 2026-05-13

### Highlights
- does not include default excludes keys to list-all flag
- trimmed context for json output
- added SLOW_MO to default exclude list

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: gentle-sheep-feel.md -->
## 2026-05-04

### Highlights
- added --list-all flag to view all environment variables found in codebase

### Package Releases
- dotenv-diff: minor

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | minor

<!-- changesets: three-tools-attack.md -->
## 2026-04-24

### Highlights
- fixed false warning in sveltekit alias

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: eighty-hornets-shop.md,fresh-eels-follow.md,spotty-owls-cheat.md,twelve-clouds-add.md -->
## 2026-04-23

### Highlights
- fix env handle windows styled line endings
- fixed false warning an type=password
- fixed nested env path
- fixed warning on unsued dynamic sveltekit variables

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: chilly-lands-dance.md,fair-places-care.md,huge-kings-make.md,kind-onions-invent.md,sunny-eyes-admire.md -->
## 2026-03-29

### Highlights
- added more patterns to DEFAULT_EXCLUDE_PATTERNS
- ignore minified lines for env usage
- removed warning on detecting http URLs
- improved source secret detection for JSX props
- added more default exclude keys

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: common-ways-stare.md,cyan-states-fall.md,empty-squids-try.md,olive-carrots-share.md,quiet-news-spend.md,sparkly-places-allow.md,sunny-jeans-wish.md -->
## 2026-03-28

### Highlights
- added CI, GITHUB_ACTIONS and INIT_CWD to default ignore keys
- added TZ to default exclude keys
- fix false positive secret warnings on charset/alphabet strings
- replaced severity with reason for secret detection output
- made suspicious keys more loose
- skip minified files in secret detection
- fixed ui space issue if key is too long

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: tough-hornets-hammer.md -->
## 2026-03-27

### Highlights
- fixed ui bug for framework warnings

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: slimy-jokes-know.md,smart-planes-wash.md -->
## 2026-03-27

### Highlights
- fixed false warning in sveltekit config files
- sveltekit object destructering from env

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: forty-zoos-sell.md,icy-beers-eat.md,late-sides-wonder.md,salty-doors-think.md,smooth-cats-guess.md,tough-radios-obey.md -->
## 2026-03-22

### Highlights
- Case sensitive for glob pattern fix
- removed extra space efter framework warnings
- fixed interactive prompt may run in non-TTY environments
- Setup vitest package
- Fixed expire date calculation may be off by one day due to timezone parsing
- added more label width

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: brown-chicken-look.md -->
## 2026-03-18

### Highlights
- Added support for lint-staged

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: long-squids-warn.md -->
## 2026-03-17

### Highlights
- Fixed readme links

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

<!-- changesets: neat-bars-sleep.md,tangy-ideas-mate.md -->
## 2026-03-17

### Highlights
- Updated dependencies and release scripts for all packages.
- fixed preserve nested example paths

### Package Releases
- dotenv-diff: patch

### Full Changelog
Package | Release type
--- | ---
dotenv-diff | patch

Combined release notes for the monorepo. Internal @repo packages are excluded from this log.
