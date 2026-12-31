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

type Missing = {
  variable: string;
  usages: { pattern: string; line: number }[];
}[];

function missingOf(stdout: string): Missing {
  return (JSON.parse(stdout) as { missing?: Missing }).missing ?? [];
}

function writeProject(cwd: string, file: string, content: string) {
  fs.mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
  fs.writeFileSync(path.join(cwd, file), content);
  fs.writeFileSync(path.join(cwd, '.env'), 'REAL=1\n');
}

describe('AST-based env usage detection', () => {
  it('ignores usages inside strings and follows aliases', () => {
    const cwd = tmpDir();
    writeProject(
      cwd,
      'src/index.ts',
      [
        'const a = process.env.REAL;',
        'const s = "process.env.IN_STRING";',
        'const env = process.env;',
        'env.ALIASED;',
      ].join('\n'),
    );

    const res = runCli(cwd, ['--json']);
    const missing = missingOf(res.stdout);

    expect(missing.map((m) => m.variable)).toEqual(['ALIASED']);
    expect(missing[0]!.usages[0]).toMatchObject({
      pattern: 'process.env',
      line: 4,
    });
  });

  it('scans Vue script blocks with the AST and the template with regex', () => {
    const cwd = tmpDir();
    writeProject(
      cwd,
      'src/App.vue',
      [
        '<script setup lang="ts">',
        'const s = "import.meta.env.VITE_IN_STRING";',
        'const url = import.meta.env.VITE_URL;',
        '</script>',
        '<template><p>{{ url }}</p></template>',
      ].join('\n'),
    );

    const res = runCli(cwd, ['--json']);

    expect(missingOf(res.stdout).map((m) => m.variable)).toEqual(['VITE_URL']);
  });

  it('falls back to regex for files with syntax errors', () => {
    const cwd = tmpDir();
    writeProject(
      cwd,
      'src/broken.ts',
      'const a = process.env.BROKEN_FILE;\nfunction (( {',
    );

    const res = runCli(cwd, ['--json']);

    expect(missingOf(res.stdout).map((m) => m.variable)).toEqual([
      'BROKEN_FILE',
    ]);
  });
});
