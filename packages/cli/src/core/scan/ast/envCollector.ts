import type { EnvPatternName } from '../../../config/types.js';

/** Matches a valid UPPER_SNAKE_CASE environment variable name. */
const ENV_VAR_NAME_PATTERN = /^[A-Z_][A-Z0-9_]*$/;

/**
 * Where a candidate env var was read from:
 *  - `fixed`   — definitely an env source (`import.meta.env`, a `$env/static/*` import, …)
 *  - `process` — `name.env`; counts if `name` is the process object
 *  - `alias`   — identifier `name`; counts if it was assigned an env object
 *  - `strapi`  — `name('KEY')` / `name.int('KEY')`; counts if `name` is Strapi's env helper
 */
export type EnvSource =
  | { kind: 'fixed'; pattern: EnvPatternName; module?: string }
  | { kind: 'process'; name: string }
  | { kind: 'alias'; name: string }
  | { kind: 'strapi'; name: string };

export const IMPORT_META_ENV: EnvSource = {
  kind: 'fixed',
  pattern: 'import.meta.env',
};
export const PROCESS_ENV: EnvSource = { kind: 'fixed', pattern: 'process.env' };
export const VITE_ENV: EnvSource = { kind: 'fixed', pattern: 'vite' };

/** A SvelteKit env source, optionally tied to the module it was imported from. */
export function sveltekitEnv(module?: string): EnvSource {
  return { kind: 'fixed', pattern: 'sveltekit', ...(module && { module }) };
}

/** A resolved env var usage, positioned by its offset in the source. */
export interface CollectedUsage {
  variable: string;
  pattern: EnvPatternName;
  offset: number;
  /** SvelteKit module the variable was imported from, when known. */
  module?: string;
}

type Resolved = { pattern: EnvPatternName; module?: string };

/** Guards against alias cycles such as `a = b; b = a`. */
const MAX_ALIAS_DEPTH = 10;

/**
 * Collects candidate env var reads while an AST is walked, and resolves them
 * once the whole file has been seen.
 *
 * Every read is recorded together with the {@link EnvSource} it came from
 * (e.g. "`proc.env.KEY` counts if `proc` is the process module"). Only after
 * the walk are all imports, requires and aliases known, so resolution happens
 * in {@link EnvCollector.result} — declaration order therefore does not matter.
 */
export class EnvCollector {
  /** Local names bound to the process object. Global `process` by default. */
  private readonly processNames = new Set<string>(['process']);
  /** Local name → env object it was assigned. */
  private readonly aliases = new Map<string, EnvSource>();
  /** Local names bound to Strapi's `env` helper (destructured function param). */
  private readonly strapiNames = new Set<string>();
  /** SvelteKit env modules imported by the file, in source order. */
  private readonly sveltekitModules: string[] = [];
  private sawLoadEnv = false;
  private readonly hits: {
    variable: string;
    offset: number;
    source: EnvSource;
  }[] = [];

  /** Records that `variable` was read from `source` at `offset`. */
  hit(variable: string | undefined, offset: number, source: EnvSource): void {
    if (variable && ENV_VAR_NAME_PATTERN.test(variable)) {
      this.hits.push({ variable, offset, source });
    }
  }

  /** `name` refers to the process object (`import proc from 'node:process'`). */
  processName(name: string): void {
    this.processNames.add(name);
  }

  /** `const name = source` */
  alias(name: string, source: EnvSource): void {
    this.aliases.set(name, source);
  }

  /** `name` is Strapi's `env` helper. */
  strapiName(name: string): void {
    this.strapiNames.add(name);
  }

  /** The file imports from a SvelteKit env module. */
  sveltekitImport(module: string): void {
    if (!this.sveltekitModules.includes(module)) {
      this.sveltekitModules.push(module);
    }
  }

  /** The file calls Vite's `loadEnv(...)`. */
  loadEnvCall(): void {
    this.sawLoadEnv = true;
  }

  /** SvelteKit env modules imported by the file. */
  get imports(): string[] {
    return this.sveltekitModules;
  }

  /** Resolves all recorded reads, sorted by position. */
  result(): CollectedUsage[] {
    const usages: CollectedUsage[] = [];
    for (const h of this.hits) {
      const resolved = this.resolve(h.source, 0);
      if (!resolved) continue;
      usages.push({
        variable: h.variable,
        pattern: resolved.pattern,
        offset: h.offset,
        ...(resolved.module && { module: resolved.module }),
      });
    }
    return usages.sort((a, b) => a.offset - b.offset);
  }

  private resolve(source: EnvSource, depth: number): Resolved | undefined {
    switch (source.kind) {
      case 'fixed':
        return source;
      case 'process':
        return this.processNames.has(source.name)
          ? { pattern: 'process.env' }
          : undefined;
      case 'strapi':
        return this.strapiNames.has(source.name)
          ? { pattern: 'strapi' }
          : undefined;
      case 'alias': {
        const target = this.aliases.get(source.name);
        if (target) {
          return depth < MAX_ALIAS_DEPTH
            ? this.resolve(target, depth + 1)
            : undefined;
        }
        // An undeclared `env` (e.g. a function parameter) is labelled like the
        // regex scanner does: SvelteKit if the file imports a SvelteKit env
        // module, Vite if it calls loadEnv, otherwise SvelteKit.
        if (source.name === 'env') {
          return {
            pattern:
              this.sveltekitModules.length === 0 && this.sawLoadEnv
                ? 'vite'
                : 'sveltekit',
          };
        }
        return undefined;
      }
    }
  }
}

/* -------------------------------------------------------------------------- */
/* dotenv-diff-ignore comments                                                */
/* -------------------------------------------------------------------------- */

const IGNORE = /dotenv[\s-]*diff[\s-]*ignore/i;
const IGNORE_START = /dotenv[\s-]*diff[\s-]*ignore[\s-]*start/i;
const IGNORE_END = /dotenv[\s-]*diff[\s-]*ignore[\s-]*end/i;

/** A source comment: its text (without delimiters) and offsets. */
export interface SourceComment {
  text: string;
  start: number;
  end: number;
}

/**
 * Lines (1-based) whose usages must be skipped. Same rules as the regex
 * scanner (see commentedLines.ts):
 *  - `dotenv-diff-ignore` — its own line(s) and the next line
 *  - `dotenv-diff-ignore-start` … `-end` — every line of the block, markers
 *    included; a start without an end ignores the rest of the file
 *
 * Only real comments count, so the text "dotenv-diff-ignore" inside a string
 * does not hide anything.
 * @param comments - The file's comments, in source order
 * @param lineStarts - Offset of the first character of every line
 * @returns 1-based line numbers to ignore
 */
export function findIgnoredLines(
  comments: readonly SourceComment[],
  lineStarts: readonly number[],
): Set<number> {
  const ignored = new Set<number>();
  const lastLine = lineStarts.length;
  const lineOf = (offset: number) => offsetToLineCol(lineStarts, offset).line;
  const addRange = (from: number, to: number) => {
    for (let l = from; l <= Math.min(to, lastLine); l++) ignored.add(l);
  };

  let blockStart: number | undefined;
  for (const c of comments) {
    if (!IGNORE.test(c.text)) continue;
    const isStart = IGNORE_START.test(c.text);
    const isEnd = IGNORE_END.test(c.text);
    if (blockStart === undefined && isStart) {
      blockStart = lineOf(c.start);
    } else if (blockStart !== undefined && isEnd) {
      addRange(blockStart, lineOf(c.end));
      blockStart = undefined;
    } else if (!isStart && !isEnd) {
      addRange(lineOf(c.start), lineOf(c.end) + 1);
    }
  }
  if (blockStart !== undefined) addRange(blockStart, lastLine);

  return ignored;
}

/* -------------------------------------------------------------------------- */
/* Offsets                                                                    */
/* -------------------------------------------------------------------------- */

/**
 * Computes the offset of the first character of every line.
 * @param code - The source text
 * @returns Line start offsets, index 0 = line 1
 */
export function buildLineStarts(code: string): number[] {
  const starts = [0];
  for (let i = 0; i < code.length; i++) {
    if (code.charCodeAt(i) === 10) starts.push(i + 1);
  }
  return starts;
}

/**
 * Maps an offset to a 1-based line and column with a binary search.
 * @param lineStarts - Result of {@link buildLineStarts}
 * @param offset - Character offset in the source
 * @returns 1-based line and column
 */
export function offsetToLineCol(
  lineStarts: readonly number[],
  offset: number,
): { line: number; column: number } {
  let lo = 0;
  let hi = lineStarts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (lineStarts[mid]! <= offset) lo = mid;
    else hi = mid - 1;
  }
  return { line: lo + 1, column: offset - lineStarts[lo]! + 1 };
}
