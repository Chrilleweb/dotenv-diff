import type { AstScanner } from '../core/scan/ast/scanFileAst.js';

let cached: Promise<AstScanner | undefined> | undefined;

/**
 * Loads the AST parser (`oxc-parser`) used for env usage detection.
 *
 * Imported lazily, so commands that never scan code (e.g. --compare) do not
 * pay for loading the native parser. Resolves to `undefined` if the parser cannot be loaded (e.g. no binary for
 * this platform) — callers then fall back to the regex scanner.
 * @returns The loaded scanner, or undefined if unavailable
 */
export function loadAstScanner(): Promise<AstScanner | undefined> {
  cached ??= import('oxc-parser').then(
    (parser) => ({
      parser,
      rawTransfer: safeRawTransferSupported(parser.rawTransferSupported),
    }),
    () => undefined,
  );
  return cached;
}

/**
 * Checks raw-transfer support without letting a platform quirk throw.
 * @param check - oxc's `rawTransferSupported`
 * @returns Whether raw transfer can be used
 */
function safeRawTransferSupported(check: () => boolean): boolean {
  try {
    return check();
  } catch {
    return false;
  }
}
