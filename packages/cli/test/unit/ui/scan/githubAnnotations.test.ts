import { describe, it, expect, vi, afterEach } from 'vitest';
import path from 'path';
import {
  buildGithubAnnotations,
  formatGithubAnnotation,
  printGithubAnnotations,
} from '../../../../src/ui/scan/githubAnnotations.js';
import { makeScanResult } from '../../../utils/scan-helpers.js';
import type { EnvUsage } from '../../../../src/config/types.js';

const cwd = path.resolve('/repo/app');
const ctx = {
  cwd,
  strict: false,
  showUnused: true,
  comparisonPath: path.join(cwd, '.env.example'),
  examplePath: path.join(cwd, '.env.example'),
  hasGitignoreIssue: false,
};

function usage(variable: string, file: string, line: number): EnvUsage {
  return {
    variable,
    file,
    line,
    column: 1,
    pattern: 'process.env',
    context: `process.env.${variable}`,
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('buildGithubAnnotations', () => {
  it('returns nothing for a clean scan', () => {
    expect(buildGithubAnnotations(makeScanResult(), ctx)).toEqual([]);
  });

  it('creates one error per usage of a missing variable, with typo hint', () => {
    const scan = makeScanResult({
      missing: ['DATABAS_URL'],
      used: [
        usage('DATABAS_URL', 'src/a.ts', 3),
        usage('DATABAS_URL', 'src/b.ts', 7),
        usage('OTHER', 'src/c.ts', 1),
      ],
      suggestions: [
        { key: 'DATABAS_URL', didYouMean: 'DATABASE_URL', distance: 1 },
      ],
    });

    const result = buildGithubAnnotations(scan, ctx);

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      level: 'error',
      file: 'src/a.ts',
      line: 3,
      message:
        'DATABAS_URL is used but not defined in .env.example. Did you mean DATABASE_URL?',
    });
    expect(result[1]).toMatchObject({ file: 'src/b.ts', line: 7 });
  });

  it('falls back to the comparison file when a missing key has no usages', () => {
    const scan = makeScanResult({ missing: ['X'] });
    expect(buildGithubAnnotations(scan, ctx)[0]).toMatchObject({
      level: 'error',
      file: ctx.comparisonPath,
    });
  });

  it('uses error for hard failures and warning otherwise', () => {
    const scan = makeScanResult({
      secrets: [
        { file: 'a.ts', line: 1, message: 'hi', snippet: '', severity: 'high' },
        { file: 'b.ts', line: 2, message: 'lo', snippet: '', severity: 'low' },
      ],
      expireWarnings: [
        { key: 'URGENT', date: '2026-01-01', daysLeft: 2 },
        { key: 'SOON', date: '2026-01-01', daysLeft: 15 },
        { key: 'LATER', date: '2027-01-01', daysLeft: 300 },
      ],
      unused: ['OLD'],
    });

    const result = buildGithubAnnotations(scan, ctx);
    const levels = Object.fromEntries(result.map((a) => [a.message, a.level]));

    expect(levels['hi']).toBe('error');
    expect(levels['lo']).toBe('warning');
    expect(levels['URGENT expires in 2 day(s) (2026-01-01)']).toBe('error');
    expect(levels['SOON expires in 15 day(s) (2026-01-01)']).toBe('warning');
    expect(result.some((a) => a.message.startsWith('LATER'))).toBe(false);
    expect(levels['OLD is defined in .env.example but not used in code']).toBe(
      'warning',
    );
    // errors are sorted first
    expect(result.map((a) => a.level)).toEqual([
      'error',
      'error',
      'warning',
      'warning',
      'warning',
    ]);
  });

  it('promotes warnings to errors in strict mode', () => {
    const scan = makeScanResult({ logged: [usage('A', 'src/a.ts', 4)] });
    const [annotation] = buildGithubAnnotations(scan, { ...ctx, strict: true });
    expect(annotation).toMatchObject({ level: 'error', line: 4 });
  });

  it('skips unused keys when showUnused is off', () => {
    const scan = makeScanResult({ unused: ['OLD'] });
    expect(buildGithubAnnotations(scan, { ...ctx, showUnused: false })).toEqual(
      [],
    );
  });

  it('covers file-level warnings', () => {
    const scan = makeScanResult({
      frameworkWarnings: [
        {
          variable: 'PUBLIC_X',
          reason: 'bad',
          file: 'src/x.ts',
          line: 9,
          framework: 'sveltekit',
        },
      ],
      duplicates: {
        env: [{ key: 'D', count: 2 }],
        example: [{ key: 'E', count: 3 }],
      },
      exampleWarnings: [
        {
          key: 'K',
          value: 'v',
          message: 'secret',
          file: '.env.example',
          severity: 'medium',
        },
      ],
      uppercaseWarnings: [{ key: 'low', suggestion: 'LOW' }],
      inconsistentNamingWarnings: [
        { key1: 'A_B', key2: 'AB', suggestion: 'A_B' },
      ],
      commentWarnings: [{ key: 'C', line: 5 }],
      driftWarnings: [
        { key: 'S', envFile: '.env', exampleFile: '.env.example' },
      ],
    });

    const result = buildGithubAnnotations(scan, {
      ...ctx,
      hasGitignoreIssue: true,
    });

    expect(result).toHaveLength(9);
    expect(result.every((a) => a.level === 'warning')).toBe(true);
    expect(result.find((a) => a.title === 'Undocumented key')).toMatchObject({
      file: ctx.examplePath,
      line: 5,
    });
    expect(result.find((a) => a.title === '.env not ignored')?.file).toBe(
      path.join(cwd, '.env'),
    );
  });
});

describe('formatGithubAnnotation', () => {
  it('formats paths relative to the workspace and escapes values', () => {
    const line = formatGithubAnnotation(
      {
        level: 'error',
        title: 'Missing: a, b',
        message: '100% broken\nnext',
        file: 'src/a.ts',
        line: 3,
      },
      cwd,
      path.resolve('/repo'),
    );

    expect(line).toBe(
      '::error file=app/src/a.ts,line=3,title=dotenv-diff%3A Missing%3A a%2C b::100%25 broken%0Anext',
    );
  });

  it('omits file and line when there is no file', () => {
    const line = formatGithubAnnotation(
      { level: 'warning', title: 'T', message: 'm', line: 2 },
      cwd,
      cwd,
    );
    expect(line).toBe('::warning title=dotenv-diff%3A T::m');
  });
});

describe('printGithubAnnotations', () => {
  it('uses GITHUB_WORKSPACE as the path root', () => {
    vi.stubEnv('GITHUB_WORKSPACE', path.resolve('/repo'));
    const lines: string[] = [];
    printGithubAnnotations(
      makeScanResult({ logged: [usage('A', 'src/a.ts', 1)] }),
      ctx,
      (l) => lines.push(l),
    );
    expect(lines).toEqual([
      '::warning file=app/src/a.ts,line=1,title=dotenv-diff%3A Environment variable logged::A is logged to the console',
    ]);
  });

  it('falls back to cwd without GITHUB_WORKSPACE', () => {
    vi.stubEnv('GITHUB_WORKSPACE', '');
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    printGithubAnnotations(
      makeScanResult({ logged: [usage('A', 'src/a.ts', 1)] }),
      ctx,
    );
    expect(spy.mock.calls[0]?.[0]).toContain('file=src/a.ts,line=1');
    spy.mockRestore();
  });
});
