import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import path from 'path';
import os from 'os';
import fsSync from 'fs';
import { scanCodebase } from '../../../src/services/scanCodebase.js';
import type { EnvUsage, ScanOptions } from '../../../src/config/types.js';

// Mock dependencies
vi.mock('../../../src/services/fileWalker.js', () => ({
  findFiles: vi.fn(),
}));

vi.mock('../../../src/core/scan/scanFile.js', () => ({
  scanFile: vi.fn(),
}));

vi.mock('../../../src/core/scan/ast/scanFileAst.js', () => ({
  scanFileAst: vi.fn(),
}));

vi.mock('../../../src/services/loadAstScanner.js', () => ({
  loadAstScanner: vi.fn(),
}));

vi.mock('../../../src/ui/shared/printOptionErrors.js', () => ({
  printAstUnavailableWarning: vi.fn(),
}));

vi.mock('../../../src/core/security/secretDetectors.js', () => ({
  detectSecretsInSource: vi.fn(),
}));

vi.mock('../../../src/ui/scan/printProgress.js', () => ({
  printProgress: vi.fn(),
}));

import { findFiles } from '../../../src/services/fileWalker.js';
import { scanFile } from '../../../src/core/scan/scanFile.js';
import { scanFileAst } from '../../../src/core/scan/ast/scanFileAst.js';
import type { AstScanner } from '../../../src/core/scan/ast/scanFileAst.js';
import { loadAstScanner } from '../../../src/services/loadAstScanner.js';
import { printAstUnavailableWarning } from '../../../src/ui/shared/printOptionErrors.js';
import { detectSecretsInSource } from '../../../src/core/security/secretDetectors.js';

describe('scanCodebase', () => {
  let tmpDir: string;
  let defaultOpts: ScanOptions;

  beforeEach(() => {
    tmpDir = fsSync.mkdtempSync(path.join(os.tmpdir(), 'scan-test-'));

    defaultOpts = {
      cwd: tmpDir,
      includeFiles: [],
      excludeFiles: [],
      ignore: [],
      ignoreRegex: [],
      files: [],
      secrets: false,
      ignoreUrls: [],
      json: false,
    };

    // Reset all mocks
    vi.clearAllMocks();
    vi.mocked(loadAstScanner).mockResolvedValue({} as AstScanner);
  });

  afterEach(() => {
    fsSync.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe('basic scanning', () => {
    it('scans files and returns usages', async () => {
      const testFile = path.join(tmpDir, 'app.js');
      fsSync.writeFileSync(testFile, 'const x = process.env.API_KEY;');

      vi.mocked(findFiles).mockResolvedValue([testFile]);
      vi.mocked(scanFileAst).mockReturnValue([
        {
          variable: 'API_KEY',
          file: testFile,
          line: 1,
          column: 10,
          pattern: 'process.env',
          context: 'const x = process.env.API_KEY;',
        },
      ]);

      const result = await scanCodebase(defaultOpts);

      expect(result.used).toHaveLength(1);
      expect(result.used[0]!.variable).toBe('API_KEY');
      expect(result.stats.filesScanned).toBe(1);
      expect(result.stats.totalUsages).toBe(1);
      expect(result.stats.uniqueVariables).toBe(1);
    });

    it('handles empty file list', async () => {
      vi.mocked(findFiles).mockResolvedValue([]);

      const result = await scanCodebase(defaultOpts);

      expect(result.used).toHaveLength(0);
      expect(result.stats.filesScanned).toBe(0);
      expect(result.stats.totalUsages).toBe(0);
      expect(result.stats.uniqueVariables).toBe(0);
    });

    it('collects config-schema declared keys from a whole-process.env loader', async () => {
      const testFile = path.join(tmpDir, 'env.ts');
      fsSync.writeFileSync(
        testFile,
        'const cfg = z.object({ CLIENT_ID_GITHUB: z.string(), CLIENT_SECRET_GITHUB: z.string() }).parse(process.env);',
      );

      vi.mocked(findFiles).mockResolvedValue([testFile]);
      vi.mocked(scanFileAst).mockReturnValue([]);

      const result = await scanCodebase(defaultOpts);

      expect(result.declaredKeys?.sort()).toEqual([
        'CLIENT_ID_GITHUB',
        'CLIENT_SECRET_GITHUB',
      ]);
    });

    it('handles files with no usages', async () => {
      const testFile = path.join(tmpDir, 'app.js');
      fsSync.writeFileSync(testFile, 'const x = 42;');

      vi.mocked(findFiles).mockResolvedValue([testFile]);
      vi.mocked(scanFileAst).mockReturnValue([]);

      const result = await scanCodebase(defaultOpts);

      expect(result.used).toHaveLength(0);
      expect(result.stats.filesScanned).toBe(1);
    });
  });

  describe('file reading', () => {
    it.skipIf(process.platform === 'win32')(
      'skips files that cannot be read',
      async () => {
        const testFile = path.join(tmpDir, 'unreadable.js');
        fsSync.writeFileSync(testFile, 'content');
        fsSync.chmodSync(testFile, 0o000); // Make file unreadable

        vi.mocked(findFiles).mockResolvedValue([testFile]);

        const result = await scanCodebase(defaultOpts);

        expect(result.stats.filesScanned).toBe(0);

        // Restore permissions for cleanup
        fsSync.chmodSync(testFile, 0o644);
      },
    );

    it.skipIf(process.platform === 'win32')(
      'continues scanning after encountering unreadable file',
      async () => {
        const unreadableFile = path.join(tmpDir, 'unreadable.js');
        const readableFile = path.join(tmpDir, 'readable.js');

        fsSync.writeFileSync(unreadableFile, 'content');
        fsSync.writeFileSync(readableFile, 'const x = process.env.KEY;');
        fsSync.chmodSync(unreadableFile, 0o000);

        vi.mocked(findFiles).mockResolvedValue([unreadableFile, readableFile]);
        vi.mocked(scanFileAst).mockReturnValue([
          {
            variable: 'KEY',
            file: readableFile,
            line: 1,
            column: 10,
            pattern: 'process.env',
            context: 'const x = process.env.KEY;',
          },
        ]);

        const result = await scanCodebase(defaultOpts);

        expect(result.stats.filesScanned).toBe(1);
        expect(result.used).toHaveLength(1);

        fsSync.chmodSync(unreadableFile, 0o644);
      },
    );

    it.runIf(process.platform === 'win32')(
      'skips files that cannot be read (Windows)',
      async () => {
        // On Windows, we test file read errors by providing a non-existent file path
        const nonExistentFile = path.join(
          tmpDir,
          'non-existent-dir',
          'file.js',
        );

        vi.mocked(findFiles).mockResolvedValue([nonExistentFile]);

        const result = await scanCodebase(defaultOpts);

        expect(result.stats.filesScanned).toBe(0);
      },
    );

    it.runIf(process.platform === 'win32')(
      'continues scanning after encountering unreadable file (Windows)',
      async () => {
        const nonExistentFile = path.join(
          tmpDir,
          'non-existent-dir',
          'file.js',
        );
        const readableFile = path.join(tmpDir, 'readable.js');

        fsSync.writeFileSync(readableFile, 'const x = process.env.KEY;');

        vi.mocked(findFiles).mockResolvedValue([nonExistentFile, readableFile]);
        vi.mocked(scanFileAst).mockReturnValue([
          {
            variable: 'KEY',
            file: readableFile,
            line: 1,
            column: 10,
            pattern: 'process.env',
            context: 'const x = process.env.KEY;',
          },
        ]);

        const result = await scanCodebase(defaultOpts);

        expect(result.stats.filesScanned).toBe(1);
        expect(result.used).toHaveLength(1);
      },
    );
  });

  describe('ignored variables', () => {
    it('filters out default excluded variables like CI', async () => {
      const testFile = path.join(tmpDir, 'app.js');
      fsSync.writeFileSync(testFile, 'if (process.env.CI) {}');

      vi.mocked(findFiles).mockResolvedValue([testFile]);
      vi.mocked(scanFileAst).mockReturnValue([
        {
          variable: 'CI',
          file: testFile,
          line: 1,
          column: 5,
          pattern: 'process.env',
          context: 'if (process.env.CI) {}',
        },
      ]);

      const result = await scanCodebase(defaultOpts);

      expect(result.used).toHaveLength(0);
      expect(result.stats.totalUsages).toBe(0);
      expect(result.stats.uniqueVariables).toBe(0);
    });

    it('filters out ignored variables', async () => {
      const testFile = path.join(tmpDir, 'app.js');
      fsSync.writeFileSync(testFile, 'const x = process.env.API_KEY;');

      vi.mocked(findFiles).mockResolvedValue([testFile]);
      vi.mocked(scanFileAst).mockReturnValue([
        {
          variable: 'API_KEY',
          file: testFile,
          line: 1,
          column: 10,
          pattern: 'process.env',
          context: 'const x = process.env.API_KEY;',
        },
      ]);

      const result = await scanCodebase({
        ...defaultOpts,
        ignore: ['API_KEY'],
      });

      expect(result.used).toHaveLength(0);
    });

    it('filters out variables matching ignore regex', async () => {
      const testFile = path.join(tmpDir, 'app.js');
      fsSync.writeFileSync(testFile, 'const x = process.env.VITE_API_KEY;');

      vi.mocked(findFiles).mockResolvedValue([testFile]);
      vi.mocked(scanFileAst).mockReturnValue([
        {
          variable: 'VITE_API_KEY',
          file: testFile,
          line: 1,
          column: 10,
          pattern: 'process.env',
          context: 'const x = process.env.VITE_API_KEY;',
        },
      ]);

      const result = await scanCodebase({
        ...defaultOpts,
        ignoreRegex: [/^VITE_/],
      });

      expect(result.used).toHaveLength(0);
    });

    it('keeps variables that do not match ignore patterns', async () => {
      const testFile = path.join(tmpDir, 'app.js');
      fsSync.writeFileSync(testFile, 'const x = process.env.API_KEY;');

      vi.mocked(findFiles).mockResolvedValue([testFile]);
      vi.mocked(scanFileAst).mockReturnValue([
        {
          variable: 'API_KEY',
          file: testFile,
          line: 1,
          column: 10,
          pattern: 'process.env',
          context: 'const x = process.env.API_KEY;',
        },
      ]);

      const result = await scanCodebase({
        ...defaultOpts,
        ignore: ['OTHER_KEY'],
        ignoreRegex: [/^VITE_/],
      });

      expect(result.used).toHaveLength(1);
      expect(result.used[0]!.variable).toBe('API_KEY');
    });
  });

  describe('secret detection', () => {
    it('does not detect secrets when secrets option is false', async () => {
      const testFile = path.join(tmpDir, 'app.js');
      fsSync.writeFileSync(testFile, 'const key = "secret123";');

      vi.mocked(findFiles).mockResolvedValue([testFile]);
      vi.mocked(scanFileAst).mockReturnValue([]);

      const result = await scanCodebase({
        ...defaultOpts,
        secrets: false,
      });

      expect(detectSecretsInSource).not.toHaveBeenCalled();
      expect(result.secrets).toHaveLength(0);
    });

    it('filters out low severity secrets', async () => {
      const testFile = path.join(tmpDir, 'app.js');
      fsSync.writeFileSync(testFile, 'const key = "secret123";');

      vi.mocked(findFiles).mockResolvedValue([testFile]);
      vi.mocked(scanFileAst).mockReturnValue([]);
      vi.mocked(detectSecretsInSource).mockReturnValue([
        {
          file: 'app.js',
          line: 1,
          severity: 'low',
          message: 'Low severity secret',
          snippet: 'const key = "secret123";',
        },
        {
          file: 'app.js',
          line: 2,
          severity: 'high',
          message: 'High severity secret',
          snippet: 'const key = "secret456";',
        },
      ]);

      const result = await scanCodebase({
        ...defaultOpts,
        secrets: true,
      });

      expect(result.secrets).toHaveLength(1);
      expect(result.secrets[0]!.severity).toBe('high');
    });

    it('handles secret detection errors gracefully', async () => {
      const testFile = path.join(tmpDir, 'app.js');
      fsSync.writeFileSync(testFile, 'const key = "secret123";');

      vi.mocked(findFiles).mockResolvedValue([testFile]);
      vi.mocked(scanFileAst).mockReturnValue([]);
      vi.mocked(detectSecretsInSource).mockImplementation(() => {
        throw new Error('Detection failed');
      });

      const result = await scanCodebase({
        ...defaultOpts,
        secrets: true,
      });

      expect(result.secrets).toHaveLength(0);
    });
  });

  describe('logged variables', () => {
    it('tracks logged variables', async () => {
      const testFile = path.join(tmpDir, 'app.js');
      fsSync.writeFileSync(testFile, 'console.log(process.env.API_KEY);');

      vi.mocked(findFiles).mockResolvedValue([testFile]);
      vi.mocked(scanFileAst).mockReturnValue([
        {
          variable: 'API_KEY',
          file: testFile,
          line: 1,
          column: 10,
          pattern: 'process.env',
          context: 'console.log(process.env.API_KEY);',
          isLogged: true,
        },
      ]);

      const result = await scanCodebase(defaultOpts);

      expect(result.logged).toHaveLength(1);
      expect(result.logged[0]!.variable).toBe('API_KEY');
      expect(result.logged[0]!.isLogged).toBe(true);
    });

    it('does not track non-logged variables', async () => {
      const testFile = path.join(tmpDir, 'app.js');
      fsSync.writeFileSync(testFile, 'const x = process.env.API_KEY;');

      vi.mocked(findFiles).mockResolvedValue([testFile]);
      vi.mocked(scanFileAst).mockReturnValue([
        {
          variable: 'API_KEY',
          file: testFile,
          line: 1,
          column: 10,
          pattern: 'process.env',
          context: 'const x = process.env.API_KEY;',
          isLogged: false,
        },
      ]);

      const result = await scanCodebase(defaultOpts);

      expect(result.logged).toHaveLength(0);
    });
  });

  describe('file content map', () => {
    const usageIn = (file: string): EnvUsage => ({
      variable: 'API_KEY',
      file,
      line: 1,
      column: 0,
      pattern: 'process.env',
      context: 'process.env.API_KEY',
      isLogged: false,
    });

    it('stores content of files with env usages', async () => {
      const testFile = path.join(tmpDir, 'app.js');
      const content = 'const x = process.env.API_KEY;';
      fsSync.writeFileSync(testFile, content);

      vi.mocked(findFiles).mockResolvedValue([testFile]);
      vi.mocked(scanFileAst).mockReturnValue([usageIn('app.js')]);

      const result = await scanCodebase(defaultOpts);

      expect(result.fileContentMap).toBeDefined();
      expect(result.fileContentMap!.size).toBe(1);
      expect(result.fileContentMap!.get('app.js')).toBe(content);
    });

    it('does not store content of files without env usages', async () => {
      const usedFile = path.join(tmpDir, 'used.js');
      const unusedFile = path.join(tmpDir, 'unused.js');
      fsSync.writeFileSync(usedFile, 'const x = process.env.API_KEY;');
      fsSync.writeFileSync(unusedFile, 'const y = 1;');

      vi.mocked(findFiles).mockResolvedValue([usedFile, unusedFile]);
      vi.mocked(scanFileAst).mockImplementation((filePath) =>
        filePath === usedFile ? [usageIn('used.js')] : [],
      );

      const result = await scanCodebase(defaultOpts);

      expect(Array.from(result.fileContentMap!.keys())).toEqual(['used.js']);
      // Files without usages still count as scanned
      expect(result.stats.filesScanned).toBe(2);
    });

    it('normalizes file paths in content map', async () => {
      const srcDir = path.join(tmpDir, 'src');
      fsSync.mkdirSync(srcDir);
      const testFile = path.join(srcDir, 'app.js');
      fsSync.writeFileSync(testFile, 'const x = process.env.API_KEY;');

      vi.mocked(findFiles).mockResolvedValue([testFile]);
      vi.mocked(scanFileAst).mockReturnValue([usageIn('src/app.js')]);

      const result = await scanCodebase(defaultOpts);

      // Should use forward slashes even on Windows
      const keys = Array.from(result.fileContentMap!.keys());
      expect(keys[0]).toBe('src/app.js');
    });
  });

  describe('statistics', () => {
    it('counts unique variables correctly', async () => {
      const testFile = path.join(tmpDir, 'app.js');
      fsSync.writeFileSync(testFile, 'const x = process.env.API_KEY;');

      vi.mocked(findFiles).mockResolvedValue([testFile]);
      vi.mocked(scanFileAst).mockReturnValue([
        {
          variable: 'API_KEY',
          file: testFile,
          line: 1,
          column: 10,
          pattern: 'process.env',
          context: 'const x = process.env.API_KEY;',
        },
        {
          variable: 'API_KEY',
          file: testFile,
          line: 2,
          column: 10,
          pattern: 'process.env',
          context: 'const y = process.env.API_KEY;',
        },
        {
          variable: 'DB_URL',
          file: testFile,
          line: 3,
          column: 10,
          pattern: 'process.env',
          context: 'const z = process.env.DB_URL;',
        },
      ]);

      const result = await scanCodebase(defaultOpts);

      expect(result.stats.totalUsages).toBe(3);
      expect(result.stats.uniqueVariables).toBe(2);
    });
  });

  describe('minified file detection', () => {
    it('skips files with a minified file name', async () => {
      const testFile = path.join(tmpDir, 'bundle.min.js');
      fsSync.writeFileSync(testFile, 'const x = process.env.API_KEY;');

      vi.mocked(findFiles).mockResolvedValue([testFile]);

      const result = await scanCodebase(defaultOpts);

      expect(scanFileAst).not.toHaveBeenCalled();
      expect(result.stats.filesScanned).toBe(0);
    });

    it('skips large files that look like a bundle', async () => {
      const testFile = path.join(tmpDir, 'vendor.js');
      fsSync.writeFileSync(
        testFile,
        'var a=1;'.repeat(10_000) + 'process.env.API_KEY',
      );

      vi.mocked(findFiles).mockResolvedValue([testFile]);

      const result = await scanCodebase(defaultOpts);

      expect(scanFileAst).not.toHaveBeenCalled();
      expect(result.stats.filesScanned).toBe(0);
    });

    it('still scans a normal file that contains one long line', async () => {
      const testFile = path.join(tmpDir, 'icon.ts');
      fsSync.writeFileSync(
        testFile,
        `const icon = "${'x'.repeat(520)}";
const x = process.env.API_KEY;`,
      );

      vi.mocked(findFiles).mockResolvedValue([testFile]);
      vi.mocked(scanFileAst).mockReturnValue([]);

      const result = await scanCodebase(defaultOpts);

      expect(scanFileAst).toHaveBeenCalledOnce();
      expect(result.stats.filesScanned).toBe(1);
    });
  });

  describe('files option', () => {
    it('passes files option to findFiles when provided', async () => {
      vi.mocked(findFiles).mockResolvedValue([]);

      await scanCodebase({
        ...defaultOpts,
        files: ['src/**/*.js'],
      });

      expect(findFiles).toHaveBeenCalledWith(
        tmpDir,
        expect.objectContaining({
          files: ['src/**/*.js'],
        }),
      );
    });
    it('does not pass files option when empty', async () => {
      vi.mocked(findFiles).mockResolvedValue([]);

      await scanCodebase({ ...defaultOpts, files: [] });

      expect(findFiles).toHaveBeenCalledWith(
        tmpDir,
        expect.not.objectContaining({
          files: expect.anything(),
        }),
      );
    });
  });

  describe('integration scenarios', () => {
    it('handles multiple files with mixed usages', async () => {
      const file1 = path.join(tmpDir, 'app.js');
      const file2 = path.join(tmpDir, 'config.js');

      fsSync.writeFileSync(file1, 'const x = process.env.API_KEY;');
      fsSync.writeFileSync(file2, 'const y = process.env.DB_URL;');

      vi.mocked(findFiles).mockResolvedValue([file1, file2]);
      vi.mocked(scanFileAst)
        .mockReturnValueOnce([
          {
            variable: 'API_KEY',
            file: file1,
            line: 1,
            column: 10,
            pattern: 'process.env',
            context: 'const x = process.env.API_KEY;',
          },
        ])
        .mockReturnValueOnce([
          {
            variable: 'DB_URL',
            file: file2,
            line: 1,
            column: 10,
            pattern: 'process.env',
            context: 'const y = process.env.DB_URL;',
          },
        ]);

      const result = await scanCodebase(defaultOpts);

      expect(result.used).toHaveLength(2);
      expect(result.stats.filesScanned).toBe(2);
      expect(result.stats.uniqueVariables).toBe(2);
    });
  });

  describe('AST parser unavailable', () => {
    it('falls back to the regex scanner and warns', async () => {
      const testFile = path.join(tmpDir, 'app.js');
      fsSync.writeFileSync(testFile, 'const x = process.env.API_KEY;');

      vi.mocked(loadAstScanner).mockResolvedValue(undefined);
      vi.mocked(findFiles).mockResolvedValue([testFile]);
      vi.mocked(scanFile).mockReturnValue([
        {
          variable: 'API_KEY',
          file: 'app.js',
          line: 1,
          column: 11,
          pattern: 'process.env',
          context: 'const x = process.env.API_KEY;',
        },
      ]);

      const result = await scanCodebase(defaultOpts);

      expect(printAstUnavailableWarning).toHaveBeenCalledOnce();
      expect(scanFile).toHaveBeenCalledOnce();
      expect(scanFileAst).not.toHaveBeenCalled();
      expect(result.used.map((u) => u.variable)).toEqual(['API_KEY']);
    });
  });
});
