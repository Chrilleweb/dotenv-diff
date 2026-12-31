import { beforeAll, describe, expect, it } from 'vitest';
import { scanFileAst } from '../../../../../src/core/scan/ast/scanFileAst.js';
import type { AstScanner } from '../../../../../src/core/scan/ast/scanFileAst.js';
import { loadAstScanner } from '../../../../../src/services/loadAstScanner.js';
import type { EnvUsage, ScanOptions } from '../../../../../src/config/types.js';

const baseOpts: ScanOptions = {
  cwd: '/test/project',
  includeFiles: [],
  excludeFiles: [],
  ignore: [],
  ignoreRegex: [],
  files: [],
  secrets: false,
  ignoreUrls: [],
  json: false,
};

let scanner: AstScanner;

beforeAll(async () => {
  const loaded = await loadAstScanner();
  if (!loaded) throw new Error('oxc-parser could not be loaded');
  scanner = loaded;
});

/** Short tag per usage, e.g. `KEY`, `meta:KEY`, `sk:KEY`, sorted. */
const PREFIX: Record<string, string> = {
  'process.env': '',
  'import.meta.env': 'meta:',
  sveltekit: 'sk:',
  vite: 'vite:',
  strapi: 'strapi:',
  'docker-compose': 'compose:',
};
const tags = (usages: EnvUsage[]) =>
  usages.map((u) => `${PREFIX[u.pattern]}${u.variable}`).sort();

const scan = (code: string, file = 'src/case.tsx') =>
  scanFileAst(`/test/project/${file}`, code, baseOpts, scanner);

type Case = [name: string, code: string, expected: string[], file?: string];

const run = (cases: Case[]) =>
  it.each(cases)('%s', (_name, code, expected, file) => {
    expect(tags(scan(code, file))).toEqual([...expected].sort());
  });

describe('scanFileAst', () => {
  describe('process.env', () => {
    run([
      ['dot access', 'process.env.API_KEY', ['API_KEY']],
      ['bracket access', "process.env['DB_URL']", ['DB_URL']],
      ['template literal key', 'process.env[`TPL_KEY`]', ['TPL_KEY']],
      ['optional chaining', 'process?.env?.OPTIONAL', ['OPTIONAL']],
      [
        'destructuring with alias, default and rest',
        "const { A, B: b, C = 'x', ...rest } = process.env",
        ['A', 'B', 'C'],
      ],
      [
        'default value containing braces',
        'const { X = { a: 1 }.a, Y } = process.env',
        ['X', 'Y'],
      ],
      [
        'destructuring assignment',
        '({ ASSIGNED } = process.env)',
        ['ASSIGNED'],
      ],
      [
        'alias chain',
        'const env = process.env;\nconst e2 = env;\ne2.ALIASED',
        ['ALIASED'],
      ],
      ['JSX', 'const C = () => <div>{process.env.JSX_VAR}</div>', ['JSX_VAR']],
      ['dynamic key', 'process.env[name]', []],
      ['lowercase key', 'process.env.lowercase', []],
      ['inside a string', 'const s = "see process.env.IN_STRING"', []],
      [
        'inside template literal text',
        'const s = `use process.env.IN_TEMPLATE`',
        [],
      ],
      [
        'trailing comment',
        'const a = process.env.REAL // process.env.FAKE',
        ['REAL'],
      ],
      ['block comment', '/*\n process.env.IN_BLOCK\n*/', []],
    ]);
  });

  describe("process from 'process' / 'node:process'", () => {
    run([
      [
        'default import',
        "import proc from 'node:process';\nproc.env.IMP_DEFAULT",
        ['IMP_DEFAULT'],
      ],
      [
        'namespace import',
        "import * as node_process from 'process';\nnode_process.env.IMP_NS",
        ['IMP_NS'],
      ],
      [
        'named env import with alias',
        "import { env as e } from 'process';\nconst { IMP_A } = e;\ne.IMP_B",
        ['IMP_A', 'IMP_B'],
      ],
      [
        'require',
        "const p = require('node:process');\np.env.REQ_PROC",
        ['REQ_PROC'],
      ],
      [
        'destructured require',
        "const { env } = require('process');\nenv.REQ_ENV",
        ['REQ_ENV'],
      ],
      [
        'destructured global process',
        'const { env } = process;\nenv.DESTRUCT_ENV',
        ['DESTRUCT_ENV'],
      ],
      [
        'unrelated .env objects',
        "import cfg from './config';\ncfg.env.NOT_PROCESS;\nconfig.env.ALSO_NOT",
        [],
      ],
    ]);
  });

  describe('import.meta.env', () => {
    run([
      ['dot access', 'import.meta.env.VITE_API', ['meta:VITE_API']],
      ['optional chaining', 'import.meta.env?.VITE_OPT', ['meta:VITE_OPT']],
      [
        'destructuring',
        'const { VITE_A, VITE_B: b } = import.meta.env',
        ['meta:VITE_A', 'meta:VITE_B'],
      ],
      [
        'alias',
        'const env = import.meta.env;\nenv.VITE_ALIAS',
        ['meta:VITE_ALIAS'],
      ],
      ['inside a string', "const s = 'import.meta.env.VITE_NO'", []],
    ]);
  });

  describe('SvelteKit', () => {
    run([
      [
        '$env/static multi-name import',
        "import { API_KEY, DB_URL as db } from '$env/static/private';",
        ['sk:API_KEY', 'sk:DB_URL'],
      ],
      [
        '$app/env import',
        "import { SENTRY_DSN, type OTHER } from '$app/env/public';",
        ['sk:OTHER', 'sk:SENTRY_DSN'],
      ],
      [
        'dynamic env object',
        "import { env } from '$env/dynamic/private';\nenv.SK_DYN;\nconst { SK_D1 } = env;",
        ['sk:SK_D1', 'sk:SK_DYN'],
      ],
      [
        'aliased dynamic env object',
        "import { env as privateEnv } from '$env/dynamic/private';\nprivateEnv.SK_ALIAS",
        ['sk:SK_ALIAS'],
      ],
      [
        'invalid named and default imports are reported',
        "import { SK_BAD } from '$env/dynamic/public';\nimport SK_DEFAULT from '$env/static/private';",
        ['sk:SK_BAD', 'sk:SK_DEFAULT'],
      ],
      [
        'defineEnvVars top-level keys only',
        "defineEnvVars({\n  API_KEY: {},\n  // NOT_A_KEY: {},\n  PUBLIC_URL: { public: true, schema: { NESTED: 1 } },\n  'QUOTED': {},\n});",
        ['sk:API_KEY', 'sk:PUBLIC_URL', 'sk:QUOTED'],
      ],
      [
        'import text inside a string',
        'const s = "import { NOPE } from \'$env/static/private\'";',
        [],
      ],
    ]);

    it('ties each usage to the module it was imported from', () => {
      const usages = scan(
        "import { A } from '$env/static/private';\nimport { env } from '$env/dynamic/public';\nenv.B;\nprocess.env.C",
      );
      const byVar = Object.fromEntries(usages.map((u) => [u.variable, u]));
      expect(byVar.A?.imports).toEqual(['$env/static/private']);
      expect(byVar.B?.imports).toEqual(['$env/dynamic/public']);
      expect(byVar.C?.imports).toEqual([
        '$env/static/private',
        '$env/dynamic/public',
      ]);
    });
  });

  describe('Vite loadEnv', () => {
    run([
      [
        'env object',
        "const env = loadEnv(mode, process.cwd(), '');\nenv.VITE_PORT;\nconst { VITE_HOST } = env;",
        ['vite:VITE_HOST', 'vite:VITE_PORT'],
      ],
      [
        'any variable name',
        'const viteEnv = loadEnv(mode, root);\nviteEnv.VITE_RENAMED',
        ['vite:VITE_RENAMED'],
      ],
      [
        'destructured call',
        'const { VITE_X, VITE_Y } = loadEnv(mode, root);',
        ['vite:VITE_X', 'vite:VITE_Y'],
      ],
    ]);
  });

  describe('bare undeclared env', () => {
    run([
      ['labelled sveltekit by default', 'env.BARE', ['sk:BARE']],
      [
        'labelled vite when loadEnv is called',
        'loadEnv(mode, root);\nenv.BARE_VITE',
        ['vite:BARE_VITE'],
      ],
    ]);
  });

  describe('Strapi', () => {
    run([
      [
        'config file',
        "module.exports = ({ env }) => ({\n  host: env('HOST', '0.0.0.0'),\n  port: env.int('PORT', 1337),\n});",
        ['strapi:HOST', 'strapi:PORT'],
        'config/server.js',
      ],
      [
        'TypeScript config',
        "export default ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Server => ({\n  url: env('PUBLIC_URL'),\n});",
        ['strapi:PUBLIC_URL'],
        'config/server.ts',
      ],
      [
        'env() without the destructured helper',
        "function env(k) { return k }\nenv('NOT_STRAPI')",
        [],
      ],
      [
        'function expression config',
        "module.exports = function ({ env }) {\n  return { host: env('FN_HOST') };\n};",
        ['strapi:FN_HOST'],
        'config/server.js',
      ],
      [
        'helper with a default value',
        "export default ({ env = fallback }) => ({ url: env('DEFAULT_URL') });",
        ['strapi:DEFAULT_URL'],
        'config/server.js',
      ],
      [
        'nested destructured env',
        "export default ({ env: { int } }) => ({ port: int('NESTED_PORT') });",
        [],
        'config/server.js',
      ],
      [
        'helper on a nested member',
        "export default ({ env }) => ({ port: cfg.env.int('DEEP_PORT') });",
        [],
        'config/server.js',
      ],
    ]);
  });

  describe('edge cases', () => {
    run([
      ['unknown object', 'const foo = {};\nfoo.NOT_ENV', []],
      ['env on a call result', 'getProcess().env.CALL_ENV', []],
      ['env on a nested member', 'a.b.env.NESTED_ENV', []],
      ['computed callee', "const e = vite['loadEnv']();\ne.COMPUTED_KEY", []],
      [
        'process env alias with default value',
        'const { env: e = {} } = process;\ne.DEFAULTED',
        ['DEFAULTED'],
      ],
      [
        'nested process env destructuring',
        'const { env: { NESTED } } = process;',
        [],
      ],
      [
        'declaration file',
        'declare const x: string;\nexport const y = process.env.DTS_KEY;',
        ['DTS_KEY'],
        'src/env.d.ts',
      ],
    ]);
  });

  describe('dotenv-diff-ignore comments', () => {
    run([
      [
        'covers its own line and the next',
        'const a = process.env.IGN_A; // dotenv-diff-ignore\nconst b = process.env.IGN_B;\nconst c = process.env.KEEP',
        ['KEEP'],
      ],
      [
        'block comment with mixed casing',
        'const a = import.meta.env.IGN /* DotEnv Diff Ignore */',
        [],
      ],
      [
        'start/end block',
        '// dotenv-diff-ignore-start\nprocess.env.IGN_1\n// dotenv-diff-ignore-end\nprocess.env.KEEP',
        ['KEEP'],
      ],
      [
        'start without end ignores the rest',
        'process.env.KEEP\n/* dotenv-diff-ignore-start */\n\nprocess.env.IGN',
        ['KEEP'],
      ],
      [
        'JSX comment',
        'const d = <div>{/* dotenv-diff-ignore */}</div>;\nconst e = process.env.IGN_JSX',
        [],
      ],
      [
        'directive text inside a string is not a comment',
        'const a = process.env.KEEP; const s = "dotenv-diff-ignore"',
        ['KEEP'],
      ],
    ]);
  });

  describe('Vue and Svelte components', () => {
    run([
      [
        'vue <script setup lang="ts"> with alias and string',
        '<script setup lang="ts">\nconst env: ImportMetaEnv = import.meta.env;\nconst url = env.VITE_URL;\nconst s = "import.meta.env.VITE_NOT";\n</script>\n<template><a :href="url">x</a></template>',
        ['meta:VITE_URL'],
        'src/Link.vue',
      ],
      [
        'svelte module + instance script + markup',
        '<script context="module">\n  const env = import.meta.env;\n</script>\n<script lang="ts">\n  const title = env.VITE_TITLE;\n</script>\n<p>{import.meta.env.VITE_MARKUP}</p>',
        ['meta:VITE_MARKUP', 'meta:VITE_TITLE'],
        'src/Page.svelte',
      ],
      [
        'svelte without a script block',
        '<p>{import.meta.env.VITE_ONLY_MARKUP}</p>',
        ['meta:VITE_ONLY_MARKUP'],
        'src/Plain.svelte',
      ],
    ]);

    it('reports positions in the original component file', () => {
      const code =
        '<script context="module">\n  const env = import.meta.env;\n</script>\n<script lang="ts">\n  const title = env.VITE_TITLE;\n</script>';
      const [usage] = scan(code, 'src/Page.svelte');
      expect(usage).toMatchObject({
        variable: 'VITE_TITLE',
        line: 5,
        column: 17,
        context: '  const title = env.VITE_TITLE;',
      });
    });
  });

  describe('regex fallback', () => {
    it('falls back when the parser throws', () => {
      const throwing = {
        parser: {
          parseSync: () => {
            throw new Error('boom');
          },
        },
        rawTransfer: false,
      } as unknown as AstScanner;
      const usages = scanFileAst(
        '/test/project/src/app.ts',
        'process.env.THROWN',
        baseOpts,
        throwing,
      );
      expect(tags(usages)).toEqual(['THROWN']);
    });

    run([
      [
        'syntax error',
        'const a = process.env.BROKEN;\nfunction (( {',
        ['BROKEN'],
        'src/broken.ts',
      ],
      [
        'syntax error in a component script',
        '<script setup>\nconst x = import.meta.env.VITE_BROKEN\nfunction (( {\n</script>',
        ['meta:VITE_BROKEN'],
        'src/Broken.vue',
      ],
      [
        'docker compose file',
        'services:\n  app:\n    image: ${IMAGE_TAG}',
        ['compose:IMAGE_TAG'],
        'docker-compose.yml',
      ],
    ]);
  });

  describe('usage details', () => {
    it('fills file, line, column, context and isLogged like scanFile', () => {
      const [usage] = scan(
        'const x = 1;\n  console.log(process.env.LOGGED);',
        'src/app.ts',
      );
      expect(usage).toEqual({
        variable: 'LOGGED',
        file: 'src/app.ts',
        line: 2,
        column: 15,
        pattern: 'process.env',
        imports: [],
        context: '  console.log(process.env.LOGGED);',
        isLogged: true,
      });
    });

    it('points destructured keys at the key itself', () => {
      const usages = scan('const {\n  HOST,\n  PORT,\n} = process.env');
      expect(usages.map((u) => [u.variable, u.line, u.column])).toEqual([
        ['HOST', 2, 3],
        ['PORT', 3, 3],
      ]);
    });

    it('handles non-ASCII text before a usage', () => {
      const [usage] = scan(
        'const s = "😀 æøå";\nconst a = process.env.AFTER_EMOJI',
      );
      expect(usage).toMatchObject({ line: 2, column: 11 });
    });

    it('skips minified lines like scanFile', () => {
      const minified = `${'a=1;'.repeat(400)}process.env.MINIFIED`;
      expect(scan(minified)).toEqual([]);
    });
  });
});
