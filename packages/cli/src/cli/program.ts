import { Command } from 'commander';
import { getPackageVersion } from '../core/helpers/getPackageVersion.js';

/**
 * Creates the command-line program for dotenv-diff.
 * @returns The configured commander program instance
 */
export function createProgram() {
  return (
    new Command()
      .name('dotenv-diff')
      .description(
        'Scan your codebase for environment variable usage and compare .env files',
      )
      .version(
        getPackageVersion(),
        '-v, --version',
        'Show the installed version',
      )
      .allowExcessArguments(true)

      // Files & input
      .option('--env <file>', 'Path to a specific .env file')
      .option('--example <file>', 'Path to a specific .env.example file')
      .option(
        '--files <patterns>',
        'Comma-separated file patterns to scan (completely replaces default patterns)',
      )
      .option(
        '--include-files <patterns>',
        'Comma-separated file patterns to ADD to default scan patterns (extends default)',
      )
      .option(
        '--exclude-files <patterns>',
        'Comma-separated file patterns to exclude from scan',
      )
      .option(
        '--matrix [files...]',
        'Compare 2+ env files as a key matrix (auto-discovers all .env* files if none given)',
      )

      // Comparison & checks
      .option('--compare', 'Compare .env and .env.example files')
      .option('--check-values', 'Compare actual values if example has values')
      .option(
        '--only <categories>',
        'Comma-separated categories to only run (missing,extra,empty,duplicate,gitignore)',
      )
      .option('--strict', 'Enable fail on warnings')

      // Filtering
      .option('--ignore <keys>', 'Comma-separated list of keys to ignore')
      .option(
        '--ignore-regex <pattern>',
        'Regex pattern to ignore matching keys',
      )

      // Usage & scanning
      .option('--scan-usage', 'Scan codebase for environment variable usage')
      .option(
        '--show-unused',
        'List variables that are defined in .env but not used in code',
      )
      .option(
        '--no-show-unused',
        'Do not list variables that are defined in .env but not used in code',
      )
      .option(
        '--list-all',
        'List all unique environment variable keys found in codebase',
      )

      // Validation & warnings
      .option(
        '--secrets',
        'Enable secret detection during scan (enabled by default)',
      )
      .option(
        '--no-secrets',
        'Disable secret detection during scan (enabled by default)',
      )
      .option(
        '--ignore-urls <urls>',
        'Comma-separated URLs to ignore in secret scan',
      )
      .option(
        '--uppercase-keys',
        'Enable uppercase key validation (enabled by default)',
      )
      .option('--no-uppercase-keys', 'Disable uppercase key validation')
      .option(
        '--expire-warnings',
        'Enable expiration date warnings for environment variables (enabled by default)',
      )
      .option('--no-expire-warnings', 'Disable expiration date warnings')
      .option(
        '--inconsistent-naming-warnings',
        'Enable inconsistent naming pattern warnings (enabled by default)',
      )
      .option(
        '--no-inconsistent-naming-warnings',
        'Disable inconsistent naming pattern warnings',
      )
      .option(
        '--comment-warnings',
        'Warn about .env.example keys that lack a documenting # comment',
      )
      .option(
        '--drift-warnings',
        'Warn about keys that are in .env but not in .env.example (enabled by default)',
      )
      .option(
        '--no-drift-warnings',
        'Disable drift warnings for keys that are in .env but not in .env.example',
      )
      .option(
        '--suggest',
        'Suggest the closest existing key for likely typos (enabled by default)',
      )
      .option(
        '--no-suggest',
        'Disable "did you mean" typo suggestions for missing keys',
      )

      // Fixes & automation
      .option(
        '--fix',
        'Automatically fix common issues: remove duplicates, add missing keys',
      )
      .option(
        '--allow-duplicates',
        'Do not warn about duplicate keys in .env* files',
      )
      .option('--init', 'Create a sample dotenv-diff.config.json file')
      .option(
        '--baseline',
        'Set current codebase state as baseline for future comparisons',
      )
      .option(
        '--ci',
        'Run non-interactively and never create missing files (--fix still applies)',
      )
      .option('-y, --yes', 'Run non-interactively and answer Yes to prompts')

      // Output
      .option('--json', 'Output results in JSON format')
      .option('--color', 'Force colored output')
      .option('--no-color', 'Disable colored output')
      .option(
        '--github-annotations',
        'Emit GitHub Actions annotations for scan findings',
      )
      .option('--show-stats', 'Show statistics')
      .option('--no-show-stats', 'Do not show statistics')

      // Information
      .option(
        '--explain <key>',
        'Show where a specific key is defined, used, and its status',
      )
  );
}
