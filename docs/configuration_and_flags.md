# Configuration

dotenv-diff can be configured using CLI flags or a configuration file.
CLI flags always take precedence over configuration file values.

## Table of Contents

### General Flags

- [--init](#configuration-file)
- [--env](#--env-file)
- [--example](#--example-file)
- [--allow-duplicates](#--allow-duplicates)
- [--ignore](#--ignore-keys)
- [--ignore-regex](#--ignore-regex-patterns)
- [--fix](#--fix)
- [--json](#--json)
- [--github-annotations](#--github-annotations)
- [--baseline](#--baseline)
- [--color](#--color)
- [--no-color](#--no-color)
- [--ci](#--ci)
- [--yes](#-y---yes)
- [--version](#-v---version)

### File Scanning Flags

- [--files](#--files-patterns)
- [--include-files](#--include-files-patterns)
- [--exclude-files](#--exclude-files-patterns)

### Display Options

- [--list-all](#--list-all)
- [--explain](#--explain-key)
- [--show-unused](#--show-unused)
- [--no-show-unused](#--no-show-unused)
- [--show-stats](#--show-stats)
- [--no-show-stats](#--no-show-stats)

### Validation Flags

- [--strict](#--strict)
- [--secrets](#--secrets)
- [--no-secrets](#--no-secrets)
- [--ignore-urls](#--ignore-urls-list)
- [--uppercase-keys](#--uppercase-keys)
- [--no-uppercase-keys](#--no-uppercase-keys)
- [--expire-warnings](#--expire-warnings)
- [--no-expire-warnings](#--no-expire-warnings)
- [--inconsistent-naming-warnings](#--inconsistent-naming-warnings)
- [--no-inconsistent-naming-warnings](#--no-inconsistent-naming-warnings)
- [--comment-warnings](#--comment-warnings)
- [--no-drift-warnings](#--no-drift-warnings)
- [--suggest](#--suggest)
- [--no-suggest](#--no-suggest)

### Comparison Flags

- [--compare](#--compare)
- [--check-values](#--check-values)
- [--only](#--only-list)
- [--matrix](#--matrix-files)

## Configuration file

You can generate a default configuration file using the `--init` flag:

```bash
dotenv-diff --init
```

This creates a `dotenv-diff.config.json` file in the project root with an example configuration

> **Note:** You can use all CLI flags in the config file

## General Flags

### `--env <file>`

Path to a specific `.env` file (default: `.env`).

When `--env` is not specified, dotenv-diff automatically scans for the first matching file from the following list of default candidates (in order):

| File | Purpose |
|---|---|
| `.env` | Primary environment file |
| `.env.example` | Template / reference file |
| `.env.local` | Local overrides (not committed) |
| `.env.production` | Production-specific values |
| `.env.development` | Development-specific values |
| `.env.schema` | Schema / type definitions for env vars |

If none of these files exist, dotenv-diff will still scan your codebase for environment variable usage but will not compare results against an env file. In interactive mode you will be prompted to create one.

Example usage:

```bash
dotenv-diff --env .env.production
```

This is the `.env` file that will be compared against your codebase.

Commonly used together with the `--compare` flag:

```bash
dotenv-diff --compare --env .env.production --example .env.example
```

This compares the specified `.env.production` file against the `.env.example` file.

Usage in the configuration file:

```json
{
  "env": ".env.production"
}
```

### `--example <file>`

Path to the example `.env` file.

Example usage:

```bash
dotenv-diff --example .env.test
```

This can also be used as the `.env` file that will be compared against your codebase. (The `--example` flag will override the `--env` flag if both are provided.)

Again, this is also commonly used with the `--compare` flag:

```bash
dotenv-diff --compare --env .env.production --example .env.test
```

This compares the specified `.env.production` file against the `.env.test` file.

Usage in the configuration file:

```json
{
  "example": ".env.test"
}
```

In short, `--env` defines the runtime environment file, while `--example` defines the reference file used for comparison.

### `--allow-duplicates`

Allows duplicate keys in `.env` files without throwing a warning (or error in strict mode).

Example usage:

```bash
dotenv-diff --allow-duplicates
```

This is useful when you have legitimate reasons for duplicate keys in your environment files.

This flag can also be used together with the `--compare` flag:

Usage in the configuration file:

```json
{
  "allowDuplicates": true
}
```

### `--ignore <keys>`

Specify a comma-separated list of keys to ignore during the comparison. These are added on top of the default ignored keys listed below.

#### Default ignored keys

The following keys are **ignored by default** — you don't need to list them in `--ignore`. They are variables typically injected by the OS, the runtime, the framework, or CI, so they are used in code but should never be documented in a `.env` file:

**OS / shell:** `PWD`, `INIT_CWD`, `TZ`, `PATH`, `HOME`, `USER`, `SHELL`, `LANG`, `TMP`, `TEMP`, `TMPDIR`

**Node / server runtime:** `NODE_ENV`, `NODE_PATH`, `PORT`

**Framework (Vite, etc.):** `VITE_MODE`, `MODE`, `BASE_URL`, `PROD`, `DEV`, `SSR`, `SLOW_MO`

**Generic CI flags:** `CI`, `CONTINUOUS_INTEGRATION`, `BUILD_NUMBER`, `BUILD_ID`, `VERCEL`, `NETLIFY`, `GITLAB_CI`, `CIRCLECI`, `BUILDKITE`, `DRONE`, `TRAVIS`, `APPVEYOR`, `TEAMCITY_VERSION`, `JENKINS_URL`

In addition, CI-injected variables that arrive in large, predictable provider-specific families are matched by prefix and **also ignored by default**:

| Prefix | Provider | Examples |
| --- | --- | --- |
| `GITHUB_*` | GitHub Actions | `GITHUB_SHA`, `GITHUB_REF_NAME`, `GITHUB_RUN_ID`, `GITHUB_ACTIONS` |
| `RUNNER_*` | GitHub Actions runner | `RUNNER_OS`, `RUNNER_TEMP` |
| `VERCEL_*` | Vercel | `VERCEL_ENV`, `VERCEL_URL`, `VERCEL_GIT_COMMIT_SHA` |
| `CI_*` | GitLab CI | `CI_COMMIT_SHA`, `CI_PIPELINE_ID` |
| `CIRCLE_*` | CircleCI | `CIRCLE_SHA1`, `CIRCLE_BRANCH` |

This is useful when you have certain environment variables that are expected to differ between environments and you want to exclude them from the comparison.

Example usage:

```bash
dotenv-diff --ignore SECRET_KEY,API_TOKEN
```

This flag can also be used together with the `--compare` flag:

Usage in the configuration file:

```json
{
  "ignore": ["SECRET_KEY", "API_TOKEN"]
}
```

### `--ignore-regex <patterns>`

Specify a comma-separated list of regex patterns to ignore keys matching those patterns during the comparison.

This is useful when you have patterns of environment variable names that are expected to differ between environments and you want to exclude them from the comparison.

Example usage:

```bash
dotenv-diff --ignore-regex SECRET_,API_
```

This flag can also be used together with the `--compare` flag:

Usage in the configuration file:

```json
{
  "ignoreRegex": ["SECRET_", "API_"]
}
```

### `--fix`

Automatically fix issues found during the comparison by adding missing keys, remove duplicates and add .env to .gitignore if missing.

Example usage:

```bash
dotenv-diff --fix
```

This flag can also be used together with the `--compare` flag:

Usage in the configuration file:

```json
{
  "fix": true
}
```

### `--json`

Outputs the results in JSON format.

Example usage:

```bash
dotenv-diff --json
```

This flag can also be used together with the `--compare` flag:

Usage in the configuration file:

```json
{
  "json": true
}
```

### `--github-annotations`

Prints scan findings as [GitHub Actions annotations](https://docs.github.com/actions/reference/workflow-commands-for-github-actions), so they show up directly on the lines in the pull request diff.

Findings that fail the run (missing keys, high severity secrets, keys about to expire) become errors. Everything else becomes warnings, or errors together with `--strict`.

Only applies to scan mode (the default). With `--json`, the annotations are written to stderr so stdout stays valid JSON.

You normally do not need this flag yourself: the [dotenv-diff GitHub Action](./git_hooks_ci.md#github-action) sets it for you.

Example usage:

```bash
dotenv-diff --example .env.example --github-annotations
```

Usage in the configuration file:

```json
{
  "githubAnnotations": true
}
```

### `--baseline`

Save the current warning state as a baseline file and exit cleanly.

When this flag is used, dotenv-diff scans as usual, then writes a `dotenv-diff.baseline.json` file in the current working directory.
Future runs automatically load this file and suppress matching existing warnings, so new issues become easier to spot.

`--baseline` is useful when introducing dotenv-diff to an existing codebase with many known warnings.

Example usage:

```bash
dotenv-diff --baseline
```

Use with JSON output:

```bash
dotenv-diff --baseline --json
```

Usage in the configuration file:

```json
{
  "baseline": true
}
```

See [Baseline Workflow](./baseline.md) for recommendations on when to create, refresh, and review baseline entries.

### `--color`

Forces colored output. Colors are on by default in a terminal

Example usage:

```bash
dotenv-diff --color
```

Usage in the configuration file:

```json
{
  "color": true
}
```

### `--no-color`

Disables colored output in the terminal.

Example usage:

```bash
dotenv-diff --no-color
```

Usage in the configuration file:

```json
{
  "noColor": true
}
```

### `--ci`

Run in CI mode: non-interactive.
Disables prompts and never creates missing files. Files are only modified if you also pass [`--fix`](#--fix) explicitly.
Always exits with an error if issues are found. Recommended for CI/CD pipelines.

Example usage:

```bash
dotenv-diff --compare --ci
```

Usage in the configuration file:

```json
{
  "ci": true
}
```

### `-y, --yes`

Run non-interactively and automatically accept all prompts with "yes".
Useful for automation when you want to auto-create missing files or apply fixes without manual confirmation.
Cannot be combined with `--ci` (use one or the other).

Example usage:

```bash
dotenv-diff --compare --fix --yes
```

Usage in the configuration file:

```json
{
  "yes": true
}
```

### `-v, --version`

Print the installed version of dotenv-diff and exit.
Useful when reporting a bug, or to check which version `npx` is actually running in CI.

Example usage:

```bash
dotenv-diff --version
```

This flag is CLI-only and cannot be set in the configuration file.

## File Scanning Flags

> **Note:** Default file patterns: `.js`, `.ts`, `.jsx`, `.tsx`, `.vue`, `.svelte`, `.mjs`, `.mts`, `.cjs`, `.cts`
>
> Docker Compose files (`docker-compose*.yml`/`.yaml`, `compose*.yml`/`.yaml`) are also scanned by default for `${VAR}` interpolation. Other YAML files are not scanned.

### `--files <patterns>`

Specify a comma-separated list of file patterns to scan for environment variable usage.
This **completely replaces** the default file patterns (use `--include-files` to extend instead).
Useful when you want full control over which files are scanned.

Example usage:

```bash
dotenv-diff --files "src/**/*.ts,config/*.js"
```

Usage in the configuration file:

```json
{
  "files": ["src/**/*.ts", "config/*.js"]
}
```

### `--include-files <patterns>`

Specify a comma-separated list of file patterns to **add** to the default scan patterns.
This extends the default patterns rather than replacing them (unlike `--files`).
Useful when you want to include additional file types while keeping the defaults.

Example usage:

```bash
dotenv-diff --include-files "*.config.js,scripts/*.sh"
```

Usage in the configuration file:

```json
{
  "includeFiles": ["*.config.js", "scripts/*.sh"]
}
```

### `--exclude-files <patterns>`

Specify a comma-separated list of file patterns to exclude from scanning.
These patterns are added on top of the built-in default exclude patterns. This is useful when you want to skip additional files or directories that should not be scanned in your project.

Example usage:

```bash
dotenv-diff --exclude-files "tests/**,*.spec.ts"
```

Usage in the configuration file:

```json
{
  "excludeFiles": ["tests/**", "*.spec.ts"]
}
```

dotenv-diff already excludes the following paths by default:

```bash
[
  'node_modules',
  '.sveltekit',
  '.svelte-kit',
  '_actions',
  'dist',
  'build',
  '.next',
  '.nuxt',
  'coverage',
  '.git',
  '.vscode',
  '.idea',
  '.history',
  '.test.',
  '.spec.',
  '__tests__',
  '__mocks__',
  'bench',
  'test',
  'tests',
  'fixtures',
  'fixture',
  'examples',
  'example',
  'samples',
  'sandbox',
  '.turbo',
  '.cache',
  '.output',
  '.vercel',
  '.yarn',
  '.pnpm-store',
  '.parcel-cache',
  '.rollup.cache',
  '.DS_Store'
]
```

Your custom --exclude-files patterns are appended to that list.

Patterns are matched on path boundaries, not as substrings:

- Plain names (`test`, `node_modules`) match a whole directory or file name, so `test` skips `src/test/` but not `src/latest/` or `contest.ts`.
- Paths (`src/legacy`) match that exact sequence of directories.
- File name fragments starting with a dot (`.test.`, `.d.ts`) match within the file name.
- Globs (`tests/**`, `*.spec.ts`) work as usual.

If you later want to scan files from one of the default excluded paths, use `--include-files` or `--files` to explicitly include them.

## Display Options

### `--list-all`

Scans the codebase and prints all unique environment variable names found.

This is useful when you want a quick overview of every environment variable your project references.

The list is sorted alphabetically and deduplicated across all usages.

Example usage:

```bash
dotenv-diff --list-all
```

Usage in the configuration file:

```json
{
  "listAll": true
}
```

---

### `--explain <key>`

Shows a detailed breakdown of a single environment variable: where it is defined in env files, where it is used in the codebase, and its overall status.

This is useful for debugging a specific variable — for example when you want to confirm it is defined, find all usage sites, or understand why it is flagged as missing, unused, or ignored.

Example usage:

```bash
dotenv-diff --explain DATABASE_URL
```

The output shows:

- **Key** — the variable name
- **Status** — one of: `ok`, `missing`, `unused`, `ignored`, or `duplicated`
- **Defined in** — which env files the key appears in (e.g. `.env`, `.env.example`)
- **Used in** — file paths and line numbers where the key is referenced in the codebase
- **Checks** — a checklist of whether the key is defined, used, duplicated, and/or ignored

Exits with code `1` when the key is not defined in any env file. An unused or duplicated key is a warning and only exits with `1` under [`--strict`](#--strict) (duplicates are skipped with `--allow-duplicates`). A key matched by `--ignore` / `--ignore-regex` never fails.

Use `--json` together with `--explain` to get the result as structured JSON:

```bash
dotenv-diff --explain DATABASE_URL --json
```

Usage in the configuration file:

```json
{
  "explain": "DATABASE_URL"
}
```

---

### `--show-unused`

List variables that are defined in `.env` but not used in the codebase (enabled by default).
Helps identify environment variables that may be outdated or unnecessary.

Example usage:

```bash
dotenv-diff --show-unused
```

Usage in the configuration file:

```json
{
  "showUnused": true
}
```

### `--no-show-unused`

Do not list variables that are defined in `.env` but not used in code.
Use this flag to hide the unused variables section from the output.

Example usage:

```bash
dotenv-diff --no-show-unused
```

Usage in the configuration file:

```json
{
  "showUnused": false
}
```

### `--show-stats`

Display statistics about the scan or comparison results (enabled by default).
Shows metrics like files scanned, total usages, unique variables, and warnings count.

Example usage:

```bash
dotenv-diff --show-stats
```

Usage in the configuration file:

```json
{
  "showStats": true
}
```

### `--no-show-stats`

Do not display statistics in the output.
Use this flag to hide the statistics section for a cleaner output.

Example usage:

```bash
dotenv-diff --no-show-stats
```

Usage in the configuration file:

```json
{
  "showStats": false
}
```

## Validation Flags

### `--strict`

Enable strict mode: treat all warnings as errors and exit with error code 1.
In strict mode, issues like unused variables, duplicates, secrets, and framework warnings will cause the process to fail.
Useful for enforcing strict environment variable hygiene in CI/CD pipelines.

Example usage:

```bash
dotenv-diff --strict
```

Usage in the configuration file:

```json
{
  "strict": true
}
```

### `--secrets`

Enable secret detection during codebase scan (enabled by default).
Scans your code for hardcoded secrets like API keys, tokens, passwords, and other sensitive values.
Detects high and medium severity secrets that may pose security risks.

Example usage:

```bash
dotenv-diff --secrets
```

Usage in the configuration file:

```json
{
  "secrets": true
}
```

### `--no-secrets`

Disable secret detection during scan.
Use this flag to skip the secret scanning phase and improve scan performance.

Example usage:

```bash
dotenv-diff --no-secrets
```

Usage in the configuration file:

```json
{
  "secrets": false
}
```

### `--ignore-urls <list>`

Specify a comma-separated list of URLs to ignore during secret detection.
Useful for whitelisting known safe URLs that might otherwise be flagged as potential secrets.
Uses case-insensitive substring matching.

Example usage:

```bash
dotenv-diff --ignore-urls https://safesecret
```

Usage in the configuration file:

```json
{
  "ignoreUrls": ["https://example.com", "localhost"]
}
```

### `--uppercase-keys`

Enable validation that environment variable keys follow UPPER*SNAKE_CASE naming convention (enabled by default).
Warns about keys that don't match the pattern `[A-Z0-9*]+` and suggests properly formatted alternatives.
Helps maintain consistent naming conventions across your environment files.

Example usage:

```bash
dotenv-diff --uppercase-keys
```

Usage in the configuration file:

```json
{
  "uppercaseKeys": true
}
```

### `--no-uppercase-keys`

Disable uppercase key validation.
Use this flag if your project uses different naming conventions for environment variables.

Example usage:

```bash
dotenv-diff --no-uppercase-keys
```

Usage in the configuration file:

```json
{
  "uppercaseKeys": false
}
```

### `--expire-warnings`

Enable detection of expiration dates for environment variables (enabled by default).
Detects `@expire` or `# @expire YYYY-MM-DD` comments in `.env` files and warns when variables are approaching or past their expiration date.
Useful for managing temporary API keys, tokens, or time-sensitive credentials.

Example usage:

```bash
dotenv-diff --expire-warnings
```

Usage in the configuration file:

```json
{
  "expireWarnings": true
}
```

### `--no-expire-warnings`

Disable expiration date warnings.
Use this flag to skip checking for `@expire` annotations in environment files.

Example usage:

```bash
dotenv-diff --no-expire-warnings
```

Usage in the configuration file:

```json
{
  "expireWarnings": false
}
```

### `--inconsistent-naming-warnings`

Detects inconsistent naming patterns in environment variable keys (enabled by default). This helps identify keys that are semantically the same but use different formatting styles (e.g., `API_KEY` vs `APIKEY`, `DATABASE_URL` vs `DATABASEURL`). The tool compares keys and warns when they match after removing underscores, suggesting the snake_case version as the standard.

Use this to maintain consistent naming conventions across your environment variables and avoid confusion.

Example usage:

```bash
dotenv-diff --inconsistent-naming-warnings
```

Usage in the configuration file:

```json
{
  "inconsistentNamingWarnings": true
}
```

### `--no-inconsistent-naming-warnings`

Disable inconsistent naming pattern warnings.

Example usage:

```bash
dotenv-diff --no-inconsistent-naming-warnings
```

Usage in the configuration file:

```json
{
  "inconsistentNamingWarnings": false
}
```

### `--comment-warnings`

Warn about `.env.example` keys that lack a documenting comment (disabled by default — opt in with this flag).

A well documented `.env.example` is the fastest onboarding for a new contributor.

A key counts as **documented** when either:

- a `#` comment sits on the line **directly above** it, or
- it has an **inline** `#` comment after the value.

```dotenv
# Stripe webhook signing secret (dashboard.stripe.com/webhooks)
STRIPE_WEBHOOK_SECRET=      # ✓ documented (comment above)
PORT=3000 # server port     # ✓ documented (inline comment)
API_KEY=                    # ✗ reported (undocumented)
```

Undocumented keys are listed in the console output and in JSON (`commentWarnings`), count toward the [health score](./capabilities.md), can be suppressed with a [baseline](./baseline.md) (`comment` rule), and cause a non-zero exit under [`--strict`](#--strict).

> Note: the rule is intentionally simple. A shared section header (e.g. `# === Database ===`) counts only for the first key directly beneath it, so keys further down may still be reported.

Example usage:

```bash
dotenv-diff --comment-warnings
```

Usage in the configuration file:

```json
{
  "commentWarnings": true
}
```

See [Comment Warnings](./comment_warnings.md) for more details.

### `--no-drift-warnings`

Disable drift warnings between your `.env` and `.env.example` (enabled by default).

A scan compares your code against a single file — so without this check the example file is never held up against the values you actually run with. Drift warnings close that gap: any key set in an env file but **missing from the example that documents it** is reported.

```dotenv
# .env
DATABASE_URL=postgres://localhost
STRIPE_SECRET=sk_test_123     # ✗ reported (not in .env.example)

# .env.example
DATABASE_URL=
```

The check is one-directional on purpose: keys documented in the example but not set locally are normal during development, and [`--compare`](#--compare) already reports them. Keys marked [`@optional`](./optional_keys.md) in the env file are skipped.

The env file checked is the one the scan compared against, so use [`--env`](#--env-file) to target another. The exception is a scan that fell through to comparing against `.env.example` itself (no `.env` present): the env file beside it is used, so `.env.local` is still checked.

The pair is resolved with the same suffix convention as `--compare` (`.env.production` → `.env.example.production`, falling back to `.env.example`). Any accepted example name works, so `.env.local` against `.env.sample` pairs up too.

Drift keys are listed in the console output and in JSON (`driftWarnings`, each carrying `envFile` and `exampleFile`). They count toward the [health score](./capabilities.md), can be suppressed with a [baseline](./baseline.md) (`drift` rule), respect [`--ignore`](#--ignore-keys), and cause a non-zero exit under [`--strict`](#--strict).

Example usage:

```bash
dotenv-diff --no-drift-warnings
```

Usage in the configuration file:

```json
{
  "driftWarnings": false
}
```

See [Drift Warnings](./drift_warnings.md) for more details.

### `--suggest`

Suggests the closest existing key when a missing variable looks like a typo (enabled by default). Missing entries are annotated with a `→ did you mean DATABAS_URL?` hint by cross-referencing the missing key against the keys that already exist (defined keys in scan mode, extra keys in compare mode). Only close matches are shown, and suggestions never change the exit code or health score.

Example usage:

```bash
dotenv-diff --suggest
```

Usage in the configuration file:

```json
{
  "suggest": true
}
```

### `--no-suggest`

Disable "did you mean" typo suggestions for missing keys.

Example usage:

```bash
dotenv-diff --no-suggest
```

Usage in the configuration file:

```json
{
  "suggest": false
}
```

# Comparison Flags

This is flags related to comparing two `.env` files.
And can only be used in combination with the `--compare` flag.

### `--compare`

Explicitly enables the comparison between the specified `.env` file and the example `.env` file.

Example usage:

```bash
dotenv-diff --compare
```

This flag is useful when you want to ensure that your runtime environment file matches the structure of your example file.

- If one of the compare files is missing (for example `.env` or `.env.example`), `dotenv-diff` prompts you to create it from the other file in interactive mode.
- With `--yes`, the missing file is created automatically without prompting.
- With `--ci`, prompts are disabled and files are never created, which will cause the process to exit with an error if the required files are missing.

Usage in the configuration file:

```json
{
  "compare": true
}
```

### `--check-values`

Compare not only the keys but also the values of the environment variables between the two files.

This flag can only be used in combination with the `--compare` flag.

Example usage:

```bash
dotenv-diff --compare --check-values
```

Usage in the configuration file:

```json
{
  "checkValues": true
}
```

### `--only <list>`

Specify a comma-separated list of keys to exclusively check in the comparison.

Example usage:

```bash
dotenv-diff --compare --only missing,duplicate
```

This flag can only be used in combination with the `--compare` flag.

`--only` accepts the following values:

- `missing`: Check for missing keys in the runtime `.env` file compared to the example file.
- `extra`: Check for extra keys in the runtime `.env` file that are not present in the example file.
- `empty`: Check for keys that have empty values in the runtime `.env` file.
- `duplicate`: Check for duplicate keys in either of the `.env` files.
- `gitignore`: check if the `.env` file is listed in `.gitignore`.

Usage in the configuration file:

```json
{
  "only": ["missing", "duplicate"]
}
```

### `--matrix [files...]`

Compares 2+ env files side-by-side as a key-presence matrix, instead of a 1:1 `--env`/`--example` comparison.
Unlike `--compare`, there is no reference file — every file is an equal column, which makes it useful for spotting drift between environments (e.g. `.env.production` vs `.env.staging` vs `.env.example`).

With no file names, it auto-discovers every `.env*` file in the current directory:

```bash
dotenv-diff --matrix
```

With explicit file names, only those files are compared (replaces auto-discovery):

```bash
dotenv-diff --matrix .env.production .env.staging .env.example
```

Combine with `--check-values` to also flag keys whose value differs between files, and with `--ignore`/`--ignore-regex` to exclude expected per-environment keys.

`--matrix` is a standalone mode (like `--explain`): it does not require `--compare` and ignores `--only`, `--fix`, and gitignore checks, since those are specific to the 1:1 env/example comparison.

Exits with code `1` if any key is missing from at least one file (or mismatched with `--check-values`), and `0` when every file matches exactly.

See [Matrix Comparison](./matrix.md) for full output examples and JSON shape.
