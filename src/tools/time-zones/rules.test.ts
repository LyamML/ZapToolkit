/** Every source file of the tool and of its engine but the tests, as text. */
const SOURCES = Object.entries(
  import.meta.glob<string>(
    [
      '/src/engines/time-zones/**/*.ts',
      '/src/tools/time-zones/**/*.{ts,tsx}',
      '!/src/**/*.test.{ts,tsx}',
    ],
    { query: '?raw', import: 'default', eager: true },
  ),
);

describe('time zones sources', () => {
  it('reads the source files', () => {
    expect(SOURCES.length).toBeGreaterThan(15);
  });

  it.each(SOURCES)('%s draws no HTML and sends nothing', (_path, text) => {
    expect(text).not.toMatch(/innerHTML|dangerouslySetInnerHTML|\beval\s*\(/);
    expect(text).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|document\.cookie/);
  });

  it('keeps the list of zones in the browser, and nothing else, in one place', () => {
    const storing = SOURCES.filter(([, text]) =>
      /localStorage|sessionStorage|indexedDB/.test(text),
    );
    expect(storing.map(([path]) => path)).toEqual(['/src/tools/time-zones/TimeZonesPage.tsx']);
  });
});
