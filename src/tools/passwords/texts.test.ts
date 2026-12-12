import { texts } from './texts';

/** Every text of a language, functions called with sample arguments. */
function allTexts(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') {
    const call = value as (...args: unknown[]) => unknown;
    const samples: unknown[][] = [
      [3, 2, 'fr'],
      ['passphrase', 3, 'Fort, 90 bits'],
      [['0000', '1234']],
    ];
    return samples.flatMap((args) => {
      try {
        return allTexts(call(...args));
      } catch {
        return []; // Arguments of another shape.
      }
    });
  }
  if (Array.isArray(value)) return value.flatMap(allTexts);
  if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(allTexts);
  return [];
}

describe('password tool texts', () => {
  it('puts a no-break space before ? : ; ! in French (review)', () => {
    const french = allTexts(texts.fr);
    expect(french.length).toBeGreaterThan(80);
    for (const text of french) {
      expect(text).not.toMatch(/ [?:;!]/u);
      expect(text).not.toMatch(/[^\s\u00a0\u202f][?:;!](\s|$)/u);
    }
  });

  it('names each word language in its own language, in both (review)', () => {
    expect(texts.en.languages).toEqual({ en: 'English', fr: 'Français' });
    expect(texts.fr.languages).toEqual({ en: 'English', fr: 'Français' });
  });

  it('agrees the title of the list with a passphrase (review)', () => {
    expect(texts.fr.batchTitle(7, 'passphrase')).toBe('Les 7 suivantes');
    expect(texts.fr.batchTitle(7, 'password')).toBe('Les 7 suivants');
    expect(texts.fr.batchTitle(7, 'pin')).toBe('Les 7 suivants');
    expect(texts.en.batchTitle(7, 'passphrase')).toBe('The next 7');
  });
});
