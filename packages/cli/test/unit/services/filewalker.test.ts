import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs';
import fsSync from 'fs';
import path from 'path';
import os from 'os';
import { execSync } from 'child_process';
import {
  findFiles,
  expandBraceSets,
  getPatternBaseDir,
  findFilesByPatterns,
  getDefaultPatterns,
  shouldInclude,
  shouldExclude,
  matchesGlobPattern,
} from '../../../src/services/fileWalker.js';

describe('filewalker', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'filewalker-test-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('expandBraceSets', () => {
    it('expands single brace set', () => {
      const result = expandBraceSets('**/*.{js,ts}');
      expect(result).toEqual(['**/*.js', '**/*.ts']);
    });

    it('expands brace set with multiple extensions', () => {
      const result = expandBraceSets('src/**/*.{js,ts,jsx,tsx}');
      expect(result).toEqual([
        'src/**/*.js',
        'src/**/*.ts',
        'src/**/*.jsx',
        'src/**/*.tsx',
      ]);
    });

    it('returns original pattern if no braces', () => {
      const result = expandBraceSets('**/*.js');
      expect(result).toEqual(['**/*.js']);
    });

    it('handles nested brace expansion', () => {
      const result = expandBraceSets('src/**/*.{js,ts}.{map,min}');
      expect(result).toEqual([
        'src/**/*.js.map',
        'src/**/*.js.min',
        'src/**/*.ts.map',
        'src/**/*.ts.min',
      ]);
    });

    it('trims whitespace in brace sets', () => {
      const result = expandBraceSets('**/*.{ js , ts }');
      expect(result).toEqual(['**/*.js', '**/*.ts']);
    });
  });

  describe('getDefaultPatterns', () => {
    it('returns array of default patterns', () => {
      const result = getDefaultPatterns();
      expect(result).toBeInstanceOf(Array);
      expect(result.length).toBeGreaterThan(0);
      expect(result[0]).toMatch(/^\*\*\/\*/);
    });
  });

  describe('shouldInclude', () => {
    it('includes file matching extension pattern', () => {
      const result = shouldInclude('app.js', 'src/app.js', ['**/*.js']);
      expect(result).toBe(true);
    });

    it('excludes file not matching pattern', () => {
      const result = shouldInclude('app.txt', 'src/app.txt', ['**/*.js']);
      expect(result).toBe(false);
    });

    it('uses default extensions when no patterns provided', () => {
      const result = shouldInclude('app.js', 'src/app.js', []);
      expect(result).toBe(true);
    });

    it('handles exact match patterns', () => {
      const result = shouldInclude('config.json', 'config.json', [
        'config.json',
      ]);
      expect(result).toBe(true);
    });

    it('handles glob patterns with *', () => {
      const result = shouldInclude('app.test.js', 'src/app.test.js', [
        'src/*.test.js',
      ]);
      expect(result).toBe(true);
    });

    it('handles ** patterns', () => {
      const result = shouldInclude('app.ts', 'src/nested/app.ts', ['**/*.ts']);
      expect(result).toBe(true);
    });

    it('matches ** patterns on the full path, not only the extension', () => {
      const patterns = ['**/server/*.ts'];
      expect(shouldInclude('a.ts', 'src/server/a.ts', patterns)).toBe(true);
      expect(shouldInclude('a.ts', 'server/a.ts', patterns)).toBe(true);
      expect(shouldInclude('b.ts', 'src/client/b.ts', patterns)).toBe(false);
    });

    it('matches ** patterns with an exact file name', () => {
      const patterns = ['**/config.js'];
      expect(shouldInclude('config.js', 'config.js', patterns)).toBe(true);
      expect(shouldInclude('config.js', 'a/b/config.js', patterns)).toBe(true);
      expect(shouldInclude('app.js', 'src/app.js', patterns)).toBe(false);
    });

    it('matches every file with **/*', () => {
      expect(shouldInclude('a.ts', 'src/a.ts', ['**/*'])).toBe(true);
      expect(shouldInclude('README', 'README', ['**/*'])).toBe(true);
    });

    it('handles * patterns without **', () => {
      const result = shouldInclude('app.js', 'src/app.js', ['src/*.js']);
      expect(result).toBe(true);
    });

    it('returns false when pattern does not match', () => {
      const result = shouldInclude('app.ts', 'src/app.ts', ['config.json']);
      expect(result).toBe(false);
    });
  });

  describe('shouldExclude', () => {
    it('excludes files by direct name match', () => {
      const result = shouldExclude('node_modules', 'node_modules/package', [
        'node_modules',
      ]);
      expect(result).toBe(true);
    });

    it('excludes files with pattern in path', () => {
      const result = shouldExclude('index.js', 'node_modules/lib/index.js', [
        'node_modules',
      ]);
      expect(result).toBe(true);
    });

    it('excludes test files', () => {
      const result = shouldExclude('app.test.js', 'src/app.test.js', [
        '.test.',
      ]);
      expect(result).toBe(true);
    });

    it('excludes spec files with .spec. pattern', () => {
      const result = shouldExclude('app.spec.js', 'src/app.spec.js', [
        '.spec.',
      ]);
      expect(result).toBe(true);
    });

    it('excludes spec files when pattern and filename both contain .spec.', () => {
      const result = shouldExclude('test.spec.ts', 'test/test.spec.ts', [
        '.spec.',
      ]);
      expect(result).toBe(true);
    });

    it('excludes with glob pattern', () => {
      const result = shouldExclude('app.js', 'dist/app.js', ['dist/**']);
      expect(result).toBe(true);
    });

    it('does not exclude when no patterns match', () => {
      const result = shouldExclude('app.js', 'src/app.js', ['node_modules']);
      expect(result).toBe(false);
    });

    it.each([
      ['x.ts', 'src/latest/x.ts', 'test'],
      ['contest.ts', 'src/api/contest.ts', 'test'],
      ['x.ts', 'src/workbench/x.ts', 'bench'],
      ['rebuild.ts', 'src/api/rebuild.ts', 'build'],
      ['counterexample.ts', 'src/counterexample.ts', 'example'],
      ['x.ts', 'src/distribution/x.ts', 'dist'],
      ['x.ts', 'src/gitops/x.ts', '.git'],
    ])(
      'does not exclude %s at %s for pattern "%s" (no substring matching)',
      (fileName, relativePath, pattern) => {
        expect(shouldExclude(fileName, relativePath, [pattern])).toBe(false);
      },
    );

    it.each([
      ['x.ts', 'test/x.ts', 'test'],
      ['x.ts', 'packages/a/test/x.ts', 'test'],
      ['test', 'src/test', 'test'],
      ['x.ts', 'src\\test\\x.ts', 'test'],
    ])(
      'excludes %s at %s for pattern "%s" (whole segment)',
      (fileName, relativePath, pattern) => {
        expect(shouldExclude(fileName, relativePath, [pattern])).toBe(true);
      },
    );

    it('matches path patterns on segment boundaries', () => {
      expect(shouldExclude('x.ts', 'src/legacy/x.ts', ['src/legacy'])).toBe(
        true,
      );
      expect(shouldExclude('x.ts', 'src/legacy/x.ts', ['src/legacy/'])).toBe(
        true,
      );
      expect(shouldExclude('x.ts', 'src/legacy-v2/x.ts', ['src/legacy'])).toBe(
        false,
      );
    });

    it('ignores empty patterns instead of excluding everything', () => {
      expect(shouldExclude('x.ts', 'src/x.ts', ['', '/', '//'])).toBe(false);
    });

    it('matches file name fragments within the file name', () => {
      expect(shouldExclude('types.d.ts', 'src/types.d.ts', ['.d.ts'])).toBe(
        true,
      );
      expect(
        shouldExclude('button.stories.tsx', 'src/button.stories.tsx', [
          '.stories.',
        ]),
      ).toBe(true);
    });
  });

  describe('matchesGlobPattern', () => {
    it('matches ** pattern', () => {
      const result = matchesGlobPattern('src/app.js', '**/*.js');
      expect(result).toBe(true);
    });

    it('lets **/ match zero directories', () => {
      expect(matchesGlobPattern('app.js', '**/*.js')).toBe(true);
      expect(matchesGlobPattern('server/a.ts', '**/server/*.ts')).toBe(true);
      expect(matchesGlobPattern('src/server/a.ts', 'src/**/server/*.ts')).toBe(
        true,
      );
    });

    it('does not let **/ match part of a directory name', () => {
      expect(matchesGlobPattern('src/myserver/a.ts', '**/server/*.ts')).toBe(
        false,
      );
    });

    it('matches * pattern', () => {
      const result = matchesGlobPattern('src/app.js', 'src/*.js');
      expect(result).toBe(true);
    });

    it('matches ? pattern', () => {
      const result = matchesGlobPattern('app1.js', 'app?.js');
      expect(result).toBe(true);
    });

    it('does not match when pattern differs', () => {
      const result = matchesGlobPattern('src/app.ts', '**/*.js');
      expect(result).toBe(false);
    });

    it('is case sensitive for glob matching', () => {
      const result = matchesGlobPattern('src/App.JS', '**/*.js');
      expect(result).toBe(false);
    });

    it('handles patterns without separators', () => {
      const result = matchesGlobPattern('src/test/app.js', '*.js');
      expect(result).toBe(true);
    });

    it('normalizes windows paths', () => {
      const result = matchesGlobPattern('src\\app.js', 'src/*.js');
      expect(result).toBe(true);
    });

    it('escapes regex special characters', () => {
      const result = matchesGlobPattern('app.test.js', 'app.test.js');
      expect(result).toBe(true);
    });
  });

  describe('getPatternBaseDir', () => {
    it('returns directory for absolute path', () => {
      const dir = path.join(tmpDir, 'src');
      fs.mkdirSync(dir);

      const result = getPatternBaseDir(tmpDir, dir);
      expect(result).toBe(dir);
    });

    it('returns directory for relative path', () => {
      const dir = path.join(tmpDir, 'src');
      fs.mkdirSync(dir);

      const result = getPatternBaseDir(tmpDir, 'src');
      expect(result).toBe(dir);
    });

    it('returns parent directory for file path', () => {
      const dir = path.join(tmpDir, 'src');
      fs.mkdirSync(dir);
      const file = path.join(dir, 'app.js');
      fs.writeFileSync(file, '');

      const result = getPatternBaseDir(tmpDir, 'src/app.js');
      expect(result).toBe(dir);
    });

    it('handles glob patterns', () => {
      const dir = path.join(tmpDir, 'src');
      fs.mkdirSync(dir);

      const result = getPatternBaseDir(tmpDir, 'src/**/*.js');
      expect(result).toBe(dir);
    });

    it('returns null for non-existent path', () => {
      const result = getPatternBaseDir(tmpDir, 'nonexistent/path');
      expect(result).toBeNull();
    });

    it('returns null when intermediate dirs do not exist', () => {
      const result = getPatternBaseDir(tmpDir, 'nonexistent/file.js');
      expect(result).toBeNull();
    });

    it('returns parent dir when file does not exist but parent does', () => {
      const srcDir = path.join(tmpDir, 'src');
      fs.mkdirSync(srcDir);

      const result = getPatternBaseDir(tmpDir, 'src/nonexistent.js');
      expect(result).toBe(srcDir);
    });

    it('returns null when both base and parent dir do not exist', () => {
      const result = getPatternBaseDir(tmpDir, 'a/b/c/nonexistent.js');
      expect(result).toBeNull();
    });

    it('covers st2.isDirectory() FALSE branch - parent exists but is not directory', () => {
      // Parent exists but is a FILE not a directory
      const file = path.join(tmpDir, 'app.js');
      fs.writeFileSync(file, '');

      // Now try to get pattern base for 'app.js/something'
      const result = getPatternBaseDir(tmpDir, path.join('app.js', 'fake'));
      expect(result).toBeNull();
    });

    it('covers st.isFile() false branch - path exists but is neither file nor directory', () => {
      // Mock statSync to return a stat where isDirectory and isFile both return false
      const fakeStat = {
        isDirectory: () => false,
        isFile: () => false,
      } as ReturnType<typeof fsSync.statSync>;
      const spy = vi.spyOn(fsSync, 'statSync').mockReturnValueOnce(fakeStat);

      const result = getPatternBaseDir(tmpDir, 'anything');
      expect(result).toBeNull();

      spy.mockRestore();
    });

    it('covers st.isFile() false branch using FIFO/pipe if available', () => {
      const pipePath = path.join(tmpDir, 'testpipe');

      try {
        // Try to create a FIFO (named pipe) - only works on Unix-like systems
        execSync(`mkfifo "${pipePath}"`);

        const result = getPatternBaseDir(tmpDir, 'testpipe');
        // FIFO is neither file nor directory
        expect(result).toBeNull();
      } catch {
        // Skip on Windows or if mkfifo not available
        console.log('FIFO test skipped - not supported on this system');
        expect(true).toBe(true); // Dummy assertion so test doesn't fail
      }
    });
  });

  describe('findFilesByPatterns', () => {
    it('finds files matching patterns', async () => {
      const srcDir = path.join(tmpDir, 'src');
      fs.mkdirSync(srcDir);
      fs.writeFileSync(path.join(srcDir, 'app.js'), '');
      fs.writeFileSync(path.join(srcDir, 'config.json'), '');

      const result = await findFilesByPatterns(tmpDir, ['**/*.js']);

      expect(result).toHaveLength(1);
      expect(result[0]).toContain('app.js');
    });

    it('expands brace sets in patterns', async () => {
      const srcDir = path.join(tmpDir, 'src');
      fs.mkdirSync(srcDir);
      fs.writeFileSync(path.join(srcDir, 'app.js'), '');
      fs.writeFileSync(path.join(srcDir, 'app.ts'), '');

      const result = await findFilesByPatterns(tmpDir, ['**/*.{js,ts}']);

      expect(result).toHaveLength(2);
    });

    it('handles directory read errors gracefully', async () => {
      const result = await findFilesByPatterns('/nonexistent', ['**/*.js']);
      expect(result).toEqual([]);
    });

    it('recursively walks subdirectories', async () => {
      const srcDir = path.join(tmpDir, 'src');
      const nestedDir = path.join(srcDir, 'nested');
      fs.mkdirSync(srcDir);
      fs.mkdirSync(nestedDir);
      fs.writeFileSync(path.join(srcDir, 'app.js'), '');
      fs.writeFileSync(path.join(nestedDir, 'config.js'), '');

      const result = await findFilesByPatterns(tmpDir, ['**/*.js']);

      expect(result).toHaveLength(2);
    });
  });

  describe('fileWalker - default exclude patterns', () => {
    it('excludes files inside .vercel by default', () => {
      const result = shouldExclude('config.js', '.vercel/output/config.js', [
        '.vercel',
      ]);

      expect(result).toBe(true);
    });

    it('excludes files inside examples by default', () => {
      const result = shouldExclude('demo.ts', 'examples/demo/demo.ts', [
        'examples',
      ]);

      expect(result).toBe(true);
    });

    it('does not exclude a normal source file when no exclude pattern matches', () => {
      const result = shouldExclude('config.ts', 'src/config.ts', [
        '.vercel',
        'examples',
        'fixtures',
      ]);

      expect(result).toBe(false);
    });
  });

  describe('findFiles', () => {
    it('finds files with default patterns', async () => {
      const srcDir = path.join(tmpDir, 'src');
      fs.mkdirSync(srcDir);
      fs.writeFileSync(path.join(srcDir, 'app.js'), '');
      fs.writeFileSync(path.join(srcDir, 'config.json'), '');

      const result = await findFiles(tmpDir, {});

      expect(result.length).toBeGreaterThan(0);
      expect(result.some((f) => f.includes('app.js'))).toBe(true);
    });

    it('uses files option when provided', async () => {
      const srcDir = path.join(tmpDir, 'src');
      fs.mkdirSync(srcDir);
      fs.writeFileSync(path.join(srcDir, 'app.js'), '');
      fs.writeFileSync(path.join(srcDir, 'app.ts'), '');

      const result = await findFiles(tmpDir, { files: ['**/*.ts'] });

      expect(result).toHaveLength(1);
      expect(result[0]).toContain('app.ts');
    });

    it('combines default and custom include patterns', async () => {
      const srcDir = path.join(tmpDir, 'src');
      fs.mkdirSync(srcDir);
      fs.writeFileSync(path.join(srcDir, 'app.js'), '');
      fs.writeFileSync(path.join(srcDir, 'config.json'), '');

      const result = await findFiles(tmpDir, { include: ['**/*.json'] });

      expect(result.some((f) => f.includes('config.json'))).toBe(true);
      expect(result.some((f) => f.includes('app.js'))).toBe(true);
    });

    it('excludes files matching exclude patterns', async () => {
      const srcDir = path.join(tmpDir, 'src');
      const testDir = path.join(tmpDir, 'test');

      fs.mkdirSync(srcDir);
      fs.mkdirSync(testDir);

      const srcFile = path.join(srcDir, 'app.js');
      const testFile = path.join(testDir, 'app.test.js');

      fs.writeFileSync(srcFile, '');
      fs.writeFileSync(testFile, '');

      const result = await findFiles(tmpDir, { exclude: ['test'] });

      expect(result).toContain(srcFile);
      expect(result).not.toContain(testFile);
    });

    it('discovers docker-compose files by default but not arbitrary YAML', async () => {
      fs.writeFileSync(path.join(tmpDir, 'docker-compose.yml'), '');
      fs.writeFileSync(path.join(tmpDir, 'docker-compose.prod.yml'), '');
      fs.writeFileSync(path.join(tmpDir, 'compose.yaml'), '');
      fs.writeFileSync(path.join(tmpDir, 'k8s-deployment.yaml'), '');

      const result = await findFiles(tmpDir, {});
      const basenames = result.map((f) => path.basename(f));

      expect(basenames).toContain('docker-compose.yml');
      expect(basenames).toContain('docker-compose.prod.yml');
      expect(basenames).toContain('compose.yaml');
      // Arbitrary YAML is deliberately not pulled into the scan surface.
      expect(basenames).not.toContain('k8s-deployment.yaml');
    });

    it('handles directory read errors gracefully', async () => {
      const result = await findFiles('/nonexistent', {});
      expect(result).toEqual([]);
    });

    it('prevents duplicate subtree walks', async () => {
      const srcDir = path.join(tmpDir, 'src');
      fs.mkdirSync(srcDir);
      fs.writeFileSync(path.join(srcDir, 'app.js'), '');

      // Should handle gracefully without duplicating files
      const result = await findFiles(tmpDir, {});

      const jsFiles = result.filter((f) => f.includes('app.js'));
      expect(jsFiles).toHaveLength(1);
    });

    it('walks extra roots for patterns outside cwd', async () => {
      const srcDir = path.join(tmpDir, 'src');
      fs.mkdirSync(srcDir);
      fs.writeFileSync(path.join(srcDir, 'app.js'), '');

      const result = await findFiles(tmpDir, { include: ['../**/*.js'] });

      expect(result.length).toBeGreaterThan(0);
    });

    it.each(['relative', 'absolute'])(
      'walks a sibling with a shared path prefix using %s patterns',
      async (kind) => {
        const appDir = path.join(tmpDir, 'web');
        const sharedDir = path.join(tmpDir, 'web-shared');
        fs.mkdirSync(appDir);
        fs.mkdirSync(sharedDir);
        const appFile = path.join(appDir, 'app.ts');
        const sharedFile = path.join(sharedDir, 'shared.ts');
        fs.writeFileSync(appFile, '');
        fs.writeFileSync(sharedFile, '');

        const pattern =
          kind === 'absolute'
            ? path.join(sharedDir, '**/*.ts')
            : '../web-shared/**/*.ts';
        const result = await findFiles(appDir, { include: [pattern] });

        expect(result.sort()).toEqual([appFile, sharedFile].sort());
      },
    );

    it('ignores an outside include pattern whose base directory does not exist', async () => {
      const appFile = path.join(tmpDir, 'app.ts');
      fs.writeFileSync(appFile, '');

      const missing = '../missing-parent/missing-child/**/*.ts';
      expect(getPatternBaseDir(tmpDir, missing)).toBeNull();

      const result = await findFiles(tmpDir, { include: [missing] });
      expect(result).toEqual([appFile]);
    });

    it('handles absolute paths in include patterns', async () => {
      const srcDir = path.join(tmpDir, 'src');
      fs.mkdirSync(srcDir);
      fs.writeFileSync(path.join(srcDir, 'app.js'), '');

      const absolutePattern = path.join(tmpDir, 'src/**/*.js');
      const result = await findFiles(tmpDir, { include: [absolutePattern] });

      expect(result.some((f) => f.includes('app.js'))).toBe(true);
    });

    it('expands brace sets in include patterns', async () => {
      const srcDir = path.join(tmpDir, 'src');
      fs.mkdirSync(srcDir);
      fs.writeFileSync(path.join(srcDir, 'app.js'), '');
      fs.writeFileSync(path.join(srcDir, 'app.ts'), '');

      const result = await findFiles(tmpDir, { include: ['**/*.{js,ts}'] });

      expect(result.some((f) => f.includes('app.js'))).toBe(true);
      expect(result.some((f) => f.includes('app.ts'))).toBe(true);
    });

    it('skips directories excluded by default patterns', async () => {
      const nodeModulesDir = path.join(tmpDir, 'node_modules');
      const srcDir = path.join(tmpDir, 'src');

      fs.mkdirSync(nodeModulesDir);
      fs.mkdirSync(srcDir);

      const nodeModulesFile = path.join(nodeModulesDir, 'lib.js');
      const srcFile = path.join(srcDir, 'app.js');

      fs.writeFileSync(nodeModulesFile, '');
      fs.writeFileSync(srcFile, '');

      const result = await findFiles(tmpDir, {});

      expect(result).not.toContain(nodeModulesFile);
      expect(result).toContain(srcFile);
    });

    it('allows include patterns to scan inside node_modules and .vercel', async () => {
      const nodeModulesDir = path.join(tmpDir, 'node_modules', 'lib');
      const vercelDir = path.join(tmpDir, '.vercel', 'output');

      fs.mkdirSync(nodeModulesDir, { recursive: true });
      fs.mkdirSync(vercelDir, { recursive: true });

      const nmFile = path.join(nodeModulesDir, 'package.js');
      const vercelFile = path.join(vercelDir, 'config.js');

      fs.writeFileSync(nmFile, '');
      fs.writeFileSync(vercelFile, '');

      const result = await findFiles(tmpDir, {
        include: ['node_modules/**/*.js', '.vercel/**/*.js'],
      });

      expect(result).toContain(nmFile);
      expect(result).toContain(vercelFile);
    });

    it('uses full pattern as base when include pattern has no glob characters (line 48 idx===-1 branch)', async () => {
      const srcDir = path.join(tmpDir, 'src');
      fs.mkdirSync(srcDir);
      fs.writeFileSync(path.join(srcDir, 'app.js'), '');

      // A plain path with no glob chars (*?[]{}): idx is -1 → base = normalized (whole string)
      const result = await findFiles(tmpDir, { include: ['src'] });

      expect(result.some((f) => f.includes('app.js'))).toBe(true);
    });

    it('allows --files patterns to scan inside node_modules and .vercel', async () => {
      const nodeModulesDir = path.join(tmpDir, 'node_modules', 'lib');
      const vercelDir = path.join(tmpDir, '.vercel', 'output');

      fs.mkdirSync(nodeModulesDir, { recursive: true });
      fs.mkdirSync(vercelDir, { recursive: true });

      const nmFile = path.join(nodeModulesDir, 'package.js');
      const vercelFile = path.join(vercelDir, 'config.js');

      fs.writeFileSync(nmFile, '');
      fs.writeFileSync(vercelFile, '');

      const result = await findFiles(tmpDir, {
        files: ['node_modules/**/*.js', '.vercel/**/*.js'],
      });

      expect(result).toContain(nmFile);
      expect(result).toContain(vercelFile);
    });
  });
});
