import { catalog } from '../../app/catalog/catalogData';
import { NUMBER_BASES_ALIASES, presetOf } from './aliases';
import { NUMBER_BASES_ID, numberBases } from './definition';
import { texts } from './texts';

/** Every source file of the number bases engine and of the tool but the tests, as text. */
const SOURCES = Object.entries(
  import.meta.glob<string>(
    [
      '/src/engines/number-bases/**/*.ts',
      '/src/tools/number-bases/**/*.{ts,tsx}',
      '!/src/**/*.test.{ts,tsx}',
    ],
    { query: '?raw', import: 'default', eager: true },
  ),
);

/** Every text of a language, functions called with a sample argument. */
function allTexts(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') {
    const call = value as (...args: unknown[]) => unknown;
    return [[3], [16, 'x']].flatMap((args) => {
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

describe('Number bases sources', () => {
  it('reads the source files', () => {
    expect(SOURCES.length).toBeGreaterThan(8);
  });

  it.each(SOURCES)('%s draws no HTML, stores nothing, sends nothing', (_path, text) => {
    expect(text).not.toMatch(/innerHTML|dangerouslySetInnerHTML|\beval\s*\(/);
    expect(text).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie/);
    expect(text).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon/);
  });
});

describe('Number bases texts', () => {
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
});

describe('Number bases aliases', () => {
  it('has an address of its own under /developer/number-bases for each, the first being the main page', () => {
    expect(NUMBER_BASES_ALIASES[0].path).toBe('/developer/number-bases');
    const paths = NUMBER_BASES_ALIASES.map((alias) => alias.path);
    expect(new Set(paths).size).toBe(paths.length);
    for (const path of paths) expect(path).toMatch(/^\/developer\/number-bases(\/[a-z-]+)?$/);
  });

  it('is the list of aliases of its catalogue entry, which has the main address', () => {
    const entry = catalog.findTool(NUMBER_BASES_ID);
    expect(entry?.tool.aliases).toEqual(NUMBER_BASES_ALIASES.map((alias) => alias.slug));
    expect(entry?.tool.path).toBe(NUMBER_BASES_ALIASES[0].path);
    expect(numberBases.aliases).toBe(NUMBER_BASES_ALIASES);
  });

  it('gives each a title and a description in both languages', () => {
    for (const alias of NUMBER_BASES_ALIASES) {
      for (const locale of ['en', 'fr'] as const) {
        expect(alias.title[locale].length, alias.slug).toBeGreaterThan(3);
        expect(alias.description[locale].length, alias.slug).toBeGreaterThan(20);
      }
    }
  });

  it('reads a preset, and refuses a name it does not know', () => {
    for (const alias of NUMBER_BASES_ALIASES) {
      expect(presetOf(alias.preset)).toBe(alias.preset);
    }
    expect(() => presetOf('octal')).toThrow(RangeError);
  });
});
