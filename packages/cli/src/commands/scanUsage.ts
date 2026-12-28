import { scanCodebase } from '../services/scanCodebase.js';
import type {
  ScanUsageOptions,
  ExitResult,
  ComparisonFile,
  ScanResult,
} from '../config/types.js';
import { determineComparisonFile } from '../core/scan/determineComparisonFile.js';
import { computeExitDecision } from '../core/scan/computeExitDecision.js';
import { computeScanStats } from '../core/scan/computeScanStats.js';
import { printScanResult } from '../ui/scan/printScanResult.js';
import { scanJsonOutput } from '../ui/scan/scanJsonOutput.js';
import { printMissingExample } from '../ui/scan/printMissingExample.js';
import { processComparisonFile } from '../services/processComparisonFile.js';
import { printComparisonError } from '../ui/scan/printComparisonError.js';
import { frameworkValidator } from '../core/frameworks/frameworkValidator.js';
import { checkGitignoreStatus } from '../services/git.js';
import { promptNoEnvScenario } from './prompts/promptNoEnvScenario.js';
import {
  loadBaselineFile,
  applyBaselineEntries,
} from '../baseline/scanBaseline.js';
import { writeBaseline } from '../baseline/writeBaseline.js';
import { printGithubAnnotations } from '../ui/scan/githubAnnotations.js';
import { resolveExampleFile } from '../services/resolveExampleFile.js';
import { resolveFromCwd } from '../core/helpers/resolveFromCwd.js';
import { DEFAULT_ENV_FILE } from '../config/constants.js';

/**
 * Scans the codebase for environment variable usage and compares it with
 * the selected environment file (.env or .env.example).
 *
 * This function performs the following:
 *  - Scans the codebase for used environment variables
 *  - Detects missing variables, unused variables, duplicates, and secrets
 *  - Determines which file to compare against based on CLI flags and config
 *  - Optionally auto-fixes missing keys, duplicate keys, and .gitignore entries
 *  - Validates usage patterns for specific frameworks (Next.js, Vite, etc.)
 *  - Outputs results in JSON or console format
 *  - Returns a boolean indicating whether the process should exit with an error
 *
 * @param {ScanUsageOptions} opts - Scan configuration options
 * @returns {Promise<ExitResult>} Whether the caller should exit with a non-zero code.
 */
export async function scanUsage(opts: ScanUsageOptions): Promise<ExitResult> {
  // If user explicitly passed --example flag, but the file doesn't exist.
  // Checked before scanning so a CI run fails fast instead of scanning first.
  if (printMissingExample(opts)) {
    return { exitWithError: true };
  }

  // Start timing the scan
  const startTime = performance.now();

  // Scan the codebase
  let scanResult = await scanCodebase(opts);

  // Measure duration
  const endTime = performance.now();
  scanResult.stats.duration = (endTime - startTime) / 1000; // Convert to seconds

  const frameworkWarnings = frameworkValidator(
    scanResult.used,
    opts.cwd,
    scanResult.fileContentMap,
  );
  if (frameworkWarnings.length > 0) {
    scanResult.frameworkWarnings = frameworkWarnings;
  }

  // Determine which file to compare against
  const comparisonResolution = await determineComparisonFile(opts);
  let comparedAgainst = '';

  // Store fix information for consolidated display
  let fixApplied = false;
  let fixedKeys: string[] = [];
  let removedDuplicates: string[] = [];
  let gitignoreUpdated = false;

  // Handle no env file found scenario
  let compareFile: ComparisonFile | undefined;

  if (comparisonResolution.type === 'found') {
    compareFile = comparisonResolution.file;
  } else if (
    comparisonResolution.type === 'none' &&
    !opts.isCiMode &&
    !opts.json
  ) {
    const promptResult = await promptNoEnvScenario(opts);
    compareFile = promptResult.compareFile;
  }

  // If comparing against a file, process it
  // fx: if the scan is comparing against .env.example, it will check for missing keys there
  if (compareFile) {
    const result = processComparisonFile(scanResult, compareFile, opts);

    if (result.error) {
      const { exit } = printComparisonError(
        result.error.message,
        result.error.shouldExit,
        opts.json,
      );
      if (exit) return { exitWithError: true };
    } else {
      scanResult = result.scanResult;
      comparedAgainst = compareFile.name;
      fixApplied = result.fix.fixApplied;
      removedDuplicates = result.fix.removedDuplicates;
      fixedKeys = result.fix.addedEnv;
      gitignoreUpdated = result.fix.gitignoreUpdated;
    }
  }

  // Typo suggestions are advisory; drop them entirely when disabled via --no-suggest
  if (!opts.suggest) {
    scanResult.suggestions = [];
  }

  // Recalculate stats after filtering
  scanResult.stats = computeScanStats(scanResult);

  // --baseline: write current warnings as the new baseline and exit cleanly
  if (opts.baseline) {
    return writeBaseline(scanResult, opts.cwd, opts.json);
  }

  // Apply existing baseline suppressions (if any) before output
  const baselineFile = loadBaselineFile(opts.cwd);
  if (baselineFile) {
    scanResult = applyBaselineEntries(scanResult, baselineFile.entries);
    scanResult.stats = computeScanStats(scanResult);
  }

  // JSON output
  if (opts.json) {
    // The console path runs this same check inside printScanResult. Both paths
    // need it, and only one of them ever runs, so it is checked per branch.
    const gitignoreIssue = checkGitignoreStatus({
      cwd: opts.cwd,
    });

    const jsonOutput = scanJsonOutput(
      scanResult,
      comparedAgainst,
      opts.listAll,
      gitignoreIssue,
    );
    console.log(JSON.stringify(jsonOutput, null, 2));

    // stderr keeps stdout valid JSON; GitHub reads workflow commands from both
    if (opts.githubAnnotations) {
      emitGithubAnnotations(scanResult, opts, compareFile, (line) =>
        process.stderr.write(`${line}\n`),
      );
    }

    return computeExitDecision(scanResult, {
      strict: opts.strict,
      hasGitignoreIssue: gitignoreIssue !== null,
    });
  }

  // Console output
  const result = printScanResult(scanResult, opts, comparedAgainst, {
    fixApplied,
    removedDuplicates,
    addedEnv: fixedKeys,
    gitignoreUpdated,
  });

  if (opts.githubAnnotations) {
    emitGithubAnnotations(scanResult, opts, compareFile);
  }

  return { exitWithError: result.exitWithError };
}

/**
 * Prints GitHub Actions annotations for the scan findings (--github-annotations).
 * @param scanResult - The final scan result (after baseline filtering).
 * @param opts - Scan options.
 * @param compareFile - The file the scan compared against, if any.
 * @param write - Output sink for each workflow command line.
 */
function emitGithubAnnotations(
  scanResult: ScanResult,
  opts: ScanUsageOptions,
  compareFile: ComparisonFile | undefined,
  write?: (line: string) => void,
): void {
  const examplePath = opts.examplePath
    ? resolveFromCwd(opts.cwd, opts.examplePath)
    : compareFile
      ? (resolveExampleFile(compareFile.path) ?? undefined)
      : undefined;

  printGithubAnnotations(
    scanResult,
    {
      cwd: opts.cwd,
      strict: opts.strict,
      showUnused: opts.showUnused,
      comparisonPath: compareFile?.path,
      examplePath,
      hasGitignoreIssue:
        checkGitignoreStatus({ cwd: opts.cwd, envFile: DEFAULT_ENV_FILE }) !==
        null,
    },
    write,
  );
}
