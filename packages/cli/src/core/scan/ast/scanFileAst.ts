import path from 'path';
import type { EnvUsage, ScanOptions } from '../../../config/types.js';
import { scanFile } from '../scanFile.js';
import { normalizePath } from '../../helpers/normalizePath.js';
import { isMinifiedLine } from '../../helpers/isMinifiedLine.js';
import {
  EnvCollector,
  buildLineStarts,
  findIgnoredLines,
  offsetToLineCol,
  type SourceComment,
} from './envCollector.js';
import { walkWithOxc, type OxcParser } from './oxcWalker.js';

/** A loaded AST parser, ready to scan files (see loadAstScanner.ts). */
export interface AstScanner {
  parser: OxcParser;
  /** Whether oxc's faster raw-transfer mode is supported on this machine. */
  rawTransfer: boolean;
}

/** Files the JS/TS parser handles directly. */
const PARSEABLE_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/;

/** Single-file components whose `<script>` blocks are parsed. */
const SFC_FILE = /\.(?:vue|svelte)$/;

/** `<script …>…</script>` — group 1: attributes, group 2: content. */
const SCRIPT_BLOCK = /<script\b([^>]*)>([\s\S]*?)<\/script(?:\s[^>]*)?>/gi;

/** `lang="ts"` etc. on a script tag. */
const SCRIPT_LANG = /\blang\s*=\s*["']?(tsx|ts|jsx|js)\b/i;

const CONSOLE_LOG = /\bconsole\.(log|error|warn|info|debug)\s*\(/;

interface ScriptBlock {
  /** Offset of the first character of the block content. */
  start: number;
  /** Offset just after the last character of the block content. */
  end: number;
  /** Extension to parse the content as, from `lang="…"`. */
  ext: string;
}

/**
 * Scans a file for environment variable usage with an AST instead of regex.
 *
 * - JS/TS files are parsed with oxc.
 * - `.vue` / `.svelte` files: every `<script>` block is parsed (respecting
 *   `lang="ts"`); the template/markup is not JS, so it is scanned with the
 *   regex scanner, with the script blocks blanked out.
 * - Anything else (e.g. Docker Compose files), files with syntax errors, and
 *   unexpected parser failures fall back to the regex scanner, so a file that
 *   cannot be parsed never makes usages silently disappear.
 *
 * The result has the same shape as {@link scanFile}.
 * @param filePath - Absolute path of the file
 * @param content - File content
 * @param opts - Scan options
 * @param scanner - The loaded AST parser
 * @returns Env var usages found in the file
 */
export function scanFileAst(
  filePath: string,
  content: string,
  opts: ScanOptions,
  scanner: AstScanner,
): EnvUsage[] {
  try {
    if (SFC_FILE.test(filePath)) {
      return scanComponent(filePath, content, opts, scanner);
    }
    if (!PARSEABLE_FILE.test(filePath)) {
      return scanFile(filePath, content, opts);
    }

    const collector = new EnvCollector();
    const comments = walkWithOxc(
      scanner.parser,
      filePath,
      content,
      collector,
      scanner.rawTransfer,
    );
    if (!comments) return scanFile(filePath, content, opts);

    return toUsages(collector, comments, filePath, content, opts);
  } catch {
    return scanFile(filePath, content, opts);
  }
}

/** `.vue` / `.svelte`: AST for `<script>` blocks, regex for the template. */
function scanComponent(
  filePath: string,
  content: string,
  opts: ScanOptions,
  scanner: AstScanner,
): EnvUsage[] {
  const blocks = findScriptBlocks(content);
  const collector = new EnvCollector();
  const comments: SourceComment[] = [];

  for (const block of blocks) {
    // Everything outside the block is blanked (line breaks kept), so offsets,
    // lines and columns match the original file without any mapping.
    const blockComments = walkWithOxc(
      scanner.parser,
      `component.${block.ext}`,
      keepOnly(content, block.start, block.end),
      collector,
      scanner.rawTransfer,
    );
    if (!blockComments) return scanFile(filePath, content, opts);
    comments.push(...blockComments);
  }

  const scriptUsages = toUsages(collector, comments, filePath, content, opts);

  let template = content;
  for (const block of blocks)
    template = blank(template, block.start, block.end);
  const templateUsages = scanFile(filePath, template, opts);

  return [...scriptUsages, ...templateUsages].sort(
    (a, b) => a.line - b.line || a.column - b.column,
  );
}

/** Turns the collector's resolved reads into {@link EnvUsage} objects. */
function toUsages(
  collector: EnvCollector,
  comments: readonly SourceComment[],
  filePath: string,
  content: string,
  opts: ScanOptions,
): EnvUsage[] {
  const collected = collector.result();
  if (collected.length === 0) return [];

  const lineStarts = buildLineStarts(content);
  const lines = content.split('\n');
  const ignored = findIgnoredLines(comments, lineStarts);
  const relativePath = normalizePath(path.relative(opts.cwd, filePath));
  const fileImports = collector.imports;

  const usages: EnvUsage[] = [];
  for (const u of collected) {
    const { line, column } = offsetToLineCol(lineStarts, u.offset);
    if (ignored.has(line)) continue;

    const context = lines[line - 1] ?? '';
    // Same as the regex scanner: skip likely minified / bundled lines
    if (isMinifiedLine(context)) continue;

    usages.push({
      variable: u.variable,
      file: relativePath,
      line,
      column,
      pattern: u.pattern,
      imports: u.module ? [u.module] : fileImports,
      context,
      isLogged: CONSOLE_LOG.test(context),
    });
  }
  return usages;
}

/** Finds every `<script>` block (Vue `<script>` + `<script setup>`, Svelte instance + module). */
function findScriptBlocks(code: string): ScriptBlock[] {
  const blocks: ScriptBlock[] = [];
  SCRIPT_BLOCK.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = SCRIPT_BLOCK.exec(code)) !== null) {
    const lang = SCRIPT_LANG.exec(m[1]!)?.[1]?.toLowerCase() ?? 'js';
    const start = m.index + m[0].indexOf('>') + 1;
    blocks.push({ start, end: start + m[2]!.length, ext: lang });
  }
  return blocks;
}

/** Replaces every character in [from, to) with a space, keeping line breaks. */
function blank(code: string, from: number, to: number): string {
  return (
    code.slice(0, from) +
    code.slice(from, to).replace(/[^\r\n]/g, ' ') +
    code.slice(to)
  );
}

/** Blanks everything outside [from, to), keeping offsets identical. */
function keepOnly(code: string, from: number, to: number): string {
  return blank(blank(code, to, code.length), 0, from);
}
