/** The source files of the tool but the tests, as text. */
const SOURCES = Object.entries(
  import.meta.glob<string>(
    ['/src/tools/passwords/**/*.{ts,tsx}', '!/src/tools/passwords/**/*.test.{ts,tsx}'],
    { query: '?raw', import: 'default', eager: true },
  ),
);

function filesContaining(pattern: RegExp): string[] {
  return SOURCES.filter(([, text]) => pattern.test(text)).map(([path]) => path);
}

describe('Password tool security rules (spec § 2.1, STRIDE)', () => {
  it('reads the source files', () => {
    expect(SOURCES.length).toBeGreaterThan(10);
  });

  it('keeps nothing: no storage of any kind', () => {
    expect(
      filesContaining(/localStorage|sessionStorage|indexedDB|document\.cookie|caches\./u),
    ).toEqual([]);
  });

  it('writes to the clipboard, never reads it', () => {
    expect(filesContaining(/clipboard\.read/u)).toEqual([]);
  });

  it('never logs nor sends anything', () => {
    expect(filesContaining(/console\.|fetch\(|XMLHttpRequest|sendBeacon|WebSocket/u)).toEqual([]);
  });

  it('puts nothing but the mode in the address', () => {
    expect(filesContaining(/history\.(push|replace)State|location\.(search|hash)/u)).toEqual([]);
  });
});
