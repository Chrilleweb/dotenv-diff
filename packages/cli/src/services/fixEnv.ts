import fs from 'fs';
import path from 'path';
import { isEnvIgnoredByGit, isGitRepo, findGitRoot } from './git.js';
import { DEFAULT_GITIGNORE_ENV_PATTERNS } from '../config/constants.js';
import type { FixResult } from '../config/types.js';
import { parseEnvEntries } from '../core/envLine.js';

/**
 * Options for applying fixes to environment files
 */
interface ApplyFixesOptions {
  /** Path to the .env file to fix */
  envPath: string;
  /** List of missing keys to add to the .env file */
  missingKeys: string[];
  /** List of duplicate keys to remove from the .env file (keep last occurrence) */
  duplicateKeys: string[];
  /** Whether to ensure .env is ignored in .gitignore (if in a git repo) */
  ensureGitignore?: boolean;
}

/**
 * Applies fixes to the .env file based on the detected issues.
 *
 * This function will:
 * - Remove duplicate keys from .env (keeping the last occurrence)
 * - Add missing keys to .env file (with empty values)
 * - Ensure .env is ignored in .gitignore (if in a git repo and ensureGitignore is true)
 *
 * @param options - Fix options including file paths and keys to fix
 * @returns An object indicating whether changes were made and details of the changes
 */
export function applyFixes(options: ApplyFixesOptions): {
  changed: boolean;
  result: FixResult;
} {
  const {
    envPath,
    missingKeys = [],
    duplicateKeys = [],
    ensureGitignore = false,
  } = options;

  const result: FixResult = {
    removedDuplicates: [],
    addedEnv: [],
    gitignoreUpdated: false,
  };

  // --- Remove duplicates ---
  if (duplicateKeys.length) {
    const duplicateSet = new Set(duplicateKeys);

    const raw = fs.readFileSync(envPath, 'utf-8');
    const eol = detectEol(raw);
    const lines = raw.split(eol);
    const seen = new Set<string>();
    const removed = new Set<number>();

    // Process from bottom to top, keeping last occurrence. A removed entry
    // takes all of its lines with it, so a multi-line value leaves no body behind.
    for (const entry of parseEnvEntries(lines).reverse()) {
      if (!duplicateSet.has(entry.key)) continue;
      if (!seen.has(entry.key)) {
        seen.add(entry.key);
        continue;
      }
      for (let i = entry.startLine; i <= entry.endLine; i++) removed.add(i);
    }

    const newLines = lines.filter((_, i) => !removed.has(i));
    fs.writeFileSync(envPath, newLines.join(eol));
    result.removedDuplicates = duplicateKeys;
  }

  // --- Add missing keys to .env ---
  if (missingKeys.length) {
    const content = fs.readFileSync(envPath, 'utf-8');
    const eol = detectEol(content);
    const separator = content.length > 0 && !content.endsWith('\n') ? eol : '';
    const newContent =
      content + separator + missingKeys.map((k) => `${k}=`).join(eol) + eol;
    fs.writeFileSync(envPath, newContent);
    result.addedEnv = missingKeys;
  }
  // --- Ensure .env is ignored in .gitignore ---
  if (ensureGitignore) {
    result.gitignoreUpdated = updateGitignoreForEnv(envPath);
  }

  const changed =
    result.removedDuplicates.length > 0 ||
    result.addedEnv.length > 0 ||
    result.gitignoreUpdated;

  return { changed, result };
}

/**
 * Detects the end-of-line sequence used in a text blob, so rewrites preserve
 * the file's existing line endings (CRLF on Windows-authored files, LF otherwise).
 * @param text - The file content to inspect.
 * @returns '\r\n' if the text contains a CRLF, otherwise '\n'.
 */
function detectEol(text: string): string {
  return text.includes('\r\n') ? '\r\n' : '\n';
}

/**
 * Ensures .env patterns are present in .gitignore at the git repository root.
 * This is a best-effort operation and will not throw errors.
 *
 * @param envPath - Path to the .env file to check gitignore for
 * @returns true if .gitignore was updated, false otherwise
 */
function updateGitignoreForEnv(envPath: string): boolean {
  try {
    const startDir = path.dirname(envPath);
    const gitRoot = findGitRoot(startDir);

    if (!gitRoot || !isGitRepo(gitRoot)) {
      return false;
    }

    const gitignorePath = path.join(gitRoot, '.gitignore');
    const envFileName = path.basename(envPath);
    const ignored = isEnvIgnoredByGit({ cwd: gitRoot, envFile: envFileName });

    // Already properly ignored
    if (ignored === true) {
      return false;
    }

    // Need to add patterns
    const patterns = DEFAULT_GITIGNORE_ENV_PATTERNS;

    if (fs.existsSync(gitignorePath)) {
      const current = fs.readFileSync(gitignorePath, 'utf8');
      const existingLines = current.split(/\r?\n/).map((l) => l.trim());

      const missingPatterns = patterns.filter(
        (pattern) => !existingLines.includes(pattern),
      );

      if (missingPatterns.length) {
        const toAppend = `${current.endsWith('\n') ? '' : '\n'}${missingPatterns.join('\n')}\n`;
        fs.appendFileSync(gitignorePath, toAppend);
        return true;
      }
    } else {
      // Create new .gitignore
      fs.writeFileSync(gitignorePath, patterns.join('\n') + '\n');
      return true;
    }

    return false;
  } catch {
    // Non-blocking: ignore errors
    return false;
  }
}
