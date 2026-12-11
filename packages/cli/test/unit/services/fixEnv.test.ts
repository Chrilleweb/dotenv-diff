import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { applyFixes } from '../../../src/services/fixEnv.js';
import { findDuplicateKeys } from '../../../src/services/duplicates.js';

// helper to create temp files
function makeTempFile(name: string, content: string): string {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotenv-diff-'));
  const filePath = path.join(tmpDir, name);
  fs.writeFileSync(filePath, content);
  return filePath;
}

describe('applyFixes', () => {
  let envPath: string;
  let examplePath: string;

  beforeEach(() => {
    envPath = makeTempFile('.env', '');
    examplePath = makeTempFile('.env.example', '');
  });

  afterEach(() => {
    // clean up
    try {
      fs.unlinkSync(envPath);
    } catch {}
    try {
      fs.unlinkSync(examplePath);
    } catch {}
  });

  it('removes duplicate keys from .env', () => {
    fs.writeFileSync(envPath, 'A=1\nB=2\nA=3\n');
    const { changed, result } = applyFixes({
      envPath,
      missingKeys: [],
      duplicateKeys: ['A'],
    });

    const finalContent = fs.readFileSync(envPath, 'utf-8');
    expect(changed).toBe(true);
    expect(result.removedDuplicates).toEqual(['A']);
    expect(finalContent).toBe('B=2\nA=3\n'); // last occurrence wins
  });

  it('removes every duplicate that duplicate detection reports', () => {
    // Keys outside [\w.-] used to be detected as duplicates but never removed
    fs.writeFileSync(
      envPath,
      'APP:NAME=a\nAPP:NAME=b\nKEY=1 # first\nKEY=2 # second\n',
    );
    const duplicateKeys = findDuplicateKeys(envPath).map((d) => d.key);
    expect(duplicateKeys).toEqual(['APP:NAME', 'KEY']);

    applyFixes({ envPath, missingKeys: [], duplicateKeys });

    expect(fs.readFileSync(envPath, 'utf-8')).toBe(
      'APP:NAME=b\nKEY=2 # second\n',
    );
    expect(findDuplicateKeys(envPath)).toEqual([]);
  });

  it('removes every line of a duplicated multi-line value', () => {
    fs.writeFileSync(
      envPath,
      'CERT="old\nOLD_BODY=x\n"\nA=1\nCERT="new\nnew body\n"\n',
    );
    const duplicateKeys = findDuplicateKeys(envPath).map((d) => d.key);
    expect(duplicateKeys).toEqual(['CERT']);

    applyFixes({ envPath, missingKeys: [], duplicateKeys });

    expect(fs.readFileSync(envPath, 'utf-8')).toBe(
      'A=1\nCERT="new\nnew body\n"\n',
    );
  });

  it('treats `export KEY` and `KEY` as the same duplicate key', () => {
    fs.writeFileSync(envPath, 'export A=1\nB=2\nA=3\n');
    const duplicateKeys = findDuplicateKeys(envPath).map((d) => d.key);
    expect(duplicateKeys).toEqual(['A']);

    applyFixes({ envPath, missingKeys: [], duplicateKeys });

    expect(fs.readFileSync(envPath, 'utf-8')).toBe('B=2\nA=3\n');
  });

  it('adds missing keys to .env', () => {
    fs.writeFileSync(envPath, 'A=1\n');
    const { changed, result } = applyFixes({
      envPath,
      missingKeys: ['B', 'C'],
      duplicateKeys: [],
    });

    const finalContent = fs.readFileSync(envPath, 'utf-8');
    expect(changed).toBe(true);
    expect(result.addedEnv).toEqual(['B', 'C']);
    expect(finalContent).toContain('B=');
    expect(finalContent).toContain('C=');
  });

  it('does not duplicate keys in .env.example if already present', () => {
    fs.writeFileSync(examplePath, 'A=\nB=\n');
    const {} = applyFixes({
      envPath,
      missingKeys: ['B'],
      duplicateKeys: [],
    });

    const finalExample = fs.readFileSync(examplePath, 'utf-8');
    expect(finalExample.match(/^B=/gm)?.length).toBe(1); // only one B
  });

  it('returns no changes when nothing to fix', () => {
    fs.writeFileSync(envPath, 'A=1\n');
    fs.writeFileSync(examplePath, 'A=\n');
    const { changed, result } = applyFixes({
      envPath,
      missingKeys: [],
      duplicateKeys: [],
    });

    expect(changed).toBe(false);
    expect(result).toEqual({
      removedDuplicates: [],
      addedEnv: [],
      gitignoreUpdated: false,
    });
  });

  it('adds newline before missing keys when .env has no trailing newline', () => {
    fs.writeFileSync(envPath, 'A=1'); // no newline

    applyFixes({
      envPath,
      missingKeys: ['B'],
      duplicateKeys: [],
    });

    const finalContent = fs.readFileSync(envPath, 'utf-8');
    expect(finalContent).toBe('A=1\nB=\n');
  });

  it('adds missing keys to .env even when examplePath is undefined', () => {
    fs.writeFileSync(envPath, 'A=1\n');

    const { changed, result } = applyFixes({
      envPath,
      missingKeys: ['B'],
      duplicateKeys: [],
    });

    const env = fs.readFileSync(envPath, 'utf-8');
    expect(changed).toBe(true);
    expect(result.addedEnv).toEqual(['B']);
    expect(env).toContain('B=');
  });

  it('starts on first line when adding missing keys to an empty file', () => {
    fs.writeFileSync(envPath, '');

    applyFixes({
      envPath,
      missingKeys: ['A', 'B'],
      duplicateKeys: [],
    });

    const env = fs.readFileSync(envPath, 'utf-8');
    expect(env).toBe('A=\nB=\n');
  });

  it('handles duplicateKeys list even if no duplicates exist in file', () => {
    fs.writeFileSync(envPath, 'A=1\nB=2\n');

    const { changed, result } = applyFixes({
      envPath,
      missingKeys: [],
      duplicateKeys: ['C'], // key not in file
    });

    const env = fs.readFileSync(envPath, 'utf-8');
    expect(changed).toBe(true); // still considered a change
    expect(result.removedDuplicates).toEqual(['C']);
    expect(env).toBe('A=1\nB=2\n');
  });

  it('removes multiple duplicate keys while preserving other lines', () => {
    fs.writeFileSync(
      envPath,
      `A=1
B=1
A=2
C=1
B=2
`,
    );

    applyFixes({
      envPath,
      missingKeys: [],
      duplicateKeys: ['A', 'B'],
    });

    const env = fs.readFileSync(envPath, 'utf-8');
    expect(env).toBe('A=2\nC=1\nB=2\n');
  });

  it('handles ensureGitignore=true without throwing (best-effort)', () => {
    const { changed } = applyFixes({
      envPath,
      missingKeys: [],
      duplicateKeys: [],
      ensureGitignore: true,
    });

    expect(changed).toBe(false);
  });

  describe('line ending preservation', () => {
    it('preserves CRLF when removing duplicate keys', () => {
      fs.writeFileSync(envPath, 'A=1\r\nB=2\r\nA=3\r\n');

      applyFixes({ envPath, missingKeys: [], duplicateKeys: ['A'] });

      const finalContent = fs.readFileSync(envPath, 'utf-8');
      expect(finalContent).toBe('B=2\r\nA=3\r\n');
    });

    it('preserves LF when removing duplicate keys', () => {
      fs.writeFileSync(envPath, 'A=1\nB=2\nA=3\n');

      applyFixes({ envPath, missingKeys: [], duplicateKeys: ['A'] });

      const finalContent = fs.readFileSync(envPath, 'utf-8');
      expect(finalContent).toBe('B=2\nA=3\n');
    });

    it('preserves CRLF when adding missing keys', () => {
      fs.writeFileSync(envPath, 'A=1\r\n');

      applyFixes({ envPath, missingKeys: ['B', 'C'], duplicateKeys: [] });

      const finalContent = fs.readFileSync(envPath, 'utf-8');
      expect(finalContent).toBe('A=1\r\nB=\r\nC=\r\n');
    });

    it('preserves LF when adding missing keys', () => {
      fs.writeFileSync(envPath, 'A=1\n');

      applyFixes({ envPath, missingKeys: ['B', 'C'], duplicateKeys: [] });

      const finalContent = fs.readFileSync(envPath, 'utf-8');
      expect(finalContent).toBe('A=1\nB=\nC=\n');
    });

    it('uses CRLF separator when file has no trailing newline and CRLF style', () => {
      fs.writeFileSync(envPath, 'A=1\r\nB=2'); // no trailing newline

      applyFixes({ envPath, missingKeys: ['C'], duplicateKeys: [] });

      const finalContent = fs.readFileSync(envPath, 'utf-8');
      expect(finalContent).toBe('A=1\r\nB=2\r\nC=\r\n');
    });
  });

  describe('ensureGitignore functionality', () => {
    it('creates .gitignore when in git repo but no .gitignore exists', () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotenv-diff-'));
      fs.mkdirSync(path.join(tmpDir, '.git'));

      const envPath = path.join(tmpDir, '.env');
      fs.writeFileSync(envPath, 'A=1\n');

      const { changed, result } = applyFixes({
        envPath,
        missingKeys: [],
        duplicateKeys: [],
        ensureGitignore: true,
      });

      expect(changed).toBe(true);
      expect(result.gitignoreUpdated).toBe(true);

      const gitignorePath = path.join(tmpDir, '.gitignore');
      expect(fs.existsSync(gitignorePath)).toBe(true);

      const content = fs.readFileSync(gitignorePath, 'utf-8');
      expect(content).toContain('.env');

      // Cleanup
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it('updates .gitignore when missing patterns', () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotenv-diff-'));
      fs.mkdirSync(path.join(tmpDir, '.git'));

      const envPath = path.join(tmpDir, '.env');
      fs.writeFileSync(envPath, 'A=1\n');

      const gitignorePath = path.join(tmpDir, '.gitignore');
      fs.writeFileSync(gitignorePath, 'node_modules/\n');

      const { changed, result } = applyFixes({
        envPath,
        missingKeys: [],
        duplicateKeys: [],
        ensureGitignore: true,
      });

      expect(changed).toBe(true);
      expect(result.gitignoreUpdated).toBe(true);

      const content = fs.readFileSync(gitignorePath, 'utf-8');
      expect(content).toContain('node_modules/');
      expect(content).toContain('.env');

      // Cleanup
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it('does not update .gitignore when .env is already properly ignored', () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotenv-diff-'));
      fs.mkdirSync(path.join(tmpDir, '.git'));

      const envPath = path.join(tmpDir, '.env');
      fs.writeFileSync(envPath, 'A=1\n');

      const gitignorePath = path.join(tmpDir, '.gitignore');
      fs.writeFileSync(gitignorePath, '.env\n.env.*\n');

      const { result } = applyFixes({
        envPath,
        missingKeys: [],
        duplicateKeys: [],
        ensureGitignore: true,
      });

      expect(result.gitignoreUpdated).toBe(false);

      // Cleanup
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it('does not update .gitignore when not in a git repo', () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotenv-diff-'));

      const envPath = path.join(tmpDir, '.env');
      fs.writeFileSync(envPath, 'A=1\n');

      const { result } = applyFixes({
        envPath,
        missingKeys: [],
        duplicateKeys: [],
        ensureGitignore: true,
      });

      expect(result.gitignoreUpdated).toBe(false);

      // Cleanup
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it('does not update .gitignore when all patterns already exist', () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotenv-diff-'));
      fs.mkdirSync(path.join(tmpDir, '.git'));

      const envPath = path.join(tmpDir, '.env');
      fs.writeFileSync(envPath, 'A=1\n');

      const gitignorePath = path.join(tmpDir, '.gitignore');
      // Write all DEFAULT_GITIGNORE_ENV_PATTERNS
      fs.writeFileSync(gitignorePath, '.env\n.env.*\n.env.local\n');

      const { result } = applyFixes({
        envPath,
        missingKeys: [],
        duplicateKeys: [],
        ensureGitignore: true,
      });

      expect(result.gitignoreUpdated).toBe(false);

      // Cleanup
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it('returns false when gitignore exists with all patterns but has negation', () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotenv-diff-'));
      fs.mkdirSync(path.join(tmpDir, '.git'));

      const envPath = path.join(tmpDir, '.env');
      fs.writeFileSync(envPath, 'A=1\n');

      const gitignorePath = path.join(tmpDir, '.gitignore');
      // All patterns present but with negation that causes isEnvIgnoredByGit to return false
      fs.writeFileSync(gitignorePath, '!.env\n.env\n.env.*\n.env.local\n');

      const { result } = applyFixes({
        envPath,
        missingKeys: [],
        duplicateKeys: [],
        ensureGitignore: true,
      });

      // Should return false - all patterns exist so no update needed
      expect(result.gitignoreUpdated).toBe(false);

      // Cleanup
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it('appends patterns to .gitignore without trailing newline', () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotenv-diff-'));
      fs.mkdirSync(path.join(tmpDir, '.git'));

      const envPath = path.join(tmpDir, '.env');
      fs.writeFileSync(envPath, 'A=1\n');

      const gitignorePath = path.join(tmpDir, '.gitignore');
      fs.writeFileSync(gitignorePath, 'node_modules/'); // no trailing newline

      const { result } = applyFixes({
        envPath,
        missingKeys: [],
        duplicateKeys: [],
        ensureGitignore: true,
      });

      expect(result.gitignoreUpdated).toBe(true);

      const content = fs.readFileSync(gitignorePath, 'utf-8');
      expect(content).toContain('node_modules/\n.env');

      // Cleanup
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    it('handles errors gracefully in updateGitignoreForEnv (catch block)', () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotenv-diff-'));
      fs.mkdirSync(path.join(tmpDir, '.git'));

      const envPath = path.join(tmpDir, '.env');
      fs.writeFileSync(envPath, 'A=1\n');

      const gitignorePath = path.join(tmpDir, '.gitignore');
      fs.writeFileSync(gitignorePath, 'node_modules/\n');

      // Make .gitignore read-only to trigger write error
      fs.chmodSync(gitignorePath, 0o444);

      const { result } = applyFixes({
        envPath,
        missingKeys: [],
        duplicateKeys: [],
        ensureGitignore: true,
      });

      // Should return false on error (non-blocking)
      expect(result.gitignoreUpdated).toBe(false);

      // Cleanup - restore permissions first
      fs.chmodSync(gitignorePath, 0o644);
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });
  });
});
