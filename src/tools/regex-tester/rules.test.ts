import { REGEX_ALIASES, pathOf, presetOf, startOf } from './aliases';
import { texts } from './texts';

/** Every source file of the regex engine, its worker and the tool but the tests, as text. */
const SOURCES = Object.entries(
  import.meta.glob<string>(
    [
      '/src/engines/regex/**/*.ts',
      '/src/workers/{regex,Regex}*.ts',
      '/src/tools/regex-tester/**/*.{ts,tsx}',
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
    return [[3], ['x'], [1, 'name'], [0, null, false], [2, 2, true], ['i', 'm']].flatMap((args) => {
      try {
        return allTexts(call(...args));
      } catch {
        return []; // An argument of another shape.
      }
    });
  }
  if (Array.isArray(value)) return value.flatMap(allTexts);
  if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(allTexts);
  return [];
}

describe('regex tester sources', () => {
  it('reads the source files', () => {
    expect(SOURCES.length).toBeGreaterThan(12);
  });

  it.each(SOURCES)('%s draws no HTML, stores nothing, sends nothing', (_path, text) => {
    expect(text).not.toMatch(/innerHTML|dangerouslySetInnerHTML|\beval\s*\(|new Function/);
    expect(text).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie/);
    expect(text).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon/);
  });
});

describe('regex tester aliases', () => {
  it('has the five aliases of the catalogue, under one page', () => {
    expect(REGEX_ALIASES.map((alias) => alias.slug)).toEqual([
      'regex-tester',
      'regex-library',
      'regex-escape',
      'regex-splitter',
      'regex-match-extractor',
    ]);
    for (const alias of REGEX_ALIASES) {
      expect(alias.path.startsWith('/developer/regex')).toBe(true);
      expect(presetOf(alias.preset)).toBe(alias.preset);
      expect(pathOf(alias.preset)).toBe(alias.path);
    }
  });

  it('opens each alias on its view or its panel', () => {
    expect(startOf('matches')).toEqual({ view: 'matches', panel: undefined });
    expect(startOf('list')).toEqual({ view: 'list', panel: undefined });
    expect(startOf('library')).toEqual({ view: 'matches', panel: 'library' });
    expect(startOf('escape')).toEqual({ view: 'matches', panel: 'escape' });
    expect(pathOf('replace')).toBe('/developer/regex');
    expect(() => presetOf('nope')).toThrow(RangeError);
  });
});

describe('regex tester texts', () => {
  it('puts a no-break space before ? : ; ! and inside « » in French', () => {
    const french = allTexts(texts.fr);
    expect(french.length).toBeGreaterThan(100);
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
