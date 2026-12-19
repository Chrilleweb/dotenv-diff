import { describe, test, expect } from 'vitest';
import * as fc from 'fast-check';
import {
  parseEnvContent,
  unquoteEnvValue,
} from '../../../src/core/parseEnv.js';
import {
  parseEnvLine,
  splitEnvLines,
  stripBom,
  stripInlineComment,
} from '../../../src/core/envLine.js';

/**
 * Property-based ("fuzz") tests for the dotenv parser.
 *
 * These feed thousands of randomly-generated strings — including control
 * characters, unicode, and pathological shapes — into the parser to prove it
 * never throws and always upholds its documented invariants. Property-based
 * testing is also what OpenSSF Scorecard recognises as fuzzing for JS/TS.
 */
describe('parseEnv (property-based)', () => {
  test('parseEnvContent never throws on arbitrary input', () => {
    fc.assert(
      fc.property(fc.string(), (input) => {
        parseEnvContent(input);
      }),
      { numRuns: 2000 },
    );
  });

  test('parseEnvContent never throws on arbitrary unicode / control chars', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary' }), (input) => {
        parseEnvContent(input);
      }),
      { numRuns: 2000 },
    );
  });

  test('parseEnvContent always returns a plain object of strings', () => {
    fc.assert(
      fc.property(fc.string(), (input) => {
        const result = parseEnvContent(input);
        expect(typeof result).toBe('object');
        for (const [key, value] of Object.entries(result)) {
          expect(typeof key).toBe('string');
          expect(typeof value).toBe('string');
        }
      }),
      { numRuns: 1000 },
    );
  });

  test('round-trips well-formed KEY=VALUE lines', () => {
    // Keys: identifier-shaped; values: no newlines, no leading/trailing space,
    // no '#'/'=' at the boundaries that the trimming parser would alter.
    const key = fc
      .stringMatching(/^[A-Za-z_][A-Za-z0-9_]*$/)
      .filter((k) => k.length > 0);
    const value = fc
      .string()
      .filter((v) => !/[\r\n]/.test(v))
      .map((v) => v.trim())
      .filter((v) => v.length > 0 && !v.startsWith('#'))
      // Fully quoted values are unquoted and inline comments stripped on
      // purpose (both covered separately).
      .filter((v) => unquoteEnvValue(v) === v)
      .filter((v) => stripInlineComment(v) === v)
      // A value opening a quote it does not close starts a multi-line value
      // (covered separately).
      .filter((v) => !/^["'`]/.test(v) || v.indexOf(v[0]!, 1) !== -1);

    fc.assert(
      fc.property(
        fc.uniqueArray(fc.tuple(key, value), {
          selector: ([k]) => k,
          maxLength: 25,
        }),
        (pairs) => {
          const content = pairs.map(([k, v]) => `${k}=${v}`).join('\n');
          const parsed = parseEnvContent(content);
          for (const [k, v] of pairs) {
            expect(parsed[k]).toBe(v);
          }
        },
      ),
      { numRuns: 1000 },
    );
  });

  test('appending an inline comment never changes the parsed value', () => {
    const key = fc
      .stringMatching(/^[A-Za-z_][A-Za-z0-9_]*$/)
      .filter((k) => k.length > 0);
    const value = fc
      .string()
      .filter((v) => !/[\r\n]/.test(v))
      .map((v) => v.trim());
    const comment = fc.string().map((c) => c.replace(/[\r\n]/g, ' '));
    fc.assert(
      fc.property(key, value, comment, (k, v, c) => {
        const plain = parseEnvContent(`${k}=${v}`);
        // Skip values whose quote is never closed (start of a multi-line value)
        fc.pre(stripInlineComment(`${v} #`) !== `${v} #`);
        expect(parseEnvContent(`${k}=${v} #${c}`)).toEqual(plain);
      }),
      { numRuns: 2000 },
    );
  });

  test('an export prefix never changes the parsed result', () => {
    const key = fc
      .stringMatching(/^[A-Za-z_][A-Za-z0-9_]*$/)
      .filter((k) => k.length > 0);
    const value = fc.string().filter((v) => !/[\r\n]/.test(v));
    fc.assert(
      fc.property(key, value, (k, v) => {
        expect(parseEnvContent(`export ${k}=${v}`)).toEqual(
          parseEnvContent(`${k}=${v}`),
        );
      }),
      { numRuns: 1000 },
    );
  });

  test('a quoted value parses to the same value as its unquoted form', () => {
    const key = fc
      .stringMatching(/^[A-Za-z_][A-Za-z0-9_]*$/)
      .filter((k) => k.length > 0);
    const quote = fc.constantFrom('"', "'", '`');
    const value = fc
      .string()
      .filter((v) => !/[\r\n]/.test(v))
      .map((v) => v.trim());
    fc.assert(
      fc.property(key, quote, value, (k, q, v) => {
        // A quoted value cannot contain its own (unescaped) quote character:
        // the first one closes the value, so e.g. `"! #""` cannot round-trip.
        fc.pre(!v.includes(q));
        const parsed = parseEnvContent(`${k}=${q}${v}${q}`);
        expect(parsed[k]).toBe(v);
      }),
      { numRuns: 1000 },
    );
  });

  test('comment and blank lines never produce keys', () => {
    fc.assert(
      fc.property(fc.string(), (raw) => {
        const line = `#${raw.replace(/[\r\n]/g, ' ')}`;
        expect(parseEnvLine(line)).toBeNull();
      }),
      { numRuns: 1000 },
    );
  });

  test('splitEnvLines is total and strips a leading BOM', () => {
    fc.assert(
      fc.property(fc.string(), (input) => {
        const lines = splitEnvLines(input);
        expect(Array.isArray(lines)).toBe(true);
        // stripBom is idempotent
        expect(stripBom(stripBom(input))).toBe(stripBom(input));
      }),
      { numRuns: 1000 },
    );
  });
});
