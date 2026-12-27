import type {
  Argument,
  BindingPattern,
  CallExpression,
  Expression,
  Function as FunctionNode,
  ArrowFunctionExpression,
  ImportDeclaration,
  MemberExpression,
  ObjectPattern,
  ObjectAssignmentTarget,
  PropertyKey,
} from 'oxc-parser';
import {
  EnvCollector,
  IMPORT_META_ENV,
  PROCESS_ENV,
  VITE_ENV,
  sveltekitEnv,
  type EnvSource,
  type SourceComment,
} from './envCollector.js';

/** The `oxc-parser` module, loaded lazily (see loadAstParser.ts). */
export type OxcParser = typeof import('oxc-parser');

/** Module specifiers that export Node's `process` object. */
const PROCESS_MODULES = new Set(['process', 'node:process']);

/** `$env/{static,dynamic}/{private,public}` and SvelteKit 3 `$app/env/{private,public}`. */
const SVELTEKIT_MODULE =
  /^(?:\$env\/(?:static|dynamic)|\$app\/env)\/(?:private|public)$/;

/** TypeScript declaration files (`.d.ts`, `.d.mts`, `.d.cts`). */
const DECLARATION_FILE = /\.d\.[cm]?ts$/;

/**
 * Parses one JS/TS source with oxc and feeds every env var read into the
 * collector.
 * @param parser - The loaded oxc-parser module
 * @param filename - File name; its extension selects js/jsx/ts/tsx
 * @param code - Source text
 * @param collector - Collector to record reads in
 * @param rawTransfer - Use oxc's faster raw-transfer AST if supported
 * @returns The file's comments, or `undefined` if the source has syntax errors
 */
export function walkWithOxc(
  parser: OxcParser,
  filename: string,
  code: string,
  collector: EnvCollector,
  rawTransfer: boolean,
): SourceComment[] | undefined {
  const { program, errors, comments } = parser.parseSync(filename, code, {
    ...(DECLARATION_FILE.test(filename) && { lang: 'dts' as const }),
    ...(rawTransfer && { rawTransfer: true }),
  });
  if (errors.length > 0) return undefined;

  const c = collector;

  new parser.Visitor({
    ImportDeclaration(node) {
      const module = node.source.value;
      if (SVELTEKIT_MODULE.test(module)) {
        visitSveltekitImport(node, module, c);
      } else if (PROCESS_MODULES.has(module)) {
        visitProcessImport(node, c);
      }
    },

    // X.env.KEY, import.meta.env['KEY'], alias.KEY, …
    MemberExpression(node) {
      const source = envSourceOf(node.object);
      if (source) c.hit(memberKey(node), node.start, source);
    },

    CallExpression(node) {
      visitCall(node, c);
    },

    // Strapi config: ({ env }) => …
    ArrowFunctionExpression: (node) => visitFunctionParams(node, c),
    FunctionExpression: (node) => visitFunctionParams(node, c),
    FunctionDeclaration: (node) => visitFunctionParams(node, c),

    VariableDeclarator(node) {
      const { id, init } = node;
      if (!init) return;

      // const p = require('node:process') / const { env } = require('process')
      if (isProcessRequire(init)) {
        if (id.type === 'Identifier') c.processName(id.name);
        if (id.type === 'ObjectPattern') {
          destructure(id, undefined, 'process', c);
        }
        return;
      }

      // Vite: const env = loadEnv(…) / const { KEY } = loadEnv(…)
      if (calleeName(init) === 'loadEnv') {
        if (id.type === 'Identifier') c.alias(id.name, VITE_ENV);
        if (id.type === 'ObjectPattern')
          destructure(id, VITE_ENV, undefined, c);
        return;
      }

      const source = envSourceOf(init);
      if (!source) return;
      // const e = X.env
      if (id.type === 'Identifier') c.alias(id.name, source);
      // const { KEY } = X.env / const { env } = process
      if (id.type === 'ObjectPattern') {
        destructure(
          id,
          source,
          init.type === 'Identifier' ? init.name : undefined,
          c,
        );
      }
    },

    // ({ KEY } = X.env)
    AssignmentExpression(node) {
      const source = envSourceOf(node.right);
      if (source && node.left.type === 'ObjectPattern') {
        destructure(node.left, source, undefined, c);
      }
    },
  }).visit(program);

  return comments.map((cm) => ({
    text: cm.value,
    start: cm.start,
    end: cm.end,
  }));
}

/* -------------------------------------------------------------------------- */
/* Node handlers                                                              */
/* -------------------------------------------------------------------------- */

/** `import … from '$env/…'` / `'$app/env/…'` */
function visitSveltekitImport(
  node: ImportDeclaration,
  module: string,
  c: EnvCollector,
): void {
  c.sveltekitImport(module);
  const isDynamic = module.startsWith('$env/dynamic/');
  for (const s of node.specifiers) {
    if (s.type === 'ImportDefaultSpecifier') {
      // Invalid in SvelteKit, but reported so the framework rules can flag it
      c.hit(s.local.name, s.local.start, sveltekitEnv(module));
    } else if (s.type === 'ImportSpecifier') {
      const imported =
        s.imported.type === 'Identifier' ? s.imported.name : s.imported.value;
      if (isDynamic && imported === 'env') {
        // import { env } / { env as x } → env.KEY, { KEY } = env
        c.alias(s.local.name, sveltekitEnv(module));
      } else {
        // static / $app/env named import (or an invalid one from dynamic)
        c.hit(imported, s.imported.start, sveltekitEnv(module));
      }
    }
  }
}

/** `import process from 'node:process'`, `import * as p from 'process'`, `import { env } from 'process'` */
function visitProcessImport(node: ImportDeclaration, c: EnvCollector): void {
  for (const s of node.specifiers) {
    if (
      s.type === 'ImportDefaultSpecifier' ||
      s.type === 'ImportNamespaceSpecifier'
    ) {
      c.processName(s.local.name);
    } else {
      const imported =
        s.imported.type === 'Identifier' ? s.imported.name : s.imported.value;
      if (imported === 'env') c.alias(s.local.name, PROCESS_ENV);
    }
  }
}

function visitCall(node: CallExpression, c: EnvCollector): void {
  const { callee } = node;
  const name = calleeName(node);
  const firstArg = node.arguments[0];

  if (name === 'loadEnv') c.loadEnvCall();

  // SvelteKit 3: defineEnvVars({ KEY: {…} }) — only the top-level keys
  if (
    callee.type === 'Identifier' &&
    name === 'defineEnvVars' &&
    firstArg?.type === 'ObjectExpression'
  ) {
    for (const prop of firstArg.properties) {
      if (prop.type !== 'Property') continue;
      c.hit(propertyKeyName(prop.key, prop.computed), prop.key.start, {
        kind: 'fixed',
        pattern: 'sveltekit',
      });
    }
  }

  // Strapi: env('KEY') / env.int('KEY') — kept only if `env` is the helper
  const key = stringValue(firstArg);
  if (!key) return;
  const helper =
    callee.type === 'Identifier'
      ? callee.name
      : callee.type === 'MemberExpression' &&
          callee.object.type === 'Identifier'
        ? callee.object.name
        : undefined;
  if (helper) c.hit(key, node.start, { kind: 'strapi', name: helper });
}

/** Strapi: the first parameter destructures `env` — `({ env }) => …` */
function visitFunctionParams(
  fn: FunctionNode | ArrowFunctionExpression,
  c: EnvCollector,
): void {
  const first = fn.params[0];
  if (!first || first.type === 'TSParameterProperty') return;
  const pattern = first.type === 'AssignmentPattern' ? first.left : first;
  if (pattern.type !== 'ObjectPattern') return;
  for (const prop of pattern.properties) {
    if (prop.type !== 'Property') continue;
    if (propertyKeyName(prop.key, prop.computed) !== 'env') continue;
    const local = bindingName(prop.value);
    if (local) c.strapiName(local);
  }
}

/**
 * `{ A, B: b, env } = source`
 *  - every key is a candidate env var read from `source`
 *  - `env` is additionally an env object if `source` is the process object
 */
function destructure(
  pattern: ObjectPattern | ObjectAssignmentTarget,
  source: EnvSource | undefined,
  processName: string | undefined,
  c: EnvCollector,
): void {
  for (const prop of pattern.properties) {
    if (prop.type !== 'Property') continue; // skip ...rest
    const key = propertyKeyName(prop.key, prop.computed);
    if (source) c.hit(key, prop.key.start, source);
    if (key === 'env' && processName) {
      const local =
        prop.value.type === 'Identifier'
          ? prop.value.name
          : prop.value.type === 'AssignmentPattern' &&
              prop.value.left.type === 'Identifier'
            ? prop.value.left.name
            : undefined;
      if (local) c.alias(local, { kind: 'process', name: processName });
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

/** Classifies an expression as a possible env object. */
function envSourceOf(node: Expression): EnvSource | undefined {
  if (node.type === 'Identifier') return { kind: 'alias', name: node.name };
  if (
    node.type !== 'MemberExpression' ||
    node.computed ||
    node.property.type !== 'Identifier' ||
    node.property.name !== 'env'
  ) {
    return undefined;
  }
  const obj = node.object;
  if (obj.type === 'Identifier') return { kind: 'process', name: obj.name };
  if (
    obj.type === 'MetaProperty' &&
    obj.meta.name === 'import' &&
    obj.property.name === 'meta'
  ) {
    return IMPORT_META_ENV;
  }
  return undefined;
}

/** Static key of a member access: `.KEY`, `['KEY']` or `` [`KEY`] ``. */
function memberKey(node: MemberExpression): string | undefined {
  if (!node.computed) {
    return node.property.type === 'Identifier' ? node.property.name : undefined;
  }
  return stringValue(node.property); // undefined for process.env[name]
}

/** Value of a string literal or a template literal without expressions. */
function stringValue(node: Argument | undefined): string | undefined {
  if (node?.type === 'Literal' && typeof node.value === 'string') {
    return node.value;
  }
  if (node?.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis[0]?.value.cooked ?? undefined;
  }
  return undefined;
}

/** Static name of an object key: `KEY`, `'KEY'`, `['KEY']`. */
function propertyKeyName(
  key: PropertyKey,
  computed: boolean,
): string | undefined {
  if (!computed && key.type === 'Identifier') return key.name;
  return key.type === 'Literal' && typeof key.value === 'string'
    ? key.value
    : undefined;
}

/** Local name of a binding: `x`, or `x` in `x = default`. */
function bindingName(pattern: BindingPattern): string | undefined {
  if (pattern.type === 'Identifier') return pattern.name;
  if (
    pattern.type === 'AssignmentPattern' &&
    pattern.left.type === 'Identifier'
  ) {
    return pattern.left.name;
  }
  return undefined;
}

/** Name of the called function: `fn()` → fn, `obj.fn()` → fn. */
function calleeName(node: Expression): string | undefined {
  if (node.type !== 'CallExpression') return undefined;
  const { callee } = node;
  if (callee.type === 'Identifier') return callee.name;
  if (
    callee.type === 'MemberExpression' &&
    !callee.computed &&
    callee.property.type === 'Identifier'
  ) {
    return callee.property.name;
  }
  return undefined;
}

/** Is `node` the call `require('process' | 'node:process')`? */
function isProcessRequire(node: Expression): boolean {
  if (
    node.type !== 'CallExpression' ||
    node.callee.type !== 'Identifier' ||
    node.callee.name !== 'require'
  ) {
    return false;
  }
  const arg = stringValue(node.arguments[0]);
  return arg !== undefined && PROCESS_MODULES.has(arg);
}
