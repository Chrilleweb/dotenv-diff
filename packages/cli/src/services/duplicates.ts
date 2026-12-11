import fs from 'fs';
import type { Duplicate } from '../config/types.js';
import { splitEnvLines, parseEnvEntries } from '../core/envLine.js';

/**
 * Scan a .env-like file for duplicate keys.
 * @param filePath - Path to the .env file to scan
 * @returns An array of objects representing duplicate keys and their counts.
 */
export function findDuplicateKeys(filePath: string): Array<Duplicate> {
  if (!fs.existsSync(filePath)) return [];

  const raw = fs.readFileSync(filePath, 'utf8');
  const counts = new Map<string, number>();

  for (const { key } of parseEnvEntries(splitEnvLines(raw))) {
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const duplicates: Array<Duplicate> = [];
  for (const [key, count] of counts) {
    if (count > 1) duplicates.push({ key, count });
  }
  return duplicates;
}
