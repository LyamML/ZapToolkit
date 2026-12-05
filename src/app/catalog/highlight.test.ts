import { highlight } from './highlight';

describe('highlight', () => {
  it('marks every place where a word of the query appears', () => {
    expect(highlight('Bases numériques', 'base')).toEqual([
      { text: 'Base', marked: true },
      { text: 's numériques', marked: false },
    ]);
  });

  it('ignores case and accents, and keeps the original letters', () => {
    expect(highlight('Éditeur Markdown', 'editeur mark')).toEqual([
      { text: 'Éditeur', marked: true },
      { text: ' ', marked: false },
      { text: 'Mark', marked: true },
      { text: 'down', marked: false },
    ]);
  });

  it('merges overlapping words into one mark', () => {
    expect(highlight('base64', 'base e64')).toEqual([{ text: 'base64', marked: true }]);
  });

  it('marks nothing for a blank query or no match', () => {
    expect(highlight('JSON', '  ')).toEqual([{ text: 'JSON', marked: false }]);
    expect(highlight('JSON', 'csv')).toEqual([{ text: 'JSON', marked: false }]);
  });

  it('reads a dash of the text as the space of the query', () => {
    expect(highlight('base64-decode', '64 decode')).toEqual([
      { text: 'base', marked: false },
      { text: '64', marked: true },
      { text: '-', marked: false },
      { text: 'decode', marked: true },
    ]);
  });

  it('keeps a letter with its combining accent, and folds letters that decompose', () => {
    expect(highlight('Cafe\u0301 noir', 'cafe')).toEqual([
      { text: 'Cafe\u0301', marked: true },
      { text: ' noir', marked: false },
    ]);
    expect(highlight('İstanbul', 'ist')).toEqual([
      { text: 'İst', marked: true },
      { text: 'anbul', marked: false },
    ]);
  });
});
