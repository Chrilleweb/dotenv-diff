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

function makeProject() {
  const cwd = makeTmpDir();
  tmpDirs.push(cwd);
  fs.mkdirSync(path.join(cwd, 'src'));
  fs.writeFileSync(
    path.join(cwd, 'src/index.ts'),
    'const a = 1;\nconst url = process.env.API_URL;\n',
  );
  fs.writeFileSync(path.join(cwd, '.env.example'), 'OTHER=\n');
  return cwd;
}

const env = { ...process.env, GITHUB_WORKSPACE: '' };

describe('--github-annotations', () => {
  it('prints an error annotation on the line using a missing key', () => {
    const cwd = makeProject();
    const res = runCli(
      cwd,
      ['--example', '.env.example', '--ci', '--github-annotations'],
      env,
    );

    expect(res.status).toBe(1);
    expect(res.stdout).toContain(
      '::error file=src/index.ts,line=2,title=dotenv-diff%3A Missing environment variable::API_URL is used but not defined in .env.example',
    );
  });

  it('does not print annotations without the flag', () => {
    const cwd = makeProject();
    const res = runCli(cwd, ['--example', '.env.example', '--ci'], env);
    expect(res.stdout).not.toContain('::error');
  });

  it('keeps stdout valid JSON and writes annotations to stderr with --json', () => {
    const cwd = makeProject();
    const res = runCli(
      cwd,
      ['--example', '.env.example', '--ci', '--json', '--github-annotations'],
      env,
    );

    expect(() => JSON.parse(res.stdout)).not.toThrow();
    expect(res.stderr).toContain('::error file=src/index.ts,line=2');
  });
});
