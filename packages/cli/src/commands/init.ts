import fs from 'fs';
import path from 'path';
import type { ExitResult } from '../config/types.js';
import {
  printInitSuccess,
  printInitExists,
  printInitError,
} from '../ui/shared/printInitStatus.js';

/**
 * Creates a default dotenv-diff.config.json in the current directory if it doesn't exist.
 * If the file already exists, it notifies the user and does nothing.
 * @returns Whether the process should exit with an error (writing the file failed)
 */
export async function runInit(): Promise<ExitResult> {
  const configPath = path.resolve('dotenv-diff.config.json');

  if (fs.existsSync(configPath)) {
    printInitExists(configPath);
    return { exitWithError: false };
  }

  const defaultConfig = {
    strict: false,
    example: '.env.example',
    ignore: ['NODE_ENV', 'VITE_MODE'],
    ignoreUrls: ['https://example.com'],
  };

  try {
    await fs.promises.writeFile(
      configPath,
      JSON.stringify(defaultConfig, null, 2),
      'utf8',
    );

    printInitSuccess(configPath);
    return { exitWithError: false };
  } catch (err) {
    printInitError(configPath, err);
    return { exitWithError: true };
  }
}
