import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { detectEnvExpirations } from '../../../src/services/detectEnvExpirations.js';

describe('detectEnvExpirations', () => {
  let tmpDir: string;
  let envPath: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'expire-test-'));
    envPath = path.join(tmpDir, '.env');

    // Freeze time for deterministic tests
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2024-12-01'));
  });

  afterEach(() => {
    vi.useRealTimers();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('detects expiration for the next env variable', () => {
    fs.writeFileSync(
      envPath,
      `
      # @expire 2024-12-31
      API_KEY=123
      `,
    );

    const result = detectEnvExpirations(envPath);

    expect(result).toEqual([
      {
        key: 'API_KEY',
        date: '2024-12-31',
        daysLeft: 30,
      },
    ]);
  });

  it('detects expiration for a key written with an export prefix', () => {
    fs.writeFileSync(envPath, '# @expire 2024-12-31\nexport API_KEY=123\n');

    expect(detectEnvExpirations(envPath)).toEqual([
      { key: 'API_KEY', date: '2024-12-31', daysLeft: 30 },
    ]);
  });

  it('never reads the body of a multi-line value as a key', () => {
    fs.writeFileSync(
      envPath,
      '# @expire 2024-12-31\nCERT="line\n# @expire 2024-12-20\nINNER=x\n"\nAFTER=1\n',
    );

    expect(detectEnvExpirations(envPath)).toEqual([
      { key: 'CERT', date: '2024-12-31', daysLeft: 30 },
    ]);
  });

  it('supports expire comment without @ symbol', () => {
    fs.writeFileSync(
      envPath,
      `
      # expire 2024-12-10
      TOKEN=abc
      `,
    );

    const result = detectEnvExpirations(envPath);

    expect(result[0]!.key).toBe('TOKEN');
    expect(result[0]!.daysLeft).toBe(9);
  });

  it('supports // expire comments', () => {
    fs.writeFileSync(
      envPath,
      `
      // @expire 2024-12-05
      SECRET=value
      `,
    );

    const result = detectEnvExpirations(envPath);

    expect(result).toEqual([
      {
        key: 'SECRET',
        date: '2024-12-05',
        daysLeft: 4,
      },
    ]);
  });

  it('ignores expire comment if no env key follows', () => {
    fs.writeFileSync(
      envPath,
      `
      # @expire 2024-12-31
      `,
    );

    const result = detectEnvExpirations(envPath);

    expect(result).toEqual([]);
  });

  it('applies expiration only to the first env key after the comment', () => {
    fs.writeFileSync(
      envPath,
      `
      # @expire 2024-12-31
      A=1
      B=2
      `,
    );

    const result = detectEnvExpirations(envPath);

    expect(result).toHaveLength(1);
    expect(result[0]!.key).toBe('A');
  });

  it('attaches expiration across a comment line to the following key', () => {
    // A comment between the annotation and the key does not break the link.
    fs.writeFileSync(
      envPath,
      `
      @expire 2024-12-31
      # what this key is for
      API_KEY=123
      `,
    );

    const result = detectEnvExpirations(envPath);

    expect(result).toEqual([
      { key: 'API_KEY', date: '2024-12-31', daysLeft: 30 },
    ]);
  });

  it('does not attach expiration across a blank line (blank line ends the block)', () => {
    // A blank line signals the end of the annotation block, so the annotation
    // must not leak onto an unrelated key further down.
    fs.writeFileSync(
      envPath,
      `# @expire 2024-12-31

API_KEY=123
`,
    );

    const result = detectEnvExpirations(envPath);

    expect(result).toEqual([]);
  });

  it('does not let an annotation leak across a blank line to a distant key', () => {
    fs.writeFileSync(
      envPath,
      `# @expire 2024-12-31
# some documentation

# an unrelated section
DATABASE_URL=postgres://localhost
`,
    );

    const result = detectEnvExpirations(envPath);

    expect(result).toEqual([]);
  });

  it('handles multiple expiration blocks', () => {
    fs.writeFileSync(
      envPath,
      `
      # @expire 2024-12-10
      A=1

      # @expire 2024-12-20
      B=2
      `,
    );

    const result = detectEnvExpirations(envPath);

    expect(result).toEqual([
      { key: 'A', date: '2024-12-10', daysLeft: 9 },
      { key: 'B', date: '2024-12-20', daysLeft: 19 },
    ]);
  });

  it('is stable across time-of-day for the same calendar date', () => {
    vi.setSystemTime(new Date('2024-12-01T23:59:59.000Z'));

    fs.writeFileSync(
      envPath,
      `
      # @expire 2024-12-31
      API_KEY=123
      `,
    );

    const result = detectEnvExpirations(envPath);

    expect(result).toEqual([
      {
        key: 'API_KEY',
        date: '2024-12-31',
        daysLeft: 30,
      },
    ]);
  });

  it('skips env key when expire date has invalid month or day (e.g. 00)', () => {
    fs.writeFileSync(
      envPath,
      `
    # @expire 2024-00-01
    API_KEY=123
    `,
    );

    const result = detectEnvExpirations(envPath);

    expect(result).toEqual([]);
  });

  it('skips env key when expire date has zero day', () => {
    fs.writeFileSync(
      envPath,
      `
    # @expire 2024-12-00
    API_KEY=123
    `,
    );

    const result = detectEnvExpirations(envPath);

    expect(result).toEqual([]);
  });

  // Regression: the regex only checks the digit shape (\d{4}-\d{2}-\d{2}), so
  // impossible dates whose parts are all non-zero passed the old guard and were
  // silently rolled over by Date.UTC (e.g. 2024-13-45 -> 2025-02-14), producing
  // a bogus daysLeft. These must now be rejected outright.
  it.each([
    ['month out of range', '2024-13-45'],
    ['absurd month and day', '2024-99-99'],
    ['day past end of February', '2024-02-30'],
    ['day past end of April', '2024-04-31'],
    ['Feb 29 in a non-leap year', '2023-02-29'],
  ])('skips env key when expire date is impossible (%s)', (_label, date) => {
    fs.writeFileSync(
      envPath,
      `
    # @expire ${date}
    API_KEY=123
    `,
    );

    expect(detectEnvExpirations(envPath)).toEqual([]);
  });

  it('accepts a real leap day (Feb 29 in a leap year)', () => {
    fs.writeFileSync(
      envPath,
      `
    # @expire 2024-02-29
    API_KEY=123
    `,
    );

    const result = detectEnvExpirations(envPath);

    expect(result).toEqual([
      {
        key: 'API_KEY',
        date: '2024-02-29',
        daysLeft: -276,
      },
    ]);
  });
});
