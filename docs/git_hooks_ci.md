# Git Hooks and CI/CD

`dotenv-diff` is a CLI-first tool and does not manage git hooks or CI workflows by itself.

Instead, it is built to integrate cleanly with your existing tooling, such as Husky pre-commit hooks and GitHub Actions.

## Using dotenv-diff as a pre-commit hook

Running `dotenv-diff` before each commit helps catch missing, unused, and misused environment variables early.

A common setup is to use Husky to run `dotenv-diff`:

![Husky + dotenv-diff Example](./assets/husky-dotenv-diff.png)

```json
{
  "scripts": {
    "dotenv-diff": "dotenv-diff --example .env.example"
  }
}
```

Best practice if to set the example file to `.env.example` (default is `.env`) to ensure you are validating against your reference file.

## GitHub Action

The easiest way to run `dotenv-diff` in CI is the official GitHub Action. Findings show up as annotations directly on the lines in the pull request diff:

`.github/workflows/dotenv-diff.yml`

```yaml
name: dotenv-diff

on: [pull_request]

permissions:
  contents: read

jobs:
  env-validation:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v6
        with:
          node-version: 22
      - uses: Chrilleweb/dotenv-diff@v1
        with:
          args: --example .env.example --strict
```

No `npm ci` is needed: the action runs `dotenv-diff` from npm.

### Inputs

| Input               | Default  | Description                                                                        |
| ------------------- | -------- | ---------------------------------------------------------------------------------- |
| `version`           | `latest` | The `dotenv-diff` version to run, e.g. `3.7.0`. Pin it for reproducible runs.      |
| `working-directory` | `.`      | Directory to scan, relative to the repository root. Useful in monorepos.           |
| `args`              | `''`     | Extra CLI flags, separated by spaces. Values cannot contain spaces or need quotes. |

The action always runs with `--ci` and [`--github-annotations`](./configuration_and_flags.md#--github-annotations). A `dotenv-diff.config.json` in the working directory is picked up as usual.

The job fails when `dotenv-diff` exits with code `1`, i.e. on errors, or on warnings with `--strict`.

> GitHub shows at most 10 error and 10 warning annotations per step. Errors are always reported first. The full report is in the job log.

### Monorepo example

```yaml
- uses: Chrilleweb/dotenv-diff@v1
  with:
    working-directory: apps/web
    args: --example .env.example --include-files ../../packages/**/*
```

## Running dotenv-diff in GitHub Actions without the action

You can also run the CLI yourself:

```yaml
name: dotenv-diff

on: [pull_request]

jobs:
  env-validation:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - uses: actions/setup-node@v6
      - run: npm ci
      - run: npx dotenv-diff --example .env.example --strict --github-annotations
```

## Why use this in hooks and CI

- Prevent commits that introduce undocumented environment variables
- Catch framework-specific env usage issues early
- Keep `.env.example` accurate across contributors and pull requests

## Best practices

- Use `--example` to validate against your reference file
- Use `--strict` in CI for fail-fast behavior on warnings
- Keep hook checks fast and predictable
- Pair with monorepo patterns (`--include-files`) where relevant

---
