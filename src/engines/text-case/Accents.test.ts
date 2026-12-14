import { stripAccents } from './Accents';

describe('stripAccents', () => {
  it('removes the accents of French and of the other Latin languages', () => {
    expect(stripAccents('Éléphant à côté, où ça ? Naïve, garçon, crêpe, ÿ')).toBe(
      'Elephant a cote, ou ca ? Naive, garcon, crepe, y',
    );
    expect(stripAccents('Dvořák Łódź Ñandú')).toBe('Dvorak Lodz Nandu');
  });

  it('writes the ligatures and special letters in plain letters, without a stray capital', () => {
    expect(stripAccents('œuvre Œuvre cœur æther Æther straße Ø ø')).toBe(
      'oeuvre Oeuvre coeur aether Aether strasse O o',
    );
  });

  it('removes accents written as a letter and a combining mark', () => {
    expect(stripAccents('e\u0301te\u0301')).toBe('ete');
  });

  it('leaves what is not an accent as it is', () => {
    expect(stripAccents('plain text 123 -_/ 日本')).toBe('plain text 123 -_/ 日本');
    // Kana and Hangul decompose too, but their marks are part of the letter.
    expect(stripAccents('ガ 한')).toBe('ガ 한');
  });
});
