import { basename } from 'path';
import {
  label,
  value,
  accent,
  warning,
  error,
  divider,
  header,
  padLabel,
} from '../theme.js';

/**
 * Printed when the config file is successfully created
 * @param filePath - The path to the created config file
 * @returns void
 */
export function printInitSuccess(filePath: string): void {
  console.log();
  console.log(`${accent('▸')} ${header('Config created')}`);
  console.log(`${divider}`);
  console.log(`${label(padLabel('Path'))}${value(basename(filePath))}`);
  console.log(`${divider}`);
}

/**
 * Printed when config file already exists
 * @param filePath - The path to the existing config file
 * @returns void
 */
export function printInitExists(filePath: string): void {
  console.log();
  console.log(`${warning('▸')} ${header('Config already exists')}`);
  console.log(`${divider}`);
  console.log(`${label(padLabel('Path'))}${value(basename(filePath))}`);
  console.log(`${divider}`);
}

/**
 * Printed (to stderr) when the config file could not be written
 * @param filePath - The path the config file should have been written to
 * @param err - The error thrown while writing
 * @returns void
 */
export function printInitError(filePath: string, err: unknown): void {
  const reason = err instanceof Error ? err.message : String(err);

  console.error();
  console.error(`${error('▸')} ${header('Failed to create config')}`);
  console.error(`${divider}`);
  console.error(`${label(padLabel('Path'))}${value(basename(filePath))}`);
  console.error(`${label(padLabel('Reason'))}${error(reason)}`);
  console.error(`${divider}`);
}
