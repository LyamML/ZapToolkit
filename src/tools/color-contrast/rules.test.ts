import { texts } from './texts';

/** Every source file of the colour engine and of the tool but the tests, as text. */
const SOURCES = Object.entries(
  import.meta.glob<string>(
    [
      '/src/engines/color/**/*.ts',
      '/src/tools/color-contrast/**/*.{ts,tsx}',
      '!/src/**/*.test.{ts,tsx}',
    ],
    { query: '?raw', import: 'default', eager: true },
  ),
);

/** Every text of a language, functions called with a few sample arguments. */
function allTexts(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') {
    const call = value as (...args: unknown[]) => unknown;
    return [['4.5', '#000000'], ['#336699', '#ffffff'], ['Text']].flatMap((args) => {
      try {
        return allTexts(call(...args));
      } catch {
        return [];
      }
    });
  }
  if (Array.isArray(value)) return value.flatMap(allTexts);
  if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(allTexts);
  return [];
}

describe('Color contrast sources', () => {
  it('reads the source files', () => {
    expect(SOURCES.length).toBeGreaterThan(10);
  });

  it.each(SOURCES)('%s draws no HTML, stores nothing, sends nothing', (_path, text) => {
    expect(text).not.toMatch(/innerHTML|dangerouslySetInnerHTML|\beval\s*\(/);
    expect(text).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie/);
    expect(text).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon/);
  });
});

describe('Color contrast texts', () => {
  it('puts a no-break space before ? : ; ! and inside « » in French', () => {
    const french = allTexts(texts.fr);
    expect(french.length).toBeGreaterThan(40);
    for (const text of french) {
      expect(text, text).not.toMatch(/[^\u00a0\u202f][?:;!](\s|$)/u);
      expect(text, text).not.toMatch(/«(?!\u00a0)|(?<!\u00a0)»/u);
    }
  });

  it('uses English quotes in English', () => {
    for (const text of allTexts(texts.en)) {
      expect(text, text).not.toMatch(/[«»]/u);
    }
  });
});
