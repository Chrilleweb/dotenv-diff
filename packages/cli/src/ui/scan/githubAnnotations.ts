import path from 'path';
import type { ScanResult } from '../../config/types.js';
import {
  DEFAULT_ENV_FILE,
  EXPIRE_THRESHOLD_DAYS,
  URGENT_EXPIRE_DAYS,
} from '../../config/constants.js';
import { normalizePath } from '../../core/helpers/normalizePath.js';

/**
 * A single GitHub Actions annotation (workflow command).
 * @see https://docs.github.com/actions/reference/workflow-commands-for-github-actions
 */
export interface GithubAnnotation {
  /** `error` for findings that fail the run, `warning` for the rest */
  level: 'error' | 'warning';
  /** Short title shown above the message */
  title: string;
  /** The annotation message */
  message: string;
  /** Absolute path, or path relative to the scan cwd */
  file?: string | undefined;
  /** 1-based line number */
  line?: number | undefined;
}

/**
 * Context the annotations need that is not part of {@link ScanResult}.
 */
export interface GithubAnnotationContext {
  /** Directory the scan ran in; usage paths are relative to it */
  cwd: string;
  /** Whether --strict is enabled (every reported warning fails the run) */
  strict: boolean;
  /** Whether unused keys are reported (--show-unused) */
  showUnused: boolean;
  /** Absolute path of the env file the scan compared against */
  comparisonPath?: string | undefined;
  /** Absolute path of the example file documenting the comparison file */
  examplePath?: string | undefined;
  /** Whether a .gitignore issue was detected for .env */
  hasGitignoreIssue: boolean;
}

/**
 * Builds GitHub annotations for every finding of a scan.
 *
 * Levels mirror {@link computeExitDecision}: findings that always fail the run
 * become errors, the rest are warnings (or errors under --strict, where they
 * fail the run too).
 * @param scan - The scan result.
 * @param ctx - Context not contained in the scan result.
 * @returns Annotations with errors first.
 */
export function buildGithubAnnotations(
  scan: ScanResult,
  ctx: GithubAnnotationContext,
): GithubAnnotation[] {
  const soft = ctx.strict ? 'error' : 'warning';
  const comparedName = ctx.comparisonPath
    ? path.basename(ctx.comparisonPath)
    : DEFAULT_ENV_FILE;
  const annotations: GithubAnnotation[] = [];

  // Missing: one annotation per usage, so it lands on the line in the PR diff
  const suggestions = new Map(
    scan.suggestions.map((s) => [s.key, s.didYouMean]),
  );
  for (const variable of scan.missing) {
    const didYouMean = suggestions.get(variable);
    const message =
      `${variable} is used but not defined in ${comparedName}` +
      (didYouMean ? `. Did you mean ${didYouMean}?` : '');
    const usages = scan.used.filter((u) => u.variable === variable);
    if (usages.length === 0) {
      annotations.push({
        level: 'error',
        title: 'Missing environment variable',
        message,
        file: ctx.comparisonPath,
      });
    }
    for (const usage of usages) {
      annotations.push({
        level: 'error',
        title: 'Missing environment variable',
        message,
        file: usage.file,
        line: usage.line,
      });
    }
  }

  for (const secret of scan.secrets) {
    annotations.push({
      level: secret.severity === 'high' ? 'error' : soft,
      title: `Potential secret (${secret.severity})`,
      message: secret.message,
      file: secret.file,
      line: secret.line,
    });
  }

  for (const w of scan.exampleWarnings) {
    annotations.push({
      level: w.severity === 'high' ? 'error' : soft,
      title: `Potential secret in example file (${w.severity})`,
      message: `${w.key}: ${w.message}`,
      file: ctx.examplePath,
    });
  }

  for (const w of scan.expireWarnings) {
    if (w.daysLeft > EXPIRE_THRESHOLD_DAYS) continue;
    const status =
      w.daysLeft <= 0
        ? `expired ${Math.abs(w.daysLeft)} day(s) ago`
        : `expires in ${w.daysLeft} day(s)`;
    annotations.push({
      level: w.daysLeft <= URGENT_EXPIRE_DAYS ? 'error' : soft,
      title: 'Expiring environment variable',
      message: `${w.key} ${status} (${w.date})`,
      file: ctx.comparisonPath,
    });
  }

  for (const w of scan.frameworkWarnings) {
    annotations.push({
      level: soft,
      title: `Framework issue (${w.framework})`,
      message: `${w.variable}: ${w.reason}`,
      file: w.file,
      line: w.line,
    });
  }

  for (const usage of scan.logged) {
    annotations.push({
      level: soft,
      title: 'Environment variable logged',
      message: `${usage.variable} is logged to the console`,
      file: usage.file,
      line: usage.line,
    });
  }

  if (ctx.showUnused) {
    for (const key of scan.unused) {
      annotations.push({
        level: soft,
        title: 'Unused environment variable',
        message: `${key} is defined in ${comparedName} but not used in code`,
        file: ctx.comparisonPath,
      });
    }
  }

  for (const d of scan.duplicates.env) {
    annotations.push({
      level: soft,
      title: 'Duplicate key',
      message: `${d.key} is defined ${d.count} times in ${comparedName}`,
      file: ctx.comparisonPath,
    });
  }

  for (const d of scan.duplicates.example) {
    annotations.push({
      level: soft,
      title: 'Duplicate key',
      message: `${d.key} is defined ${d.count} times in the example file`,
      file: ctx.examplePath,
    });
  }

  for (const w of scan.uppercaseWarnings) {
    annotations.push({
      level: soft,
      title: 'Key not uppercase',
      message: `${w.key} should be ${w.suggestion}`,
      file: ctx.comparisonPath,
    });
  }

  for (const w of scan.inconsistentNamingWarnings) {
    annotations.push({
      level: soft,
      title: 'Inconsistent naming',
      message: `${w.key1} and ${w.key2} are named inconsistently. Use ${w.suggestion}`,
      file: ctx.comparisonPath,
    });
  }

  for (const w of scan.commentWarnings) {
    annotations.push({
      level: soft,
      title: 'Undocumented key',
      message: `${w.key} has no documenting comment`,
      file: ctx.examplePath,
      line: w.line,
    });
  }

  for (const w of scan.driftWarnings) {
    annotations.push({
      level: soft,
      title: 'Drift between env and example file',
      message: `${w.key} is set in ${w.envFile} but not documented in ${w.exampleFile}`,
      file: ctx.examplePath,
    });
  }

  if (ctx.hasGitignoreIssue) {
    annotations.push({
      level: soft,
      title: '.env not ignored',
      message: `${DEFAULT_ENV_FILE} is not ignored by git`,
      file: path.join(ctx.cwd, DEFAULT_ENV_FILE),
    });
  }

  // Errors first: GitHub shows a limited number of annotations per step
  return [
    ...annotations.filter((a) => a.level === 'error'),
    ...annotations.filter((a) => a.level === 'warning'),
  ];
}

/**
 * Formats an annotation as a GitHub workflow command line.
 * File paths are made relative to `workspace`, since GitHub resolves annotation
 * paths from the repository root, not from the directory the scan ran in.
 * @param annotation - The annotation to format.
 * @param cwd - Directory relative file paths are resolved from.
 * @param workspace - The repository root (GITHUB_WORKSPACE).
 * @returns The workflow command, e.g. `::error file=a.ts,line=3,title=..::msg`
 */
export function formatGithubAnnotation(
  annotation: GithubAnnotation,
  cwd: string,
  workspace: string,
): string {
  const props: string[] = [];
  if (annotation.file) {
    const absolute = path.resolve(cwd, annotation.file);
    const relative = normalizePath(path.relative(workspace, absolute));
    props.push(`file=${escapeProperty(relative)}`);
    if (annotation.line) props.push(`line=${annotation.line}`);
  }
  props.push(`title=${escapeProperty(`dotenv-diff: ${annotation.title}`)}`);

  return `::${annotation.level} ${props.join(',')}::${escapeData(annotation.message)}`;
}

/**
 * Writes GitHub annotations for a scan.
 * @param scan - The scan result.
 * @param ctx - Context not contained in the scan result.
 * @param write - Output sink (stderr in --json mode, so stdout stays valid JSON).
 */
export function printGithubAnnotations(
  scan: ScanResult,
  ctx: GithubAnnotationContext,
  write: (line: string) => void = console.log,
): void {
  const workspace = process.env.GITHUB_WORKSPACE || ctx.cwd;
  for (const annotation of buildGithubAnnotations(scan, ctx)) {
    write(formatGithubAnnotation(annotation, ctx.cwd, workspace));
  }
}

/**
 * Escapes the message part of a workflow command.
 * @param value - Raw message.
 * @returns Escaped message.
 */
function escapeData(value: string): string {
  return value.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

/**
 * Escapes a property value of a workflow command.
 * @param value - Raw property value.
 * @returns Escaped property value.
 */
function escapeProperty(value: string): string {
  return escapeData(value).replace(/:/g, '%3A').replace(/,/g, '%2C');
}
