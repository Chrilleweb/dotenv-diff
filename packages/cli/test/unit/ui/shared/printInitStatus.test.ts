import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import chalk from 'chalk';
import {
  printInitSuccess,
  printInitExists,
  printInitError,
} from '../../../../src/ui/shared/printInitStatus.js';
import {
  UI_LABEL_WIDTH,
  label,
  value,
  error,
} from '../../../../src/ui/theme.js';

describe('printInitSuccess', () => {
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prints success message with path', () => {
    printInitSuccess('dotenv-diff.config.json');

    expect(logSpy).toHaveBeenCalledTimes(5);

    // First blank line
    expect(logSpy).toHaveBeenNthCalledWith(1);

    // Success message
    expect(logSpy).toHaveBeenNthCalledWith(2, '▸ Config created');

    // Path line
    expect(logSpy).toHaveBeenNthCalledWith(
      4,
      `${label('Path'.padEnd(UI_LABEL_WIDTH))}${value('dotenv-diff.config.json')}`,
    );
  });
});

describe('printInitExists', () => {
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prints already exists warning with path', () => {
    printInitExists('dotenv-diff.config.json');

    expect(logSpy).toHaveBeenCalledTimes(5);

    // First blank line
    expect(logSpy).toHaveBeenNthCalledWith(1);

    // Warning message
    expect(logSpy).toHaveBeenNthCalledWith(
      2,
      chalk.yellow('▸ Config already exists'),
    );

    // Path line
    expect(logSpy).toHaveBeenNthCalledWith(
      4,
      `${label('Path'.padEnd(UI_LABEL_WIDTH))}${value('dotenv-diff.config.json')}`,
    );
  });
});

describe('printInitError', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prints the failure to stderr with path basename and error message', () => {
    printInitError('/some/dir/dotenv-diff.config.json', new Error('EACCES'));

    expect(logSpy).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledTimes(6);
    expect(errorSpy).toHaveBeenNthCalledWith(1);
    expect(errorSpy.mock.calls[1]?.[0]).toContain('Failed to create config');
    expect(errorSpy).toHaveBeenNthCalledWith(
      4,
      `${label('Path'.padEnd(UI_LABEL_WIDTH))}${value('dotenv-diff.config.json')}`,
    );
    expect(errorSpy).toHaveBeenNthCalledWith(
      5,
      `${label('Reason'.padEnd(UI_LABEL_WIDTH))}${error('EACCES')}`,
    );
  });

  it('stringifies non-Error values as the reason', () => {
    printInitError('dotenv-diff.config.json', 'disk full');

    expect(errorSpy).toHaveBeenNthCalledWith(
      5,
      `${label('Reason'.padEnd(UI_LABEL_WIDTH))}${error('disk full')}`,
    );
  });
});
