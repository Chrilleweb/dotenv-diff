import type { Command } from 'commander';
import fs from 'fs';
import path from 'path';
import { normalizeOptions } from '../config/options.js';
import { discoverEnvFiles } from '../services/envDiscovery.js';
import { envPairing } from '../services/envPairing.js';
import { promptEnsureFiles } from '../commands/prompts/promptEnsureFiles.js';
import { compareMany } from '../commands/compare.js';
import type {
  CompareJsonEntry,
  ComparisonOptions,
  Options,
  RawOptions,
  ExitResult,
} from '../config/types.js';
import { scanUsage } from '../commands/scanUsage.js';
import { explainKey } from '../commands/explain.js';
import { runMatrix } from '../commands/matrix.js';
import { printErrorNotFound } from '../ui/compare/printErrorNotFound.js';
import { setupGlobalConfig } from '../ui/shared/setupGlobalConfig.js';
import { loadConfig } from '../config/loadConfig.js';
import { DEFAULT_ENV_FILE } from '../config/constants.js';

/**
 * handleMissingFiles result
 */
interface ExitDecision extends ExitResult {
  /** Indicates if the process should exit */
  shouldExit: boolean;
}

/**
 * Run the CLI program
 * @param program The commander program instance
 * @returns void
 */
export async function run(program: Command): Promise<void> {
  program.parse(process.argv);

  // Load and normalize options
  const cliOptions = getExplicitCliOptions(program);

  // Handle --init flag
  if (await handleInitFlag(cliOptions)) return;

  // Merge CLI options with config file options
  const mergedRawOptions = loadConfig(cliOptions);

  // Normalize merged options
  const opts = normalizeOptions(mergedRawOptions);

  // set up global config (e.g. chalk for noColor)
  setupGlobalConfig(opts);

  // Route to the selected command and set the exit code once
  const { exitWithError } = await runCommand(opts);
  setExitCode(exitWithError);
}

/**
 * Run the command selected by the options:
 * --explain, --matrix, --compare, or scan mode (default).
 * @param opts - Normalized options
 * @returns Whether to exit with an error code
 */
async function runCommand(opts: Options): Promise<ExitResult> {
  if (opts.explain) return explainKey({ ...opts, key: opts.explain });
  if (opts.matrix) return runMatrix({ ...opts, files: opts.matrixFiles });
  if (opts.compare) return runCompareMode(opts);
  return runScanMode(opts);
}

/**
 * Get only the options the user actually passed on the command line.
 * Commander fills in defaults (e.g. a lone `--no-x` flag defaults `x` to true),
 * and those must not override values from dotenv-diff.config.json.
 * @param program - The parsed commander program instance
 * @returns Options whose value did not come from a commander default
 */
function getExplicitCliOptions(program: Command): RawOptions {
  return Object.fromEntries(
    Object.entries(program.opts()).filter(
      ([key]) => program.getOptionValueSource(key) !== 'default',
    ),
  );
}

/**
 * Set the process exit code without terminating the process.
 * Calling process.exit() directly can truncate stdout when it is a pipe,
 * because pending asynchronous writes (e.g. large --json output) are dropped.
 * Letting the event loop drain lets Node exit with this code once all output
 * has been flushed.
 * @param exitWithError - Whether the process should exit with code 1
 */
function setExitCode(exitWithError: boolean): void {
  process.exitCode = exitWithError ? 1 : 0;
}

/**
 * Run scan-usage mode (default behavior)
 * @param opts - Normalized options
 * @returns Whether to exit with an error code
 */
async function runScanMode(opts: Options): Promise<ExitResult> {
  return scanUsage({
    ...opts,
    envPath: resolveEnvPath(opts.envFlag),
    examplePath: opts.exampleFlag,
  });
}

/**
 * Run compare mode
 * @param opts - Normalized options
 * @returns Whether to exit with an error code
 */
async function runCompareMode(opts: Options): Promise<ExitResult> {
  // Handle direct file comparison (both --env and --example specified)
  if (opts.envFlag && opts.exampleFlag) {
    return runDirectFileComparison(opts);
  }

  // Handle auto-discovery comparison
  return runAutoDiscoveryComparison(opts);
}

/**
 * Compare two specific files directly
 * @param opts - Normalized options
 * @returns Whether to exit with an error code
 */
async function runDirectFileComparison(opts: Options): Promise<ExitResult> {
  // Type guard ensures both flags are defined
  if (!opts.envFlag || !opts.exampleFlag) {
    outputResults([], opts);
    return { exitWithError: true };
  }

  const envExists = fs.existsSync(opts.envFlag);
  const exExists = fs.existsSync(opts.exampleFlag);

  // Handle missing files
  if (!envExists || !exExists) {
    const result = await handleMissingFiles(
      opts,
      opts.envFlag,
      opts.exampleFlag,
    );
    if (result.shouldExit) {
      outputResults([], opts);
      return { exitWithError: result.exitWithError };
    }
  }

  // Perform comparison
  const report: CompareJsonEntry[] = [];
  const result = await compareMany(
    [
      {
        envName: path.basename(opts.envFlag),
        envPath: opts.envFlag,
        examplePath: opts.exampleFlag,
      },
    ],
    buildCompareOptions(opts, report),
  );

  outputResults(report, opts);
  return result;
}

/**
 * Compare using auto-discovery
 * @param opts - Normalized options
 * @returns Whether to exit with an error code
 */
async function runAutoDiscoveryComparison(opts: Options): Promise<ExitResult> {
  // Discover available env files
  const discovery = discoverEnvFiles({
    cwd: opts.cwd,
    envFlag: opts.envFlag ?? null,
    exampleFlag: opts.exampleFlag ?? null,
  });

  // Ensure required files exist or prompt to create them
  const initResult = await promptEnsureFiles({
    cwd: discovery.cwd,
    primaryEnv: discovery.primaryEnv,
    primaryExample: discovery.primaryExample,
    alreadyWarnedMissingEnv: discovery.alreadyWarnedMissingEnv,
    isYesMode: opts.isYesMode,
    isCiMode: opts.isCiMode,
  });

  if (initResult.shouldExit) {
    outputResults([], opts);
    return { exitWithError: initResult.exitCode !== 0 };
  }

  // Compare all discovered pairs
  const pairs = envPairing(discovery);
  const report: CompareJsonEntry[] = [];
  const result = await compareMany(pairs, buildCompareOptions(opts, report));

  outputResults(report, opts);
  return result;
}

/**
 * Handle missing files in CI vs interactive mode
 * @param opts - Normalized options
 * @param envFlag - Path to the .env file
 * @param exampleFlag - Path to the example file
 * @returns Result indicating if process should exit and with what error code
 */
async function handleMissingFiles(
  opts: Options,
  envFlag: string,
  exampleFlag: string,
): Promise<ExitDecision> {
  const envExists = fs.existsSync(envFlag);
  const exExists = fs.existsSync(exampleFlag);

  if (opts.isCiMode) {
    // In CI mode, just show errors and exit
    printErrorNotFound(envExists, exExists, envFlag, exampleFlag);
    return { shouldExit: true, exitWithError: true };
  } else {
    // Interactive mode - try to prompt for file creation
    const result = await promptEnsureFiles({
      cwd: opts.cwd,
      primaryEnv: envFlag,
      primaryExample: exampleFlag,
      alreadyWarnedMissingEnv: false,
      isYesMode: opts.isYesMode,
      isCiMode: opts.isCiMode,
    });

    if (result.shouldExit) {
      return { shouldExit: true, exitWithError: result.exitCode !== 0 };
    }
  }

  return { shouldExit: false, exitWithError: false };
}

/**
 * Build options object for compareMany function
 * @param opts - Normalized options
 * @param report - Array to collect JSON report entries
 * @returns ComparisonOptions object
 */
function buildCompareOptions(
  opts: Options,
  report: CompareJsonEntry[],
): ComparisonOptions {
  return {
    ...opts,
    collect: (e: CompareJsonEntry) => report.push(e),
  };
}

/**
 * Handle the --init flag to create a sample config file
 * @param cliOptions - The CLI options parsed by commander
 * @returns Whether the init process was handled
 */
async function handleInitFlag(cliOptions: RawOptions): Promise<boolean> {
  if (cliOptions.init) {
    const { runInit } = await import('../commands/init.js');
    const { exitWithError } = await runInit();
    setExitCode(exitWithError);
    return true;
  }
  return false;
}

/**
 * Resolve the environment file path based on the flag or default
 * @param envFlag - Optional environment file path from CLI flag
 * @returns The resolved env file path or undefined
 */
function resolveEnvPath(
  envFlag: string | boolean | undefined,
): string | undefined {
  if (typeof envFlag === 'string') {
    return envFlag;
  }

  if (fs.existsSync(DEFAULT_ENV_FILE)) {
    return DEFAULT_ENV_FILE;
  }

  return undefined;
}

/**
 * Output results to console if in JSON mode
 * @param report - The comparison report entries
 * @param opts - Normalized options
 */
function outputResults(report: CompareJsonEntry[], opts: Options): void {
  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  }
}
