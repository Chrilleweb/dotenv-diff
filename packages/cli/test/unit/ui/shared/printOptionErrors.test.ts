import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  printInvalidCategory,
  printInvalidRegex,
  printCiYesWarning,
  printAstUnavailableWarning,
} from '../../../../src/ui/shared/printOptionErrors.js';
import {
  UI_LABEL_WIDTH,
  error,
  warning,
  value,
  label,
  header,
} from '../../../../src/ui/theme.js';

describe('printInvalidCategory', () => {
  let logSpy: ReturnType<typeof vi.spyOn>;
  let exitSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation(() => undefined as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prints error and exits with code 1', () => {
    printInvalidCategory('--only', ['bad1', 'bad2'], ['allowed1', 'allowed2']);

    expect(logSpy).toHaveBeenCalledWith(
      `${error('▸')} ${header('Invalid flag')}`,
    );
    expect(logSpy).toHaveBeenCalledWith(
      `${label('Invalid values'.padEnd(UI_LABEL_WIDTH))}${error('bad1, bad2')}`,
    );
    expect(logSpy).toHaveBeenCalledWith(
      `${label('Allowed'.padEnd(UI_LABEL_WIDTH))}${value('allowed1, allowed2')}`,
    );
    expect(exitSpy).toHaveBeenCalledWith(1);
  });
});

describe('printInvalidRegex', () => {
  let logSpy: ReturnType<typeof vi.spyOn>;
  let exitSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation(() => undefined as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prints regex error and exits with code 1', () => {
    printInvalidRegex('[abc');

    expect(logSpy).toHaveBeenCalledWith(
      `${error('▸')} ${header('Invalid regex')}`,
    );
    expect(logSpy).toHaveBeenCalledWith(
      `${label('Pattern'.padEnd(UI_LABEL_WIDTH))}${error('[abc')}`,
    );
    expect(exitSpy).toHaveBeenCalledWith(1);
  });
});

describe('printCiYesWarning', () => {
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prints warning message', () => {
    printCiYesWarning();

    expect(logSpy).toHaveBeenCalledWith(
      `${warning('▸')} ${header('Flag conflict')}`,
    );
    expect(logSpy).toHaveBeenCalledWith(
      `${label('Resolution'.padEnd(UI_LABEL_WIDTH))}${value('proceeding with --yes')}`,
    );
  });
});

describe('printAstUnavailableWarning', () => {
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    logSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prints fallback warning', () => {
    printAstUnavailableWarning();

    expect(logSpy).toHaveBeenCalledWith(
      `${warning('▸')} ${header('AST parser unavailable')}`,
    );
    expect(logSpy).toHaveBeenCalledWith(
      `${label('Issue'.padEnd(UI_LABEL_WIDTH))}${warning('oxc-parser could not be loaded')}`,
    );
    expect(logSpy).toHaveBeenCalledWith(
      `${label('Resolution'.padEnd(UI_LABEL_WIDTH))}${value('falling back to the regex scanner')}`,
    );
  });
});
