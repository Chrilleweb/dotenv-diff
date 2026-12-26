import type { EnvPatternName } from '../../config/types.js';

type Pattern = {
  name: EnvPatternName;
  regex: RegExp;
  processor?: (match: RegExpExecArray) => string[];
  /** When set, overrides the file-level imports list for usages from this pattern */
  sourceModule?: string;
  /**
   * Marks a pattern that matches a bare `env` object accessor (`env.X` or
   * `{ ... } = env`). The accessor is identical across frameworks, so its label
   * is resolved from file context at scan time (SvelteKit `$env/*` import vs.
   * Vite `loadEnv`) rather than being fixed here.
   */
  envObject?: boolean;
};

/** Matches a valid UPPER_SNAKE_CASE environment variable name. */
const ENV_VAR_NAME_PATTERN = /^[A-Z_][A-Z0-9_]*$/;

/**
 * Matches SvelteKit env imports to collect import sources per file.
 * Covers the legacy `$env/*` modules and the SvelteKit 3 `$app/env/*` modules.
 * Example: import { env } from '$env/dynamic/private'
 * Example: import { PUBLIC_URL } from '$env/static/public'
 * Example: import { API_KEY } from '$app/env/private'
 */
export const SVELTEKIT_IMPORT_REGEX =
  /import\s+(?:\{[^}]*\}|\w+)\s+from\s+['"](?<module>\$env\/(?:static|dynamic)\/(?:private|public)|\$app\/env\/(?:private|public))['"]/g;

/**
 * Matches aliased SvelteKit env imports.
 * Example: import { env as privateEnv } from '$env/dynamic/private'
 */
export const SVELTEKIT_ALIAS_IMPORT_REGEX =
  /import\s*\{\s*env\s+as\s+(?<alias>\w+)\s*\}\s*from\s+['"](?<source>\$env\/(?:static|dynamic)\/(?:private|public))['"]/g;

/**
 * Builds SvelteKit env patterns for an aliased import.
 * Handles: import { env as aliasName } from '$env/dynamic/private'
 * @param alias - The local alias used for the env object (e.g. "privateEnv")
 * @param sourceModule - The specific $env module the alias was imported from
 * @returns Patterns matching aliasName.VAR and { VAR } = aliasName
 */
export function buildSveltekitAliasPatterns(
  alias: string,
  sourceModule: string,
): Pattern[] {
  return [
    {
      name: 'sveltekit' as const,
      regex: new RegExp(`(?<![.\\w])${alias}\\.([A-Z_][A-Z0-9_]*)`, 'g'),
      sourceModule,
    },
    {
      name: 'sveltekit' as const,
      regex: new RegExp(`\\{([^}]*)\\}\\s*=\\s*${alias}\\b`, 'g'),
      sourceModule,
      processor: (match) => {
        const content = match[1];
        if (!content) return [];
        return content
          .split(',')
          .map((part) => part.trim())
          .filter(Boolean)
          .map((part) => {
            const [key] = part.split(/[:=]/);
            return key ? key.trim() : '';
          })
          .filter((key) => ENV_VAR_NAME_PATTERN.test(key));
      },
    },
  ];
}

/**
 * Extracts the imported names from a named import list, ignoring local aliases.
 * Example: "A, B as b, type C" → ["A", "B", "C"]
 */
function parseNamedImports(content: string | undefined): string[] {
  if (!content) return [];
  return content
    .split(',')
    .map((part) => part.trim().replace(/^type\s+/, ''))
    .map((part) => part.split(/\s+as\s+/)[0]!.trim())
    .filter((key) => ENV_VAR_NAME_PATTERN.test(key));
}

/**
 * Extracts the top-level keys of the object literal passed to
 * `defineEnvVars({ ... })` (SvelteKit 3 `src/env.ts`). Nested config objects
 * (`{ public: true, schema: ... }`), strings and comments are skipped.
 * @param source - The full file content.
 * @param start - Offset of the opening `{` of the object literal.
 */
function parseDefineEnvVarsKeys(source: string, start: number): string[] {
  const keys: string[] = [];
  let depth = 0;
  // True when the next token at depth 1 is in key position.
  let expectKey = false;

  for (let i = start; i < source.length; i++) {
    const ch = source[i]!;

    // Skip comments
    if (ch === '/' && source[i + 1] === '/') {
      const end = source.indexOf('\n', i);
      i = end === -1 ? source.length : end;
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end === -1 ? source.length : end + 1;
      continue;
    }

    // Strings (quoted keys at depth 1 are captured, everything else skipped)
    if (ch === '"' || ch === "'" || ch === '`') {
      let j = i + 1;
      while (j < source.length && source[j] !== ch) {
        if (source[j] === '\\') j++;
        j++;
      }
      if (depth === 1 && expectKey) {
        const key = source.slice(i + 1, j);
        if (ENV_VAR_NAME_PATTERN.test(key)) keys.push(key);
        expectKey = false;
      }
      i = j;
      continue;
    }

    if (ch === '{' || ch === '[' || ch === '(') {
      depth++;
      if (depth === 1) expectKey = true;
      continue;
    }
    if (ch === '}' || ch === ']' || ch === ')') {
      depth--;
      if (depth === 0) break;
      continue;
    }

    if (depth !== 1) continue;

    if (ch === ',') {
      expectKey = true;
      continue;
    }

    if (expectKey && /[A-Za-z_$]/.test(ch)) {
      const ident = /^[A-Za-z_$][\w$]*/.exec(source.slice(i))![0];
      if (ENV_VAR_NAME_PATTERN.test(ident)) keys.push(ident);
      expectKey = false;
      i += ident.length - 1;
    }
  }

  return keys;
}

/**
 * Framework-specific regex patterns for detecting environment variable usage
 * across different runtimes and frameworks.
 */
export const ENV_PATTERNS: Pattern[] = [
  /**
   * Matches process.env.KEY references in source code.
   * Supports both dot notation and bracket notation, including whitespace
   * and line breaks between `env` and the accessor.
   *
   * Examples:
   *   process.env.MY_KEY
   *   process.env["MY_KEY"]
   *   process.env['MY_KEY']
   */
  {
    name: 'process.env' as const,
    regex:
      /process\.env\s*\.([A-Z_][A-Z0-9_]*)|process\.env\s*\[['"]([A-Z_][A-Z0-9_]*)['"]]/g,
    processor: (match) => {
      // match[1] covers dot notation: process.env.KEY
      // match[2] covers bracket notation: process.env['KEY']
      const variable = match[1] || match[2];
      return variable ? [variable] : [];
    },
  },

  /**
   * Matches object destructuring from process.env.
   * Captures the full object pattern between braces for further parsing.
   *
   * Example:
   *   const { MY_KEY, OTHER_KEY: alias, THIRD_KEY = "fallback" } = process.env
   */
  {
    name: 'process.env' as const,
    regex: /\{([^}]*)\}\s*=\s*process\.env\b/g,
    processor: (match) => {
      const content = match[1];
      if (!content) return [];

      return content
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => {
          // Handle aliases: MY_KEY: alias
          // Handle defaults: MY_KEY = "value"
          // We want the left-most identifier
          const [key] = part.split(/[:=]/);
          return key ? key.trim() : '';
        })
        .filter((key) => ENV_VAR_NAME_PATTERN.test(key));
    },
  },

  /**
   * Matches import.meta.env.KEY references in source code.
   * Supports both dot notation and bracket notation, including whitespace
   * and line breaks between `env` and the accessor.
   *
   * Examples:
   *   import.meta.env.MY_KEY
   *   import.meta.env["MY_KEY"]
   *   import.meta.env['MY_KEY']
   */
  {
    name: 'import.meta.env' as const,
    regex:
      /import\.meta\.env\s*\.([A-Z_][A-Z0-9_]*)|import\.meta\.env\s*\[['"]([A-Z_][A-Z0-9_]*)['"]]/g,
    processor: (match) => {
      const variable = match[1] || match[2];
      return variable ? [variable] : [];
    },
  },

  // SvelteKit static named imports (single, multiple, aliased, multiline)
  // import { SECRET } from '$env/static/private';
  // import { PUBLIC_URL, OTHER_KEY as other } from '$env/static/public';
  {
    name: 'sveltekit' as const,
    regex:
      /import\s*\{([^}]*)\}\s*from\s*['"]\$env\/static\/(?:private|public)['"]/g,
    processor: (match) => parseNamedImports(match[1]),
  },

  // SvelteKit 3 named imports (single, multiple, aliased, multiline)
  // import { PUBLIC_SENTRY_DSN } from '$app/env/public';
  // import { API_KEY, OTHER_KEY as other } from '$app/env/private';
  {
    name: 'sveltekit' as const,
    regex: /import\s*\{([^}]*)\}\s*from\s*['"]\$app\/env\/private['"]/g,
    sourceModule: '$app/env/private',
    processor: (match) => parseNamedImports(match[1]),
  },
  {
    name: 'sveltekit' as const,
    regex: /import\s*\{([^}]*)\}\s*from\s*['"]\$app\/env\/public['"]/g,
    sourceModule: '$app/env/public',
    processor: (match) => parseNamedImports(match[1]),
  },

  // SvelteKit 3 env declarations in src/env.ts
  // export const variables = defineEnvVars({ API_KEY: {}, PUBLIC_URL: { public: true } });
  {
    name: 'sveltekit' as const,
    regex: /\bdefineEnvVars\s*\(\s*(?=\{)/g,
    processor: (match) =>
      parseDefineEnvVarsKeys(match.input, match.index + match[0].length),
  },

  // Bare env object accessor (framework resolved from file context at scan time)
  // env.SECRET — SvelteKit `$env/dynamic/*` or Vite `loadEnv(...)` result
  {
    name: 'sveltekit' as const,
    envObject: true,
    regex: /(?<![.\w])env\.([A-Z_][A-Z0-9_]*)/g,
  },

  // Bare env object destructuring (framework resolved from file context)
  // const { VAR1, VAR2 } = env;
  {
    name: 'sveltekit' as const,
    envObject: true,
    regex: /\{([^}]*)\}\s*=\s*env\b/g,
    processor: (match) => {
      const content = match[1];
      if (!content) return [];

      return content
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => {
          // Handle aliases: VAR: alias
          // Handle defaults: VAR = "value"
          // We want the left-most identifier
          const [key] = part.split(/[:=]/);
          return key ? key.trim() : '';
        })
        .filter((key) => ENV_VAR_NAME_PATTERN.test(key));
    },
  },

  // named import of a variable from dynamic is invalid in SvelteKit
  // (only `env` may be imported, and it is not an UPPER_SNAKE_CASE name, so
  // parseNamedImports drops it — including `env as alias`)
  // import { SECRET } from '$env/dynamic/private';
  // import { env, SECRET, OTHER as other } from '$env/dynamic/public';
  {
    name: 'sveltekit' as const,
    regex:
      /import\s*\{([^}]*)\}\s*from\s*['"]\$env\/dynamic\/(?:private|public)['"]/g,
    processor: (match) => parseNamedImports(match[1]),
  },

  // default import from any $env module is invalid in SvelteKit
  // import SECRET from '$env/...';
  {
    name: 'sveltekit' as const,
    regex:
      /import\s+([A-Z_][A-Z0-9_]*)\s+from\s+['"]\$env\/(?:static|dynamic)\/(?:private|public)['"]/g,
  },
];

/**
 * Matches the Strapi config-file signature, where the `env` helper is received
 * as a destructured parameter: `module.exports = ({ env }) => ({ ... })` or
 * `export default ({ env }: Core.Config.Shared.ConfigParams): Core.Config.Server => ...`
 * (an optional return type is allowed). {@link STRAPI_ENV_PATTERNS}
 * only run in files matching this, since a bare `env('KEY')` call is too
 * generic to treat as an env reference everywhere.
 */
export const STRAPI_CONFIG_REGEX =
  /\(\s*\{[^}]*(?<![\w$.])env\b[^}]*\}[^)]*\)\s*(?::[^=;{]+)?(?:=>|\{)/;

/**
 * Patterns for Strapi's `env()` helper in config files.
 *
 * Examples:
 *   env('HOST', '0.0.0.0')
 *   env.int('PORT', 1337)
 *   env.array('APP_KEYS')
 *   env.oneOf('UPLOAD_PROVIDER', ['local', 'aws'], 'local')
 */
export const STRAPI_ENV_PATTERNS: Pattern[] = [
  {
    name: 'strapi' as const,
    regex:
      /(?<![.\w$])env(?:\s*\.\s*[a-zA-Z]+)?\s*\(\s*['"`]([A-Z_][A-Z0-9_]*)['"`]/g,
  },
];

/**
 * Patterns for detecting environment variable usage inside Docker Compose files
 * via shell-style interpolation. These run only on compose files (see
 * {@link isDockerComposeFile}), never on JS/TS sources, because a bare `${VAR}`
 * matcher would misfire on ordinary template literals.
 *
 * Covers, with the variable captured in group 1:
 *   ${VAR}                    – plain interpolation
 *   ${VAR:-default} / ${VAR-default}
 *   ${VAR:?error}   / ${VAR?error}
 *   ${VAR:+alt}     / ${VAR+alt}
 *   $VAR                      – bare interpolation
 *
 * A doubled `$$` is Compose's escape for a literal `$`, so `$$VAR` must not be
 * treated as a reference — the lookbehind on the bare form guards against that.
 */
export const DOCKER_COMPOSE_PATTERNS: Pattern[] = [
  {
    name: 'docker-compose' as const,
    // Braced form, optionally followed by a :-/-/:?/?/:+/+ modifier and value.
    regex: /\$\{([A-Z_][A-Z0-9_]*)(?::?[-?+][^}]*)?\}/g,
  },
  {
    name: 'docker-compose' as const,
    // Bare form. Not preceded by `$` (escape) or a word char (e.g. `PG$HOST`).
    regex: /(?<![$\w])\$([A-Z_][A-Z0-9_]*)/g,
  },
];

/**
 * Filename globs, matched against the basename, for Docker Compose files that
 * should be scanned for `${VAR}` interpolation. Kept deliberately narrow
 * (compose files only, not arbitrary YAML) so the scanner's file surface — and
 * with it the secret detector — is not widened to every `.yml` in the repo.
 */
export const DEFAULT_INCLUDE_FILE_GLOBS = [
  'docker-compose*.yml',
  'docker-compose*.yaml',
  'compose*.yml',
  'compose*.yaml',
];

/**
 * Checks whether a file is a Docker Compose file, based on its name.
 * @param filePath - The path (or basename) of the file to check.
 * @returns True if the file is a Docker Compose file.
 */
export function isDockerComposeFile(filePath: string): boolean {
  // Anchored to a path separator (or the start), so only the basename is
  // matched — regardless of `/` or `\` separators. Matches compose.yml,
  // docker-compose.yaml, docker-compose.dev.yml, compose.prod.yaml… but not
  // composer.yml (any extra segment must start with '.' or '-').
  return /(?:^|[\\/])(?:docker-)?compose(?:[.-][^\\/]*)?\.ya?ml$/i.test(
    filePath,
  );
}

// Default file extensions to include in scans
export const DEFAULT_INCLUDE_EXTENSIONS = [
  '.js',
  '.ts',
  '.jsx',
  '.tsx',
  '.vue',
  '.svelte',
  '.mjs',
  '.mts',
  '.cjs',
  '.cts',
];

// Default patterns to exclude from scans
export const DEFAULT_EXCLUDE_PATTERNS = [
  'node_modules',
  '.sveltekit',
  '.svelte-kit',
  '_actions',
  'dist',
  'build',
  '.next',
  '.nuxt',
  'coverage',
  '.git',
  '.vscode',
  '.idea',
  '.history', // VS Code Local History

  // Tests
  '.test.',
  '.spec.',
  '__tests__',
  '__mocks__',
  'bench',

  // Common noisy paths
  'test',
  'tests',
  'fixtures',
  'fixture',
  'examples',
  'example',
  'samples',
  'sandbox',

  // Generated / vendored / caches
  '.turbo',
  '.cache',
  '.output',
  '.vercel',
  '.yarn',
  '.pnpm-store',
  '.parcel-cache',
  '.rollup.cache',
  '.DS_Store',
];
