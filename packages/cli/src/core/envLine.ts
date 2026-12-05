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
