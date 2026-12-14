import { texts } from './texts';

/** Every source file of the case engine and of the tool but the tests, as text. */
const SOURCES = Object.entries(
  import.meta.glob<string>(
    [
      '/src/engines/text-case/**/*.ts',
      '/src/tools/case-converter/**/*.{ts,tsx}',
      '!/src/**/*.test.{ts,tsx}',
    ],
    { query: '?raw', import: 'default', eager: true },
  ),
);

/** Every text of a language, functions called with a sample argument. */
function allTexts(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') {
    return allTexts((value as (name: string) => unknown)('camelCase'));
  }
  if (Array.isArray(value)) return value.flatMap(allTexts);
  if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(allTexts);
  return [];
}

describe('case converter sources', () => {
  it('reads the source files', () => {
    expect(SOURCES.length).toBeGreaterThan(8);
  });

  it.each(SOURCES)('%s draws no HTML, stores nothing, sends nothing', (_path, text) => {
    expect(text).not.toMatch(/innerHTML|dangerouslySetInnerHTML|\beval\s*\(/);
    expect(text).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie/);
    expect(text).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon/);
  });
});

describe('case converter texts', () => {
  it('puts a no-break space before ? : ; ! and inside « » in French', () => {
    const french = allTexts(texts.fr);
    expect(french.length).toBeGreaterThan(30);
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

  it('gives each language the same names for the cases it does not translate', () => {
    expect(texts.fr.cases.camel).toBe(texts.en.cases.camel);
    expect(texts.fr.cases.lower).not.toBe(texts.en.cases.lower);
  });
});
