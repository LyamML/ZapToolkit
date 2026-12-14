import { DIFF_ALIASES } from './aliases';
import { texts } from './texts';

/** Every source file of the diff engine, its worker and the tool but the tests, as text. */
const SOURCES = Object.entries(
  import.meta.glob<string>(
    [
      '/src/engines/diff/**/*.ts',
      '/src/workers/*iff*.ts',
      '/src/tools/diff/**/*.{ts,tsx}',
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
      ['3', false],
      ['1', true],
      ['exp', 'exp', 'exp'],
    ].flatMap((args) => {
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

describe('Diff checker sources', () => {
  it('reads the source files', () => {
    expect(SOURCES.length).toBeGreaterThan(14);
  });

  it.each(SOURCES)('%s draws no HTML, stores nothing, sends nothing', (_path, text) => {
    expect(text).not.toMatch(/innerHTML|dangerouslySetInnerHTML|\beval\s*\(/);
    expect(text).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie/);
    expect(text).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon/);
  });
});

describe('Diff checker texts', () => {
  it('puts a no-break space before ? : ; ! and inside « » in French', () => {
    const french = [
      ...allTexts(texts.fr),
      ...DIFF_ALIASES.flatMap((alias) => [alias.title.fr, alias.description.fr]),
    ];
    expect(french.length).toBeGreaterThan(50);
    for (const text of french) {
      expect(text, text).not.toMatch(/[^\u00a0\u202f][?:;!](\s|$)/u);
      expect(text, text).not.toMatch(/«(?!\u00a0)|(?<!\u00a0)»/u);
    }
  });

  it('uses English quotes in English, and the typographic apostrophe in French', () => {
    for (const text of allTexts(texts.en)) {
      expect(text, text).not.toMatch(/[«»]/u);
    }
    for (const text of allTexts(texts.fr)) {
      expect(text, text).not.toContain("'");
    }
  });
});
