import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Command } from 'commander';
import type {
  Options,
  RawOptions,
  CompareJsonEntry,
} from '../../../src/config/types.js';
import fs from 'fs';

vi.mock('../../../src/config/options.js', () => ({
  normalizeOptions: vi.fn(),
}));

vi.mock('../../../src/services/envDiscovery.js', () => ({
  discoverEnvFiles: vi.fn(),
}));

vi.mock('../../../src/services/envPairing.js', () => ({
  envPairing: vi.fn(),
}));

vi.mock('../../../src/commands/prompts/promptEnsureFiles.js', () => ({
  promptEnsureFiles: vi.fn(),
}));

vi.mock('../../../src/commands/compare.js', () => ({
  compareMany: vi.fn(),
}));

vi.mock('../../../src/commands/scanUsage.js', () => ({
  scanUsage: vi.fn(),
}));

vi.mock('../../../src/ui/compare/printErrorNotFound.js', () => ({
  printErrorNotFound: vi.fn(),
}));

vi.mock('../../../src/ui/shared/setupGlobalConfig.js', () => ({
  setupGlobalConfig: vi.fn(),
}));

vi.mock('../../../src/config/loadConfig.js', () => ({
  loadConfig: vi.fn(),
}));

vi.mock('../../../src/commands/init.js', () => ({
  runInit: vi.fn(),
}));

vi.mock('../../../src/commands/explain.js', () => ({
  explainKey: vi.fn(),
}));

vi.mock('../../../src/commands/matrix.js', () => ({
  runMatrix: vi.fn(),
}));

import { run } from '../../../src/cli/run.js';
import { normalizeOptions } from '../../../src/config/options.js';
import { discoverEnvFiles } from '../../../src/services/envDiscovery.js';
import { envPairing } from '../../../src/services/envPairing.js';
import { promptEnsureFiles } from '../../../src/commands/prompts/promptEnsureFiles.js';
import { compareMany } from '../../../src/commands/compare.js';
import { scanUsage } from '../../../src/commands/scanUsage.js';
import { setupGlobalConfig } from '../../../src/ui/shared/setupGlobalConfig.js';
import { loadConfig } from '../../../src/config/loadConfig.js';
import { runInit } from '../../../src/commands/init.js';
import { explainKey } from '../../../src/commands/explain.js';
import { runMatrix } from '../../../src/commands/matrix.js';
import { DEFAULT_ENV_FILE } from '../../../src/config/constants.js';

function createBaseOptions(overrides: Partial<Options> = {}): Options {
  return {
    checkValues: false,
    isCiMode: false,
    isYesMode: false,
    allowDuplicates: false,
    fix: false,
    json: false,
    envFlag: undefined,
    exampleFlag: undefined,
    ignore: [],
    ignoreRegex: [],
    cwd: process.cwd(),
    only: [],
    compare: false,
    scanUsage: false,
    includeFiles: [],
    excludeFiles: [],
    showUnused: true,
    showStats: false,
    files: [],
    noColor: false,
    secrets: true,
    strict: false,
    ignoreUrls: [],
    uppercaseKeys: true,
    expireWarnings: true,
    inconsistentNamingWarnings: true,
    commentWarnings: false,
    driftWarnings: true,
    listAll: false,
    explain: undefined,
    baseline: false,
    matrix: false,
    matrixFiles: [],
    suggest: true,
    githubAnnotations: false,
    ...overrides,
  };
}

describe('run', () => {
  const mockNormalizeOptions = normalizeOptions as ReturnType<typeof vi.fn>;
  const mockDiscoverEnvFiles = discoverEnvFiles as ReturnType<typeof vi.fn>;
  const mockEnvPairing = envPairing as ReturnType<typeof vi.fn>;
  const mockPromptEnsureFiles = promptEnsureFiles as ReturnType<typeof vi.fn>;
  const mockCompareMany = compareMany as ReturnType<typeof vi.fn>;
  const mockScanUsage = scanUsage as ReturnType<typeof vi.fn>;
  const mockSetupGlobalConfig = setupGlobalConfig as ReturnType<typeof vi.fn>;
  const mockLoadConfig = loadConfig as ReturnType<typeof vi.fn>;
  const mockRunMatrix = runMatrix as ReturnType<typeof vi.fn>;
  const mockRunInit = runInit as ReturnType<typeof vi.fn>;
  const mockExplainKey = explainKey as ReturnType<typeof vi.fn>;

  let exitSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation(
        (() => undefined) as (
          code?: string | number | null | undefined,
        ) => never,
      );

    mockLoadConfig.mockImplementation((opts: RawOptions) => opts);
  });

  afterEach(() => {
    vi.clearAllMocks();
    exitSpy.mockRestore();
    process.exitCode = undefined;
  });

  it('handles --init and exits early without process.exit', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ init: true })),
    } as unknown as Command;
    mockRunInit.mockResolvedValue({ exitWithError: false });

    await run(program);

    expect(mockRunInit).toHaveBeenCalledOnce();
    expect(mockSetupGlobalConfig).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(0);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('exits with code 1 when --init fails to write the config', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ init: true })),
    } as unknown as Command;
    mockRunInit.mockResolvedValue({ exitWithError: true });

    await run(program);

    expect(process.exitCode).toBe(1);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('runs scan mode and exits with code 0 when no error', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ compare: false })),
    } as unknown as Command;

    mockNormalizeOptions.mockReturnValue(createBaseOptions({ compare: false }));
    mockScanUsage.mockResolvedValue({ exitWithError: false });

    await run(program);

    expect(mockScanUsage).toHaveBeenCalledOnce();
    expect(mockSetupGlobalConfig).toHaveBeenCalledOnce();
    expect(process.exitCode).toBe(0);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('runs compare auto-discovery mode and exits with code 1 on error', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ compare: true })),
    } as unknown as Command;

    mockNormalizeOptions.mockReturnValue(createBaseOptions({ compare: true }));
    mockDiscoverEnvFiles.mockReturnValue({
      cwd: process.cwd(),
      envFiles: ['.env'],
      primaryEnv: '.env',
      primaryExample: '.env.example',
      envFlag: null,
      exampleFlag: null,
      alreadyWarnedMissingEnv: false,
    });
    mockPromptEnsureFiles.mockResolvedValue({
      didCreate: true,
      shouldExit: false,
      exitCode: 0,
    });
    mockEnvPairing.mockReturnValue([
      {
        envName: '.env',
        envPath: '.env',
        examplePath: '.env.example',
      },
    ]);
    mockCompareMany.mockResolvedValue({ exitWithError: true });

    await run(program);

    expect(mockDiscoverEnvFiles).toHaveBeenCalledOnce();
    expect(mockPromptEnsureFiles).toHaveBeenCalledOnce();
    expect(mockCompareMany).toHaveBeenCalledOnce();
    expect(process.exitCode).toBe(1);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('runs direct file comparison when both flags provided', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ compare: true })),
    } as unknown as Command;

    mockNormalizeOptions.mockReturnValue(
      createBaseOptions({
        compare: true,
        envFlag: 'a.env',
        exampleFlag: 'b.env',
      }),
    );

    vi.spyOn(fs, 'existsSync').mockReturnValue(true);

    mockCompareMany.mockResolvedValue({ exitWithError: false });

    await run(program);

    expect(mockCompareMany).toHaveBeenCalledOnce();
    expect(process.exitCode).toBe(0);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('handles missing files in CI mode', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ compare: true })),
    } as unknown as Command;

    mockNormalizeOptions.mockReturnValue(
      createBaseOptions({
        compare: true,
        envFlag: 'a.env',
        exampleFlag: 'b.env',
        isCiMode: true,
      }),
    );

    vi.spyOn(fs, 'existsSync').mockReturnValue(false);

    await run(program);

    expect(process.exitCode).toBe(1);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('handles missing files in interactive mode with shouldExit true', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ compare: true })),
    } as unknown as Command;

    mockNormalizeOptions.mockReturnValue(
      createBaseOptions({
        compare: true,
        envFlag: 'a.env',
        exampleFlag: 'b.env',
        isCiMode: false,
      }),
    );

    vi.spyOn(fs, 'existsSync').mockReturnValue(false);

    mockPromptEnsureFiles.mockResolvedValue({
      shouldExit: true,
      exitCode: 1,
    });

    await run(program);

    expect(process.exitCode).toBe(1);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('auto-discovery exits early when initResult.shouldExit is true', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ compare: true })),
    } as unknown as Command;

    mockNormalizeOptions.mockReturnValue(createBaseOptions({ compare: true }));

    mockDiscoverEnvFiles.mockReturnValue({
      cwd: process.cwd(),
      primaryEnv: '.env',
      primaryExample: '.env.example',
      alreadyWarnedMissingEnv: false,
    });

    mockPromptEnsureFiles.mockResolvedValue({
      shouldExit: true,
      exitCode: 1,
    });

    await run(program);

    expect(process.exitCode).toBe(1);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('covers direct comparison guard when flags become missing at runtime', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ compare: true })),
    } as unknown as Command;

    const dynamicOptions = createBaseOptions({ compare: true });
    let envReads = 0;
    Object.defineProperty(dynamicOptions, 'envFlag', {
      configurable: true,
      get: () => {
        envReads += 1;
        return envReads === 1 ? 'a.env' : undefined;
      },
    });
    Object.defineProperty(dynamicOptions, 'exampleFlag', {
      configurable: true,
      get: () => 'b.env',
    });

    mockNormalizeOptions.mockReturnValue(dynamicOptions);

    await run(program);

    expect(mockCompareMany).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('continues interactive missing-file flow when prompt does not request exit', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ compare: true })),
    } as unknown as Command;

    mockNormalizeOptions.mockReturnValue(
      createBaseOptions({
        compare: true,
        envFlag: 'a.env',
        exampleFlag: 'b.env',
        isCiMode: false,
      }),
    );

    const existsSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(false);
    mockPromptEnsureFiles.mockResolvedValue({
      shouldExit: false,
      exitCode: 0,
    });
    mockCompareMany.mockResolvedValue({ exitWithError: false });

    await run(program);

    expect(mockPromptEnsureFiles).toHaveBeenCalled();
    expect(mockCompareMany).toHaveBeenCalledOnce();
    expect(process.exitCode).toBe(0);
    expect(exitSpy).not.toHaveBeenCalled();
    existsSpy.mockRestore();
  });

  it('passes envFlag string directly to scanUsage envPath', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ compare: false })),
    } as unknown as Command;

    mockNormalizeOptions.mockReturnValue(
      createBaseOptions({ compare: false, envFlag: 'custom.env' }),
    );
    mockScanUsage.mockResolvedValue({ exitWithError: false });

    await run(program);

    expect(mockScanUsage).toHaveBeenCalledWith(
      expect.objectContaining({ envPath: 'custom.env' }),
    );
  });

  it('uses undefined envPath when no env flag and default env file is missing', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ compare: false })),
    } as unknown as Command;

    mockNormalizeOptions.mockReturnValue(createBaseOptions({ compare: false }));
    const existsSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(false);
    mockScanUsage.mockResolvedValue({ exitWithError: false });

    await run(program);

    expect(mockScanUsage).toHaveBeenCalledWith(
      expect.objectContaining({ envPath: undefined }),
    );
    existsSpy.mockRestore();
  });

  it('uses DEFAULT_ENV_FILE envPath when no env flag and default env file exists', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ compare: false })),
    } as unknown as Command;

    mockNormalizeOptions.mockReturnValue(createBaseOptions({ compare: false }));
    const existsSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(true);
    mockScanUsage.mockResolvedValue({ exitWithError: false });

    await run(program);

    expect(mockScanUsage).toHaveBeenCalledWith(
      expect.objectContaining({ envPath: DEFAULT_ENV_FILE }),
    );
    existsSpy.mockRestore();
  });

  it('prints JSON report output and uses collect callback in compare mode', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ compare: true })),
    } as unknown as Command;

    mockNormalizeOptions.mockReturnValue(
      createBaseOptions({
        compare: true,
        json: true,
        envFlag: 'a.env',
        exampleFlag: 'b.env',
      }),
    );

    const existsSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(true);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    mockCompareMany.mockImplementation(async (_pairs, options) => {
      options.collect?.({ ok: true } as CompareJsonEntry);
      return { exitWithError: false };
    });

    await run(program);

    expect(logSpy).toHaveBeenCalledWith(
      JSON.stringify([{ ok: true }], null, 2),
    );
    expect(process.exitCode).toBe(0);
    expect(exitSpy).not.toHaveBeenCalled();

    logSpy.mockRestore();
    existsSpy.mockRestore();
  });

  it('forwards strict, only and suggest to compare options', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ compare: true })),
    } as unknown as Command;

    mockNormalizeOptions.mockReturnValue(
      createBaseOptions({
        compare: true,
        envFlag: 'a.env',
        exampleFlag: 'b.env',
        strict: true,
        only: ['duplicate'],
        suggest: false,
      }),
    );

    const existsSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(true);
    mockCompareMany.mockResolvedValue({ exitWithError: false });

    await run(program);

    expect(mockCompareMany).toHaveBeenCalledWith(
      expect.any(Array),
      expect.objectContaining({
        strict: true,
        only: ['duplicate'],
        suggest: false,
      }),
    );

    existsSpy.mockRestore();
  });

  it('routes to explainKey when opts.explain is set and exits with 0', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ explain: 'MY_KEY' })),
    } as unknown as Command;

    mockNormalizeOptions.mockReturnValue(
      createBaseOptions({ explain: 'MY_KEY' }),
    );
    mockExplainKey.mockResolvedValue({ exitWithError: false });

    await run(program);

    expect(mockExplainKey).toHaveBeenCalledOnce();
    expect(mockExplainKey).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'MY_KEY' }),
    );
    expect(mockScanUsage).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(0);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('exits with code 1 when explainKey reports an error', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ explain: 'MISSING_KEY' })),
    } as unknown as Command;

    mockNormalizeOptions.mockReturnValue(
      createBaseOptions({ explain: 'MISSING_KEY' }),
    );
    mockExplainKey.mockResolvedValue({ exitWithError: true });

    await run(program);

    expect(process.exitCode).toBe(1);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('passes json flag to explainKey', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ explain: 'DB_URL' })),
    } as unknown as Command;

    mockNormalizeOptions.mockReturnValue(
      createBaseOptions({ explain: 'DB_URL', json: true }),
    );
    mockExplainKey.mockResolvedValue({ exitWithError: false });

    await run(program);

    expect(mockExplainKey).toHaveBeenCalledWith(
      expect.objectContaining({ key: 'DB_URL', json: true }),
    );
    expect(process.exitCode).toBe(0);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('routes to runMatrix when opts.matrix is set and exits with 0 on success', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ matrix: true })),
    } as unknown as Command;

    mockNormalizeOptions.mockReturnValue(
      createBaseOptions({ matrix: true, matrixFiles: [] }),
    );
    mockRunMatrix.mockResolvedValue({ exitWithError: false });

    await run(program);

    expect(mockRunMatrix).toHaveBeenCalledOnce();
    expect(mockRunMatrix).toHaveBeenCalledWith(
      expect.objectContaining({ files: [] }),
    );
    expect(process.exitCode).toBe(0);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('routes to runMatrix with explicit files and exits with 1 on differences', async () => {
    const program = {
      parse: vi.fn(),
      getOptionValueSource: vi.fn(() => 'cli'),
      opts: vi.fn(() => ({ matrix: ['.env.production', '.env.staging'] })),
    } as unknown as Command;

    mockNormalizeOptions.mockReturnValue(
      createBaseOptions({
        matrix: true,
        matrixFiles: ['.env.production', '.env.staging'],
      }),
    );
    mockRunMatrix.mockResolvedValue({ exitWithError: true });

    await run(program);

    expect(mockRunMatrix).toHaveBeenCalledWith(
      expect.objectContaining({
        files: ['.env.production', '.env.staging'],
      }),
    );
    expect(process.exitCode).toBe(1);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('does not let commander defaults override config file values', async () => {
    const program = {
      parse: vi.fn(),
      opts: vi.fn(() => ({ driftWarnings: true, strict: true })),
      getOptionValueSource: vi.fn((key: string) =>
        key === 'driftWarnings' ? 'default' : 'cli',
      ),
    } as unknown as Command;

    mockNormalizeOptions.mockReturnValue(createBaseOptions({ compare: false }));
    mockScanUsage.mockResolvedValue({ exitWithError: false });

    await run(program);

    expect(mockLoadConfig).toHaveBeenCalledWith({ strict: true });
  });
});
