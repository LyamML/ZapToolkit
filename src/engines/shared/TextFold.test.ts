import { compactFold, foldCharacter, foldQuery, foldText, foldWithSources } from './TextFold';

describe('TextFold', () => {
  it('drops accents and case', () => {
    expect(foldQuery('Hélène')).toBe('helene');
    expect(foldQuery('HÉLÈNE')).toBe(foldQuery('helene'));
  });

  it('keeps the case when asked', () => {
    expect(foldQuery('Hélène', true)).toBe('Helene');
  });

  it('reads every kind of space as a plain one, collapsed and trimmed', () => {
    expect(foldQuery(' 1\u00a0200\u202f000 \u2009€ ')).toBe('1 200 000 €');
    expect(foldCharacter('\u3000')).toBe(' ');
  });

  it('spells ligatures and joined letters out', () => {
    expect(foldQuery('\ufb01n')).toBe('fin');
    expect(foldQuery('Œuvre')).toBe('oeuvre');
    expect(foldQuery('Æ')).toBe('ae');
    expect(foldQuery('Straße')).toBe('strasse');
  });

  it('maps each folded character back to the source', () => {
    const folded = foldWithSources('Aé\ufb01x');
    expect(folded.text).toBe('aefix');
    // "fi" comes from the one ligature at index 2; "x" from index 3.
    expect(folded.sources).toEqual([0, 1, 2, 2, 3]);
  });

  it('keeps the way back over characters outside the basic plane', () => {
    const folded = foldWithSources('\u{1d400}b');
    expect(folded.text.endsWith('b')).toBe(true);
    expect(folded.sources.at(-1)).toBe(2);
  });

  it('removes every space for counts that ignore spacing', () => {
    expect(compactFold('Jean  Mo reau')).toBe('jeanmoreau');
  });
});

describe('foldText', () => {
  it.each([
    'Hélène Gérard',
    'Œuvre et cœur, Straße',
    'A\u00a0B\u202fC\u3000D\tE',
    '\ufb01n de l\u2019été',
    'ÀÉÎÕÜ ÇÑ',
  ])('folds %s as foldWithSources does', (text) => {
    expect(foldText(text)).toBe(foldWithSources(text).text);
    expect(foldText(text, true)).toBe(foldWithSources(text, true).text);
  });
});
