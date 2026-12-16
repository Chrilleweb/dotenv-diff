import {
  matchesKnownSecretPattern,
  determineEntropySeverity,
} from './secretDetectors.js';
import { shannonEntropyNormalized } from './entropy.js';
import type { ExampleSecretWarning } from '../../config/types.js';
import {
  DEFAULT_EXAMPLE_FILE,
  MIN_ENTROPY_LENGTH,
  ENTROPY_THRESHOLD,
} from '../../config/constants.js';

/**
 * Detects potential secrets in an example file.
 *
 * Thresholds, messages and severity all come from the same rules as the code
 * secret scanner, so a value is flagged, worded and ranked identically whether
 * it was found in source or in an example file. Only the shape of the input
 * differs: parsed key-value pairs here, raw source lines there.
 * @param env - An object representing the example file (key-value pairs).
 * @param file - Basename of the example file, for the report.
 * @returns An array of warnings about potential secrets.
 */
export function detectSecretsInExample(
  env: Record<string, string>,
  file: string = DEFAULT_EXAMPLE_FILE,
): ExampleSecretWarning[] {
  const warnings: ExampleSecretWarning[] = [];

  for (const [key, rawValue] of Object.entries(env)) {
    if (!rawValue) continue;

    const value = rawValue.trim();

    // 1 — Skip placeholders
    if (
      value === '' ||
      value.toLowerCase() === 'example' ||
      value.toLowerCase() === 'placeholder' ||
      value.includes('your_') ||
      value.includes('<') ||
      value.includes('CHANGE_ME')
    ) {
      continue;
    }

    // 2 — Check known secret patterns (AWS, Stripe, GitHub, JWT, private keys,
    // connection strings with a password etc.)
    // A match skips the entropy check below: a key should be reported at most
    // once, otherwise it would surface multiple times in the output.
    if (matchesKnownSecretPattern(value)) {
      warnings.push({
        key,
        value,
        file,
        message: 'matches known provider key pattern',
        severity: 'high',
      });
      continue;
    }

    // 3 — Check entropy (high randomness → real secret)
    if (value.length >= MIN_ENTROPY_LENGTH) {
      const entropy = shannonEntropyNormalized(value);
      if (entropy > ENTROPY_THRESHOLD) {
        warnings.push({
          key,
          value,
          file,
          message: `found high-entropy string (len ${value.length}, H≈${entropy.toFixed(2)})`,
          severity: determineEntropySeverity(value.length),
        });
      }
    }
  }

  return warnings;
}
