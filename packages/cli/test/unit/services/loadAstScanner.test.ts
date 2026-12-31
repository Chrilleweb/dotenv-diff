import { afterEach, describe, expect, it, vi } from 'vitest';

const load = async () =>
  (await import('../../../src/services/loadAstScanner.js')).loadAstScanner();

describe('loadAstScanner', () => {
  afterEach(() => {
    vi.doUnmock('oxc-parser');
    vi.resetModules();
  });

  it('loads the parser and caches the result', async () => {
    const { loadAstScanner } =
      await import('../../../src/services/loadAstScanner.js');
    const first = await loadAstScanner();
    expect(first?.parser.parseSync).toBeTypeOf('function');
    expect(await loadAstScanner()).toBe(first);
  });

  it('returns undefined when oxc-parser cannot be loaded', async () => {
    vi.resetModules();
    vi.doMock('oxc-parser', () => {
      throw new Error('no native binary');
    });
    expect(await load()).toBeUndefined();
  });

  it('disables raw transfer when the support check throws', async () => {
    vi.resetModules();
    vi.doMock('oxc-parser', () => ({
      parseSync: () => ({}),
      rawTransferSupported: () => {
        throw new Error('platform quirk');
      },
    }));
    expect(await load()).toMatchObject({ rawTransfer: false });
  });

  it('uses the result of the support check', async () => {
    vi.resetModules();
    vi.doMock('oxc-parser', () => ({
      parseSync: () => ({}),
      rawTransferSupported: () => true,
    }));
    expect(await load()).toMatchObject({ rawTransfer: true });
  });
});
