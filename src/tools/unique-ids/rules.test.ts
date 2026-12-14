import { texts } from './texts';

/** Every source file of the ID engine and of the tool but the tests, as text. */
const SOURCES = Object.entries(
  import.meta.glob<string>(
    ['/src/engines/ids/**/*.ts', '/src/tools/unique-ids/**/*.{ts,tsx}', '!/src/**/*.test.{ts,tsx}'],
    { query: '?raw', import: 'default', eager: true },
  ),
);

/** Every text of a language, functions called with sample arguments. */
function allTexts(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') {
    const call = value as (...args: unknown[]) => unknown;
    return [[3, true], ['12', false], ['14 déc. 2026']].flatMap((args) => allTexts(call(...args)));
  }
  if (Array.isArray(value)) return value.flatMap(allTexts);
  if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(allTexts);
  return [];
}

describe('unique ID sources', () => {
  it('reads the source files', () => {
    expect(SOURCES.length).toBeGreaterThan(8);
  });

  it.each(SOURCES)('%s uses no Math.random, innerHTML or eval', (_path, text) => {
    expect(text).not.toMatch(/Math\s*\.\s*random/);
    expect(text).not.toMatch(/innerHTML|dangerouslySetInnerHTML|\beval\s*\(/);
  });
});

describe('unique ID texts', () => {
  it('puts a no-break space before ? : ; ! in French', () => {
    const french = allTexts(texts.fr);
    expect(french.length).toBeGreaterThan(50);
    for (const text of french) {
      expect(text, text).not.toMatch(/[^\u00a0\u202f][?:;!](\s|$)/u);
    }
  });
});
