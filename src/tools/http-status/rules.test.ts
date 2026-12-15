import { HTTP_STATUS_ALIASES, codeOfPath, pathOfCode } from './aliases';
import { texts } from './texts';

/** Every source file of the HTTP status engine and of the tool but the tests, as text. */
const SOURCES = Object.entries(
  import.meta.glob<string>(
    [
      '/src/engines/http-status/**/*.ts',
      '/src/tools/http-status/**/*.{ts,tsx}',
      '!/src/**/*.test.{ts,tsx}',
    ],
    { query: '?raw', import: 'default', eager: true },
  ),
);

describe('HTTP status sources', () => {
  it('reads the source files', () => {
    expect(SOURCES.length).toBeGreaterThan(10);
  });

  it.each(SOURCES)('%s draws no HTML, stores nothing, sends nothing', (_path, text) => {
    expect(text).not.toMatch(/innerHTML|dangerouslySetInnerHTML|\beval\s*\(/);
    expect(text).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie/);
    expect(text).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon/);
  });
});

describe('HTTP status aliases', () => {
  it('has one page that also answers the address of each code', () => {
    expect(HTTP_STATUS_ALIASES).toHaveLength(1);
    expect(HTTP_STATUS_ALIASES[0].subPaths).toBe(true);
  });

  it('writes and reads the address of a code', () => {
    expect(pathOfCode(404)).toBe('/developer/http-status/404');
    expect(pathOfCode(undefined)).toBe('/developer/http-status');
    expect(codeOfPath('/developer/http-status/404')).toBe(404);
    expect(codeOfPath('/Developer/HTTP-Status/503/')).toBe(503);
    expect(codeOfPath('/developer/http-status')).toBeUndefined();
    expect(codeOfPath('/developer/http-status/abc')).toBeUndefined();
    expect(codeOfPath('/developer/http-status/4040')).toBeUndefined();
  });
});

describe('HTTP status texts', () => {
  it('count codes in the singular and the plural', () => {
    expect(texts.en.count(1)).toBe('1 code');
    expect(texts.fr.count(12)).toBe('12 codes');
  });
});
