/**
 * This module provides utility functions for parsing and handling dotenv files.
 */
export interface EnvKeyValue {
  /** The key of the environment variable. */
  key: string;
  /** The value of the environment variable. */
  value: string;
}

/** BOM (Byte Order Mark) character used to indicate UTF-8 encoding. */
const BOM = '\uFEFF';

/** Strips a UTF-8 BOM from the start of the content, if present.
 * @param content - The content to strip the BOM from.
 * @returns The content without a BOM at the start.
 */
export function stripBom(content: string): string {
  return content.startsWith(BOM) ? content.slice(1) : content;
}

/** Splits dotenv content into lines, handling both LF and CRLF line endings.
 * @param content - The dotenv file content to split.
 * @returns An array of lines from the content.
 */
export function splitEnvLines(content: string): string[] {
  return stripBom(content).split(/\r?\n/);
}

/**
 * Parses a single dotenv line into a key/value pair.
 * Returns null for empty lines, comments, or lines without a valid key.
 * A leading `export ` is dropped from the key, as dotenv does.
 * @param line - The dotenv line to parse.
 * @returns An object with `key` and `value` properties, or null if the line is invalid.
 */
export function parseEnvLine(line: string): EnvKeyValue | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;

  const eq = trimmed.indexOf('=');
  if (eq <= 0) return null; // no '=' or empty key

  // `export KEY=value` (shell-sourceable files) is read as `KEY=value`
  const key = trimmed
    .slice(0, eq)
    .trim()
    .replace(/^(?:export\s+)+(?=\S)/, '');
  const value = stripInlineComment(trimmed.slice(eq + 1)).trim();

  return { key, value };
}

/** A key/value pair together with the lines it spans in the file. */
export interface EnvEntry extends EnvKeyValue {
  /** 0-based index of the line the entry starts on. */
  startLine: number;
  /** 0-based index of the last line of the entry (equals `startLine` unless the value is multi-line). */
  endLine: number;
}

/**
 * Parses dotenv lines into entries, supporting multi-line quoted values the
 * way dotenv does (fx a PEM key wrapped in `"…"` spanning several lines).
 *
 * A value that opens a quote without closing it on the same line continues
 * until the next line containing that quote; the lines in between belong to
 * the value and are never parsed as keys. If the quote is never closed, the
 * line is read as a single-line value, so one stray quote cannot swallow the
 * rest of the file.
 *
 * The returned `value` keeps its surrounding quotes and joins lines with `\n`;
 * use {@link unquoteEnvValue} to strip the quotes.
 *
 * fx:
 *   KEY="-----BEGIN KEY-----   → { key: 'KEY', value: '"-----BEGIN KEY-----\nMII…\n-----END KEY-----"',
 *   MII…==                         startLine: 0, endLine: 2 }
 *   -----END KEY-----"
 *
 * @param lines - The dotenv lines, fx from {@link splitEnvLines}.
 * @returns The entries in file order.
 */
export function parseEnvEntries(lines: readonly string[]): EnvEntry[] {
  const entries: EnvEntry[] = [];

  for (let i = 0; i < lines.length; i++) {
    const parsed = parseEnvLine(lines[i]!);
    if (!parsed) continue;

    const quote = unclosedQuote(parsed.value);
    const closeLine = quote ? findClosingLine(lines, i + 1, quote) : -1;

    if (!quote || closeLine === -1) {
      entries.push({ ...parsed, startLine: i, endLine: i });
      continue;
    }

    const closing = lines[closeLine]!;
    const value = [
      parsed.value,
      ...lines.slice(i + 1, closeLine),
      closing.slice(0, closing.indexOf(quote) + 1),
    ].join('\n');

    entries.push({ key: parsed.key, value, startLine: i, endLine: closeLine });
    i = closeLine;
  }

  return entries;
}

/**
 * Returns the quote character a value opens without closing on the same line.
 * fx: `"-----BEGIN KEY-----` → `"`, `"closed"` → null, `plain` → null
 * @param value - The value part of a dotenv line.
 * @returns The unclosed quote character, or null.
 */
function unclosedQuote(value: string): string | null {
  const quote = value[0];
  if (quote !== '"' && quote !== "'" && quote !== '`') return null;
  return value.indexOf(quote, 1) === -1 ? quote : null;
}

/**
 * Finds the first line at or after `from` that contains `quote`.
 * @param lines - The dotenv lines.
 * @param from - Index of the first line to search.
 * @param quote - The quote character that closes the value.
 * @returns The index of the closing line, or -1 if the quote is never closed.
 */
function findClosingLine(
  lines: readonly string[],
  from: number,
  quote: string,
): number {
  for (let j = from; j < lines.length; j++) {
    if (lines[j]!.includes(quote)) return j;
  }
  return -1;
}

/**
 * Removes a trailing inline comment from the raw value part of a dotenv line.
 *
 * A `#` only starts a comment when it is preceded by whitespace, so values such
 * as `#fff`, `abc#123` or `https://x/#anchor` are kept intact. A value wrapped
 * in quotes keeps any `#` inside the quotes; a comment after the closing quote
 * is removed. A quote that is never closed on the line (the start of a
 * multi-line value) leaves the value untouched.
 *
 * fx: `postgres://x # local db` → `postgres://x`, ` # fill in` → ``,
 *     `"a # b" # note` → `"a # b"`
 *
 * @param rawValue - Everything after the first `=` of the line.
 * @returns The value without its inline comment (not trimmed).
 */
export function stripInlineComment(rawValue: string): string {
  const leading = rawValue.length - rawValue.trimStart().length;
  const quote = rawValue[leading];

  if (quote === '"' || quote === "'" || quote === '`') {
    const close = rawValue.indexOf(quote, leading + 1);
    if (close === -1) return rawValue;

    const rest = rawValue.slice(close + 1);
    if (/^(\s+#.*|\s*)$/.test(rest)) return rawValue.slice(0, close + 1);
  }

  const comment = rawValue.search(/\s#/);
  return comment === -1 ? rawValue : rawValue.slice(0, comment);
}
