import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { parseEnvFile } from '../../../src/services/parseEnvFile.js';

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'env-test-'));
}

describe('parseEnvFile', () => {
  let dir: string;

  beforeEach(() => {
    dir = tmpDir();
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('parses a valid .env file', () => {
    const envPath = path.join(dir, '.env');

    fs.writeFileSync(
      envPath,
      `
# comment
FOO=bar
EMPTY=
WITH_EQUALS=a=b=c
SPACED= hello world 
`.trim(),
    );

    const result = parseEnvFile(envPath);

    expect(result).toEqual({
      FOO: 'bar',
      EMPTY: '',
      WITH_EQUALS: 'a=b=c',
      SPACED: 'hello world',
    });
  });

  it('returns empty object when file does not exist (optional .env)', () => {
    const envPath = path.join(dir, '.env');

    const result = parseEnvFile(envPath);

    expect(result).toEqual({});
  });

  it('returns empty object when path is a directory', () => {
    const result = parseEnvFile(dir);

    expect(result).toEqual({});
  });
  it('handles keys with whitespace correctly', () => {
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(envPath, '  KEY  =value');

    const result = parseEnvFile(envPath);
    expect(result).toEqual({ KEY: 'value' });
  });

  it('ignores lines without = sign', () => {
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(envPath, 'INVALID_LINE\nVALID=yes');

    const result = parseEnvFile(envPath);
    expect(result).toEqual({ VALID: 'yes' });
  });

  it('handles Windows line endings (CRLF)', () => {
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(envPath, 'KEY=value\r\n');

    const result = parseEnvFile(envPath);
    expect(result).toEqual({ KEY: 'value' });
  });

  it('handles empty file', () => {
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(envPath, '');

    const result = parseEnvFile(envPath);
    expect(result).toEqual({});
  });
  it('handles multiple comment styles', () => {
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(
      envPath,
      `# Full line comment
KEY=value
  # Indented comment
ANOTHER=test`,
    );

    const result = parseEnvFile(envPath);
    expect(result).toEqual({ KEY: 'value', ANOTHER: 'test' });
  });

  it('strips inline comments', () => {
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(
      envPath,
      'KEY=value # inline comment\nEMPTY= # fill in\nQUOTED="a # b" # note',
    );

    const result = parseEnvFile(envPath);
    expect(result).toEqual({ KEY: 'value', EMPTY: '', QUOTED: 'a # b' });
  });

  it('handles duplicate keys (last one wins)', () => {
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(
      envPath,
      `KEY=first
KEY=second
KEY=third`,
    );

    const result = parseEnvFile(envPath);
    expect(result).toEqual({ KEY: 'third' });
  });

  it('handles special characters in values', () => {
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(
      envPath,
      `URL=https://example.com?foo=bar&baz=qux
PATH=/usr/local/bin:/usr/bin
SPECIAL=!@#$%^&*()`,
    );

    const result = parseEnvFile(envPath);
    expect(result).toEqual({
      URL: 'https://example.com?foo=bar&baz=qux',
      PATH: '/usr/local/bin:/usr/bin',
      SPECIAL: '!@#$%^&*()',
    });
  });

  it('handles keys with numbers and underscores', () => {
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(
      envPath,
      `API_KEY_123=secret
_PRIVATE=value
KEY2=test`,
    );

    const result = parseEnvFile(envPath);
    expect(result).toEqual({
      API_KEY_123: 'secret',
      _PRIVATE: 'value',
      KEY2: 'test',
    });
  });

  it('strips matching surrounding quotes from values', () => {
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(
      envPath,
      `SINGLE='single quotes'
DOUBLE="double quotes"
BACKTICK=\`backtick\`
URL="postgres://u:p@host:5432/db"
EMPTY_QUOTED=""
INNER='it"s'`,
    );

    const result = parseEnvFile(envPath);
    expect(result).toEqual({
      SINGLE: 'single quotes',
      DOUBLE: 'double quotes',
      BACKTICK: 'backtick',
      URL: 'postgres://u:p@host:5432/db',
      EMPTY_QUOTED: '',
      INNER: 'it"s',
    });
  });

  it('keeps quotes that do not wrap the whole value', () => {
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(
      envPath,
      `MISMATCHED='mixed"
TRAILING=abc"
MIDDLE=a "b" c
UNCLOSED=\`abc`,
    );

    const result = parseEnvFile(envPath);
    expect(result).toEqual({
      MISMATCHED: '\'mixed"',
      TRAILING: 'abc"',
      MIDDLE: 'a "b" c',
      UNCLOSED: '`abc',
    });
  });

  it('reads a quote that is never closed as a single-line value', () => {
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(envPath, 'LONE="\nNEXT=1');

    expect(parseEnvFile(envPath)).toEqual({ LONE: '"', NEXT: '1' });
  });

  it('parses a multi-line quoted value without inventing keys from its body', () => {
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(
      envPath,
      [
        'BEFORE=1',
        'PRIVATE_KEY="-----BEGIN KEY-----',
        'MIIBOgIBAAJBAKj34GkxFhD90vcNLYLInFEX6Ppy1tPf9Cnzj4p4WGeKLs1Pt8Qu',
        'KUpRKfFLfRYC9AIKjbJTWit+CqvjWYzvQwECAwEAAQ==',
        'NOT_A_KEY=inside the value',
        '-----END KEY-----" # trailing comment',
        'AFTER=2',
      ].join('\r\n'),
    );

    expect(parseEnvFile(envPath)).toEqual({
      BEFORE: '1',
      PRIVATE_KEY: [
        '-----BEGIN KEY-----',
        'MIIBOgIBAAJBAKj34GkxFhD90vcNLYLInFEX6Ppy1tPf9Cnzj4p4WGeKLs1Pt8Qu',
        'KUpRKfFLfRYC9AIKjbJTWit+CqvjWYzvQwECAwEAAQ==',
        'NOT_A_KEY=inside the value',
        '-----END KEY-----',
      ].join('\n'),
      AFTER: '2',
    });
  });

  it('supports multi-line values in single quotes and backticks', () => {
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(envPath, "A='line 1\nline 2'\nB=`x\ny`\nC=3");

    expect(parseEnvFile(envPath)).toEqual({
      A: 'line 1\nline 2',
      B: 'x\ny',
      C: '3',
    });
  });

  it('treats quoted and unquoted values as equal', () => {
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(envPath, 'A="x"\nB=x');

    const result = parseEnvFile(envPath);
    expect(result.A).toBe(result.B);
  });

  it('handles only whitespace lines', () => {
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(
      envPath,
      `KEY=value
   
		
ANOTHER=test`,
    );

    const result = parseEnvFile(envPath);
    expect(result).toEqual({ KEY: 'value', ANOTHER: 'test' });
  });

  it('handles equal sign at start of line', () => {
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(envPath, '=value\nKEY=valid');

    const result = parseEnvFile(envPath);
    expect(result).toEqual({ KEY: 'valid' });
  });

  it('handles very long values', () => {
    const envPath = path.join(dir, '.env');
    const longValue = 'a'.repeat(10000);
    fs.writeFileSync(envPath, `LONG=${longValue}`);

    const result = parseEnvFile(envPath);
    expect(result.LONG).toBe(longValue);
    expect(result.LONG!.length).toBe(10000);
  });

  it('handles Unicode characters', () => {
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(envPath, 'EMOJI=🚀\nDANISH=æøå\nCHINESE=你好', 'utf-8');

    const result = parseEnvFile(envPath);
    expect(result).toEqual({
      EMOJI: '🚀',
      DANISH: 'æøå',
      CHINESE: '你好',
    });
  });

  it('handles UTF-8 BOM without corrupting the first key', () => {
    const envPath = path.join(dir, '.env');
    fs.writeFileSync(envPath, '\uFEFFAPI_KEY=secret\nOTHER=value', 'utf-8');

    const result = parseEnvFile(envPath);
    expect(result).toEqual({
      API_KEY: 'secret',
      OTHER: 'value',
    });
  });
});
