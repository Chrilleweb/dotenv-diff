import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { makeTmpDir, rmrf } from '../utils/fs-helpers.js';
import { buildOnce, runCli, cleanupBuild } from '../utils/cli-helpers.js';

const tmpDirs: string[] = [];

beforeAll(() => {
  buildOnce();
});

afterAll(() => {
  cleanupBuild();
});

afterEach(() => {
  while (tmpDirs.length) {
    const dir = tmpDirs.pop();
    if (dir) rmrf(dir);
  }
});

function tmpDir() {
  const dir = makeTmpDir();
  tmpDirs.push(dir);
  return dir;
}

describe('monorepo shared package scanning', () => {
  it('reports missing variables in a sibling package with a shared path prefix', () => {
    const root = tmpDir();
    const cwd = path.join(root, 'web');
    const shared = path.join(root, 'web-shared');
    fs.mkdirSync(cwd);
    fs.mkdirSync(shared);
    fs.writeFileSync(path.join(cwd, '.env.example'), 'APP_FLAG=\n');
    fs.writeFileSync(
      path.join(cwd, 'app.ts'),
      'const a = process.env.APP_FLAG;',
    );
    fs.writeFileSync(
      path.join(shared, 'shared.ts'),
      'const b = process.env.SHARED_FLAG;',
    );

    const res = runCli(cwd, [
      '--example',
      '.env.example',
      '--include-files',
      '../web-shared/**/*',
      '--ci',
      '--json',
    ]);
    const output = JSON.parse(res.stdout);

    expect(res.status).toBe(1);
    expect(output.stats.filesScanned).toBe(2);
    expect(output.missing).toHaveLength(1);
    expect(output.missing[0]).toMatchObject({
      variable: 'SHARED_FLAG',
      usages: [{ file: '../web-shared/shared.ts' }],
    });
  });
});

describe('monorepo nested .env.example matching', () => {
  it('does not flag a variable documented in a nested .env.example (issue #3)', () => {
    const cwd = tmpDir();

    // Root example documents a shared variable; nested example documents its own.
    fs.writeFileSync(path.join(cwd, '.env.example'), 'DATABASE_URL=\n');
    fs.mkdirSync(path.join(cwd, 'upgrade-impact', 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, 'upgrade-impact', '.env.example'),
      'OPENAI_API_KEY=\n',
    );
    fs.writeFileSync(
      path.join(cwd, 'upgrade-impact', 'src', 'generate-ai.ts'),
      'const a = process.env.OPENAI_API_KEY;\nconst b = process.env.DATABASE_URL;\n',
    );
    // A variable that is documented nowhere must still be reported.
    fs.mkdirSync(path.join(cwd, 'e2e'), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, 'e2e', 'run.ts'),
      'const c = process.env.TOTALLY_UNDOCUMENTED;\n',
    );

    const res = runCli(cwd, ['--example', '.env.example', '--json']);
    const output = JSON.parse(res.stdout);
    const missing = (output.missing ?? []).map(
      (m: { variable: string }) => m.variable,
    );

    expect(missing).toContain('TOTALLY_UNDOCUMENTED');
    expect(missing).not.toContain('OPENAI_API_KEY');
    expect(missing).not.toContain('DATABASE_URL');
  });
});

describe('no-flag autoscan', () => {
  it('will warn about .env not ignored by .gitignore', () => {
    const cwd = tmpDir();

    fs.mkdirSync(path.join(cwd, '.git'));
    fs.writeFileSync(path.join(cwd, '.env'), 'API_KEY=test\n');

    fs.writeFileSync(path.join(cwd, '.gitignore'), 'node_modules\n');

    fs.mkdirSync(path.join(cwd, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, 'src', 'index.ts'),
      'const apiKey = process.env.API_KEY;'.trimStart(),
    );

    const res = runCli(cwd, []);
    expect(res.status).toBe(0);
    expect(res.stdout).toContain('not ignored by git');
  });

  it('will auto-fix .env not ignored by .gitignore with --fix', () => {
    const cwd = tmpDir();

    fs.mkdirSync(path.join(cwd, '.git'));
    fs.writeFileSync(path.join(cwd, '.env'), 'API_KEY=test\n');

    fs.writeFileSync(path.join(cwd, '.gitignore'), 'node_modules\n');

    fs.mkdirSync(path.join(cwd, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, 'src', 'index.ts'),
      'const apiKey = process.env.API_KEY;'.trimStart(),
    );

    const res = runCli(cwd, ['--fix']);
    expect(res.status).toBe(0);

    const gitignore = fs.readFileSync(path.join(cwd, '.gitignore'), 'utf-8');
    expect(gitignore).toContain('.env');
  });
  it('will ignore <!-- dotenv-diff-ignore --> and block comments in .env files', () => {
    const cwd = tmpDir();

    fs.mkdirSync(path.join(cwd, 'src'), { recursive: true });

    // Skriv +page.svelte med både inline og blok-ignore
    fs.writeFileSync(
      path.join(cwd, 'src', '+page.svelte'),
      `
      // Inline ignore test
      const apiKey = process.env.API_KEY; <!-- dotEnv- difF-   igNore -->
      const secret = process.env.SECRET; // should be detected

      // Block ignore test
      <!-- dotenv-diff-ignore-start -->
      <p>Environment: "https://thisissecrethttpslasdasdasdasdasd.com"</p>
      <!-- dotenv-diff-ignore-end -->

      <p>Environment: "https://thisissecrethttpslasdasdasdasdasd.com"</p> <!-- dotenv-diff-ignore -->

      const visible = process.env.VISIBLE; // should be detected
    `.trim(),
    );

    const res = runCli(cwd, []);

    expect(res.status).toBe(0);
    expect(res.stdout).not.toContain('Potential secrets detected in codebase:');
  });
  it('skips usages in multi-line ignore blocks and block comments', () => {
    const cwd = tmpDir();

    fs.writeFileSync(path.join(cwd, '.env'), 'A=1\n');
    fs.mkdirSync(path.join(cwd, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, 'src', 'a.ts'),
      [
        '// dotenv-diff-ignore-start',
        'const one = 1;',
        'const k = process.env.TS_BLOCK;',
        '// dotenv-diff-ignore-end',
        '/*',
        '  process.env.IN_BLOCK_COMMENT',
        '*/',
        'const visible = process.env.VISIBLE;',
      ].join('\n'),
    );
    fs.writeFileSync(
      path.join(cwd, 'src', 'b.svelte'),
      [
        '<!-- dotenv-diff-ignore-start -->',
        '<div>',
        '<p>{import.meta.env.HTML_BLOCK}</p>',
        '</div>',
        '<!-- dotenv-diff-ignore-end -->',
      ].join('\n'),
    );

    const res = runCli(cwd, ['--ci', '--json']);
    const output = JSON.parse(res.stdout);
    const missing = output.missing.map((m: { variable: string }) => m.variable);

    expect(missing).toEqual(['VISIBLE']);
  });

  it('does not let an unclosed HTML comment in one file hide usages in other files', () => {
    const cwd = tmpDir();

    fs.writeFileSync(path.join(cwd, '.env'), 'A=1\n');
    fs.mkdirSync(path.join(cwd, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, 'src', 'a.svelte'),
      '<!-- old: {process.env.OLD_THING}\n',
    );
    fs.writeFileSync(
      path.join(cwd, 'src', 'b.ts'),
      'const y = process.env.REAL_ONE;\nconst z = process.env.REAL_TWO;\n',
    );

    const res = runCli(cwd, ['--ci', '--json']);
    const output = JSON.parse(res.stdout);
    const missing = output.missing.map((m: { variable: string }) => m.variable);

    expect(missing).toEqual(['REAL_ONE', 'REAL_TWO']);
  });
  it('will respect ignoreUrls from dotenv-diff.config.json and skip matching HTTPS warnings', () => {
    const cwd = tmpDir();

    fs.writeFileSync(
      path.join(cwd, 'dotenv-diff.config.json'),
      JSON.stringify(
        {
          strict: false,
          example: '.env.example',
          ignore: ['NODE_ENV'],
          ignoreUrls: ['https://ingenfejl.com'],
        },
        null,
        2,
      ),
    );

    fs.mkdirSync(path.join(cwd, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, 'src', 'index.ts'),
      'const url = "https://ingenfejl.com";',
    );

    const res = runCli(cwd, []);

    expect(res.status).toBe(0);
    expect(res.stdout).not.toContain('Potential secrets detected in codebase');
    expect(res.stdout).not.toContain('https://ingenfejl.com');
  });
  it('--init will create a sample config file and do nothing else', () => {
    const cwd = tmpDir();

    const res = runCli(cwd, ['--init']);

    expect(res.status).toBe(0);
    expect(res.stdout).toContain('▸ Config created');

    const configPath = path.join(cwd, 'dotenv-diff.config.json');
    expect(fs.existsSync(configPath)).toBe(true);

    const configContent = fs.readFileSync(configPath, 'utf-8');
    const config = JSON.parse(configContent);
    expect(config).toEqual({
      strict: false,
      example: '.env.example',
      ignore: ['NODE_ENV', 'VITE_MODE'],
      ignoreUrls: ['https://example.com'],
    });
  });
  it('--explain exits with 1 when the key is not defined in any env file', () => {
    const cwd = tmpDir();
    fs.writeFileSync(path.join(cwd, '.env'), 'OTHER=1\n');
    fs.writeFileSync(
      path.join(cwd, 'index.js'),
      'console.log(process.env.API_KEY);\n',
    );

    const missing = runCli(cwd, ['--explain', 'API_KEY']);
    expect(missing.status).toBe(1);

    fs.writeFileSync(path.join(cwd, '.env'), 'API_KEY=1\n');
    const defined = runCli(cwd, ['--explain', 'API_KEY']);
    expect(defined.status).toBe(0);
  });
  it('--init when config file already exists will do nothing and notify user', () => {
    const cwd = tmpDir();

    const configPath = path.join(cwd, 'dotenv-diff.config.json');
    fs.writeFileSync(configPath, '{}');

    const res = runCli(cwd, ['--init']);

    expect(res.status).toBe(0);
    expect(res.stdout).toContain('▸ Config already exists');
  });
  it('will apply all options from dotenv-diff.config.json correctly', () => {
    const cwd = tmpDir();

    fs.writeFileSync(
      path.join(cwd, 'dotenv-diff.config.json'),
      JSON.stringify(
        {
          checkValues: true,
          ci: true,
          yes: true,
          allowDuplicates: true,
          fix: true,
          json: false,
          env: '.env',
          noCompare: false,
          example: '.env.example',
          ignore: ['NODE_ENV', 'VITE_MODE', 'SECRET_KEY'],
          ignoreRegex: ['^TEST_'],
          only: ['missing', 'extra'],
          compare: false,
          noColor: true,
          scanUsage: false,
          includeFiles: ['src/**/*.ts'],
          excludeFiles: ['**/*.spec.ts'],
          showUnused: false,
          showStats: false,
          files: ['src/specific.ts'],
          secrets: false,
          strict: false,
          ignoreUrls: ['https://ignoreme.com'],
        },
        null,
        2,
      ),
    );

    fs.writeFileSync(path.join(cwd, '.env'), 'API_KEY=test\nSECRET_KEY=123\n');
    fs.writeFileSync(path.join(cwd, '.env.example'), 'API_KEY=\nSECRET_KEY=\n');

    fs.mkdirSync(path.join(cwd, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, 'src', 'specific.ts'),
      `const url = "https://ignoreme.com";
     const api = process.env.API_KEY;
     const test = process.env.TEST_SHOULD_BE_IGNORED;`,
    );

    const res = runCli(cwd, []);
    expect(res.status).toBe(0);
    expect(res.stderr).toContain('Loaded');
    expect(res.stdout).not.toContain('Scan Statistics');
    expect(res.stdout).not.toContain('SECRET_KEY');
  });

  it('should warn about potential secret foound i .env.example', () => {
    const cwd = tmpDir();

    fs.mkdirSync(path.join(cwd, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, 'src', 'index.js'),
      'const key = proccess.env.API_KEY',
    );

    fs.writeFileSync(
      path.join(cwd, '.env.example'),
      'API_KEY=sk_test_4eC39HqLyjWDarjtT1zdp7dc\n',
    );

    const res = runCli(cwd, ['--example', '.env.example', '--strict']);
    expect(res.status).toBe(1);
    expect(res.stdout).toContain('▸ Potential secrets in .env.example');
    expect(res.stdout).toContain('API_KEY');
  });
  it('should not warn about potential secret found in .env.example', () => {
    const cwd = tmpDir();

    fs.mkdirSync(path.join(cwd, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, 'src', 'index.js'),
      "console.log('hello');",
    );

    fs.writeFileSync(path.join(cwd, '.env.example'), 'API_KEY=EXAMPLE_KEY\n');

    const res = runCli(cwd, ['--example', '.env.example']);
    expect(res.status).toBe(0);
    expect(res.stdout).not.toContain('▸ Potential secrets in .env.example');
  });

  it('exit code if potential real secrets found in .env.example is high', () => {
    const cwd = tmpDir();

    fs.mkdirSync(path.join(cwd, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, 'src', 'index.js'),
      'const key = proccess.env.API_KEY',
    );

    fs.writeFileSync(
      path.join(cwd, '.env.example'),
      'API_KEY=sk_test_4eC39HqLyjWDarjtT1zdp7dc\n',
    );

    const res = runCli(cwd, ['--example', '.env.example']);
    expect(res.status).toBe(1);
    expect(res.stdout).toContain('▸ Potential secrets in .env.example');
  });

  it('will ingore files with excludeFiles option in config', () => {
    const cwd = tmpDir();

    fs.writeFileSync(
      path.join(cwd, 'dotenv-diff.config.json'),
      JSON.stringify(
        {
          excludeFiles: ['src/ignore/**'],
        },
        null,
        2,
      ),
    );

    fs.mkdirSync(path.join(cwd, 'src', 'ignore'), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, 'src', 'ignore', 'index.ts'),
      'const secret = "sk_test_4eC39HqLyjWDarjtT1zdp7dc";',
    );

    const res = runCli(cwd, []);
    expect(res.status).toBe(0);
    expect(res.stdout).not.toContain('▸ Potential secrets in .env.example');
  });

  it('excludes a single file using exclude option', () => {
    const cwd = tmpDir();

    fs.writeFileSync(
      path.join(cwd, 'dotenv-diff.config.json'),
      JSON.stringify(
        {
          exclude: ['src/secret.ts'],
        },
        null,
        2,
      ),
    );

    fs.mkdirSync(path.join(cwd, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, 'src', 'secret.ts'),
      'const secret = "sk_live_123456789";',
    );

    const res = runCli(cwd, []);
    expect(res.stdout).not.toContain('▸ Potential secrets in .env.example');
    expect(res.status).toBe(0);
  });

  it('Will handle cross-platform / different path styles (MISSING)', () => {
    const cwd = tmpDir();

    fs.writeFileSync(path.join(cwd, '.env'), '');

    fs.mkdirSync(path.join(cwd, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, 'src', 'index.ts'),
      'const db = process.env.DATABASE_URL;',
    );

    const res = runCli(cwd, []);
    expect(res.status).toBe(1);
    expect(res.stdout).toContain('src/index.ts');
  });
});

describe('It will prompt to ask to create .env file is no .env files are found', () => {
  it('should create .env file automatically with --yes flag when none found', () => {
    const cwd = tmpDir();

    fs.mkdirSync(path.join(cwd, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, 'src', 'index.ts'),
      'const apiKey = process.env.API_KEY;',
    );

    const res = runCli(cwd, ['--yes']);

    expect(res.status).toBe(1); // fails because API_KEY is missing
    expect(fs.existsSync(path.join(cwd, '.env'))).toBe(true);
  });

  it('should not prompt in CI mode when no .env file found', () => {
    const cwd = tmpDir();

    fs.mkdirSync(path.join(cwd, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, 'src', 'index.ts'),
      'const apiKey = process.env.API_KEY;',
    );

    const res = runCli(cwd, ['--ci']);

    expect(res.status).toBe(0);
    expect(res.stdout).not.toContain('Do you want to create a .env?');
    expect(res.stdout).not.toContain('Created empty .env');
    expect(fs.existsSync(path.join(cwd, '.env'))).toBe(false);
  });

  it('should not create .env if already exists', () => {
    const cwd = tmpDir();

    fs.mkdirSync(path.join(cwd, 'src'), { recursive: true });
    fs.writeFileSync(path.join(cwd, '.env'), 'EXISTING_KEY=value\n');
    fs.writeFileSync(
      path.join(cwd, 'src', 'index.ts'),
      'const apiKey = process.env.API_KEY;',
    );

    const res = runCli(cwd, ['--yes']);

    expect(res.status).toBe(1);
    expect(res.stdout).not.toContain('Created empty .env');
    const envContent = fs.readFileSync(path.join(cwd, '.env'), 'utf-8');
    expect(envContent).toBe('EXISTING_KEY=value\n');
  });

  it('should not create a new .env file when --yes and --json flags are used together', () => {
    const cwd = tmpDir();

    fs.mkdirSync(path.join(cwd, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(cwd, 'src', 'index.ts'),
      'const apiKey = process.env.API_KEY;',
    );

    const res = runCli(cwd, ['--yes', '--json']);

    expect(res.status).toBe(0);
    expect(res.stdout).not.toContain('Created empty .env');
    expect(fs.existsSync(path.join(cwd, '.env'))).toBe(false);

    // Should still output JSON
    const lines = res.stdout.split('\n');
    const jsonLine = lines.find((line) => line.trim().startsWith('{'));
    expect(jsonLine).toBeDefined();
  });

  it('should create .env in correct working directory', () => {
    const cwd = tmpDir();
    const subdir = path.join(cwd, 'subfolder');

    fs.mkdirSync(path.join(subdir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(subdir, 'src', 'index.ts'),
      'const apiKey = process.env.API_KEY;',
    );

    const res = runCli(subdir, ['--yes']);

    expect(res.status).toBe(1); // fails because API_KEY is missing
    expect(fs.existsSync(path.join(subdir, '.env'))).toBe(true);
    expect(fs.existsSync(path.join(cwd, '.env'))).toBe(false);
  });
});
