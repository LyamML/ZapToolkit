import { texts } from './texts';

/** Every source file of the IP engine and of the tool but the tests, as text. */
const SOURCES = Object.entries(
  import.meta.glob<string>(
    [
      '/src/engines/ip/**/*.ts',
      '/src/tools/ip-calculator/**/*.{ts,tsx}',
      '!/src/**/*.test.{ts,tsx}',
    ],
    { query: '?raw', import: 'default', eager: true },
  ),
);

/** Every text of a language, functions called with sample arguments. */
function allTexts(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') {
    const call = value as (...args: unknown[]) => unknown;
    return [
      ['10.0.0.1', '10.0.0.0/8', '10.255.255.255'],
      [3, 24, '256'],
    ].flatMap((args) => allTexts(call(...args)));
  }
  if (Array.isArray(value)) return value.flatMap(allTexts);
  if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(allTexts);
  return [];
}

describe('IP calculator sources', () => {
  it('reads the source files', () => {
    expect(SOURCES.length).toBeGreaterThan(12);
  });

  it.each(SOURCES)('%s sends nothing and writes no HTML', (_path, text) => {
    expect(text).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket/);
    expect(text).not.toMatch(/innerHTML|dangerouslySetInnerHTML|\beval\s*\(/);
    expect(text).not.toMatch(/localStorage|sessionStorage|indexedDB/);
  });
});

describe('IP calculator texts', () => {
  it('puts a no-break space before ? : ; ! in French', () => {
    const french = allTexts(texts.fr);
    expect(french.length).toBeGreaterThan(80);
    for (const text of french) {
      expect(text, text).not.toMatch(/[^\u00a0\u202f][?:;!](\s|$)/u);
    }
  });

  it('has the same texts in both languages', () => {
    const keys = (value: unknown): string[] =>
      typeof value === 'object' && value !== null && !Array.isArray(value)
        ? Object.entries(value).flatMap(([key, inner]) => [
            key,
            ...keys(inner).map((k) => `${key}.${k}`),
          ])
        : [];
    expect(keys(texts.fr)).toEqual(keys(texts.en));
  });
});
