import { describe, it, expect } from 'vitest';
import {
  stripBom,
  splitEnvLines,
  parseEnvLine,
  stripInlineComment,
  parseEnvEntries,
} from '../../../src/core/envLine.js';

const BOM = '\uFEFF';

describe('stripBom', () => {
  it('removes a leading UTF-8 BOM', () => {
    expect(stripBom(`${BOM}FOO=bar`)).toBe('FOO=bar');
  });

  it('returns content unchanged when there is no BOM', () => {
    expect(stripBom('FOO=bar')).toBe('FOO=bar');
  });

  it('only strips a BOM at the very start, not one in the middle', () => {
    expect(stripBom(`FOO=${BOM}bar`)).toBe(`FOO=${BOM}bar`);
  });

  it('handles an empty string', () => {
    expect(stripBom('')).toBe('');
  });

  it('strips a lone BOM to an empty string', () => {
    expect(stripBom(BOM)).toBe('');
  });
});

describe('splitEnvLines', () => {
  it('splits on LF line endings', () => {
    expect(splitEnvLines('A=1\nB=2\nC=3')).toEqual(['A=1', 'B=2', 'C=3']);
  });

  it('splits on CRLF line endings', () => {
    expect(splitEnvLines('A=1\r\nB=2\r\nC=3')).toEqual(['A=1', 'B=2', 'C=3']);
  });

  it('handles mixed LF and CRLF line endings', () => {
    expect(splitEnvLines('A=1\r\nB=2\nC=3')).toEqual(['A=1', 'B=2', 'C=3']);
  });

  it('strips a leading BOM before splitting', () => {
    expect(splitEnvLines(`${BOM}A=1\nB=2`)).toEqual(['A=1', 'B=2']);
  });

  it('returns a single-element array for content without newlines', () => {
    expect(splitEnvLines('A=1')).toEqual(['A=1']);
  });

  it('returns a single empty string for empty content', () => {
    expect(splitEnvLines('')).toEqual(['']);
  });

  it('preserves empty lines between entries', () => {
    expect(splitEnvLines('A=1\n\nB=2')).toEqual(['A=1', '', 'B=2']);
  });
});

describe('parseEnvLine', () => {
  it('parses a simple key/value pair', () => {
    expect(parseEnvLine('FOO=bar')).toEqual({ key: 'FOO', value: 'bar' });
  });

  it('trims whitespace around key and value', () => {
    expect(parseEnvLine('  FOO  =  bar  ')).toEqual({
      key: 'FOO',
      value: 'bar',
    });
  });

  it('splits only on the first "="', () => {
    expect(parseEnvLine('URL=postgres://u:p@host:5432/db')).toEqual({
      key: 'URL',
      value: 'postgres://u:p@host:5432/db',
    });
  });

  it('returns an empty value for a trailing "="', () => {
    expect(parseEnvLine('FOO=')).toEqual({ key: 'FOO', value: '' });
  });

  it('returns null for an empty line', () => {
    expect(parseEnvLine('')).toBeNull();
  });

  it('returns null for a whitespace-only line', () => {
    expect(parseEnvLine('   ')).toBeNull();
  });

  it('returns null for a comment line', () => {
    expect(parseEnvLine('# FOO=bar')).toBeNull();
  });

  it('returns null for an indented comment line', () => {
    expect(parseEnvLine('   # comment')).toBeNull();
  });

  it('returns null for a line without "="', () => {
    expect(parseEnvLine('INVALID')).toBeNull();
  });

  it('returns null when the key is empty', () => {
    expect(parseEnvLine('=value')).toBeNull();
  });

  it('returns null for a bare "="', () => {
    // trimmed line is "=", so indexOf('=') is 0 and the empty key is rejected
    expect(parseEnvLine('=')).toBeNull();
  });
});

describe('stripInlineComment', () => {
  it.each([
    ['postgres://x # local db', 'postgres://x'],
    ['value\t# tab before hash', 'value'],
    [' # fill in', ''],
    ['', ''],
    ['"a # b" # note', '"a # b"'],
    ["'a # b'   # note", "'a # b'"],
    ['`a # b` #note', '`a # b`'],
    ['"quoted"', '"quoted"'],
  ])('strips the comment from %j', (raw, expected) => {
    expect(stripInlineComment(raw)).toBe(expected);
  });

  it.each([
    '#fff',
    'abc#123',
    '"a"#b',
    'https://example.com/#anchor',
    '"-----BEGIN KEY----- # not a comment',
  ])('keeps %j intact', (raw) => {
    expect(stripInlineComment(raw)).toBe(raw);
  });

  it('treats text after the closing quote as unquoted', () => {
    expect(stripInlineComment('"a" b # c')).toBe('"a" b');
  });
});

describe('parseEnvLine inline comments', () => {
  it('strips an inline comment from the value', () => {
    expect(parseEnvLine('DB_URL=postgres://x # local db')).toEqual({
      key: 'DB_URL',
      value: 'postgres://x',
    });
  });

  it('returns an empty value when only a comment follows "="', () => {
    expect(parseEnvLine('SECRET= # fill in')).toEqual({
      key: 'SECRET',
      value: '',
    });
  });

  it('keeps a "#" directly after "=" as part of the value', () => {
    expect(parseEnvLine('COLOR=#fff')).toEqual({ key: 'COLOR', value: '#fff' });
  });

  it('keeps "#" inside quotes', () => {
    expect(parseEnvLine('PASS="p # w" # note')).toEqual({
      key: 'PASS',
      value: '"p # w"',
    });
  });
});

describe('parseEnvLine export prefix', () => {
  it('drops a leading "export " from the key', () => {
    expect(parseEnvLine('export API_KEY=abc')).toEqual({
      key: 'API_KEY',
      value: 'abc',
    });
  });

  it('accepts any whitespace after "export"', () => {
    expect(parseEnvLine('  export\tAPI_KEY = abc')).toEqual({
      key: 'API_KEY',
      value: 'abc',
    });
  });

  it('keeps a key that is literally "export"', () => {
    expect(parseEnvLine('export=1')).toEqual({ key: 'export', value: '1' });
  });

  it('keeps keys that only start with "export"', () => {
    expect(parseEnvLine('EXPORT_DIR=/tmp')).toEqual({
      key: 'EXPORT_DIR',
      value: '/tmp',
    });
    expect(parseEnvLine('exporter=1')).toEqual({ key: 'exporter', value: '1' });
  });
});

describe('parseEnvEntries', () => {
  it('returns single-line entries with their line index', () => {
    expect(parseEnvEntries(['# c', 'A=1', '', 'B="x" # n'])).toEqual([
      { key: 'A', value: '1', startLine: 1, endLine: 1 },
      { key: 'B', value: '"x"', startLine: 3, endLine: 3 },
    ]);
  });

  it('joins a multi-line quoted value and skips its body', () => {
    expect(
      parseEnvEntries([
        'K="a',
        'X=b+/==',
        '# not a comment',
        'c" # note',
        'N=1',
      ]),
    ).toEqual([
      {
        key: 'K',
        value: '"a\nX=b+/==\n# not a comment\nc"',
        startLine: 0,
        endLine: 3,
      },
      { key: 'N', value: '1', startLine: 4, endLine: 4 },
    ]);
  });

  it('only closes on the same quote character that opened the value', () => {
    expect(parseEnvEntries(["K='a", 'b"', "c'"])).toEqual([
      { key: 'K', value: "'a\nb\"\nc'", startLine: 0, endLine: 2 },
    ]);
  });

  it('treats a quote that is never closed as a single-line value', () => {
    expect(parseEnvEntries(['K="a', 'N=1'])).toEqual([
      { key: 'K', value: '"a', startLine: 0, endLine: 0 },
      { key: 'N', value: '1', startLine: 1, endLine: 1 },
    ]);
  });
});
