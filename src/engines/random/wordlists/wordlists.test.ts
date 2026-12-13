import { EN_EFF } from './en-eff';
import { FR_ZAP } from './fr-zap';

describe('English word list (EFF long list)', () => {
  it('has 7 772 unique lowercase words of 3 to 9 letters', () => {
    expect(EN_EFF.language).toBe('en');
    expect(EN_EFF.size()).toBe(7772);
    expect(new Set(EN_EFF.words).size).toBe(7772);
    expect(EN_EFF.words.every((word) => /^[a-z]{3,9}$/.test(word))).toBe(true);
  });

  it('has none of the 4 hyphenated words', () => {
    for (const word of ['drop-down', 'felt-tip', 't-shirt', 'yo-yo', 'dropdown', 'tshirt']) {
      expect(EN_EFF.words).not.toContain(word);
    }
  });

  it('is frozen', () => {
    expect(Object.isFrozen(EN_EFF.words)).toBe(true);
  });
});

describe('French word list (Zap, from Lexique 3.83)', () => {
  it('has 7 776 unique words of 4 to 9 letters without accents', () => {
    expect(FR_ZAP.language).toBe('fr');
    expect(FR_ZAP.size()).toBe(7776);
    expect(new Set(FR_ZAP.words).size).toBe(7776);
    expect(FR_ZAP.words.every((word) => /^[a-z]{4,9}$/.test(word))).toBe(true);
    expect(FR_ZAP.words.some((word) => word.includes('oe'))).toBe(false);
  });

  it('has no word that starts another one', () => {
    const sorted = [...FR_ZAP.words].sort();
    for (let i = 1; i < sorted.length; i++) {
      // In sorted order, a prefix comes right before a word it starts.
      expect((sorted[i] ?? '').startsWith(sorted[i - 1] ?? '\u0000')).toBe(false);
    }
  });

  it('leaves out a sample of the words read and removed', () => {
    for (const word of [
      'merde',
      'putain',
      'salope',
      'nazi',
      'juif',
      'cancer',
      'drogue',
      'thomas',
    ]) {
      expect(FR_ZAP.words).not.toContain(word);
    }
  });

  it('leaves out the words the review found, and skin colours (review)', () => {
    const found =
      'charnier kamikaze cannibale mourant moribond deuil bourreau gibet poison putsch ' +
      'seringue whisky vodka alcool rectal peste virus psychose boulimie esclavage esclave ' +
      'race ethnie colonial sauvage messe nonne moine enfer diable mafia taulard ' +
      'blanc noir jaune svastika ratonnade raton canaque';
    for (const word of found.split(' ')) {
      expect(FR_ZAP.words).not.toContain(word);
    }
  });

  it('is frozen', () => {
    expect(Object.isFrozen(FR_ZAP.words)).toBe(true);
  });
});
