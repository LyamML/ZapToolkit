import { ConfusableScanner } from './ConfusableScanner';

const scanner = new ConfusableScanner();

describe('ConfusableScanner', () => {
  it('finds nothing to say about a plain Latin text', () => {
    const report = scanner.scan('Hello, world! It’s 12:30, café time.');
    expect(report.lookalikeCount).toBe(0);
    expect(report.mixedWordCount).toBe(0);
    expect(report.dominant).toBe('Latin');
    expect(report.scripts.map((share) => share.script)).toEqual(['Latin']);
  });

  it('flags a Cyrillic letter inside a Latin word, with the Latin letter it imitates', () => {
    const report = scanner.scan('log in to p\u0430ypal');
    expect(report.lookalikes).toEqual([
      { offset: 11, character: '\u0430', codePoint: 0x430, script: 'Cyrillic', looksLike: 'a' },
    ]);
    expect(report.mixedWords).toEqual([
      { offset: 10, word: 'p\u0430ypal', scripts: ['Latin', 'Cyrillic'] },
    ]);
  });

  it('flags Greek letters too', () => {
    const report = scanner.scan('G\u03bf\u03bfgle');
    expect(report.lookalikes.map((found) => found.looksLike)).toEqual(['o', 'o']);
    expect(report.lookalikes.every((found) => found.script === 'Greek')).toBe(true);
  });

  it('flags a whole word of lookalikes in a text that is Latin', () => {
    const report = scanner.scan('Hello \u0441\u043e\u0440 and bye');
    expect(report.lookalikes.map((found) => found.looksLike)).toEqual(['c', 'o', 'p']);
    expect(report.mixedWordCount).toBe(0);
  });

  it('does not flag a Cyrillic or Greek text for being written in its own letters', () => {
    const russian = scanner.scan(
      '\u043f\u0440\u0438\u0432\u0435\u0442, \u043c\u0438\u0440 \u043e\u0440\u0435\u043b',
    );
    expect(russian.dominant).toBe('Cyrillic');
    expect(russian.lookalikeCount).toBe(0);
    const greek = scanner.scan('\u03ba\u03b1\u03bb\u03b7\u03bc\u03ad\u03c1\u03b1 \u039f');
    expect(greek.lookalikeCount).toBe(0);
  });

  it('reports a word that mixes two alphabets even without a lookalike', () => {
    const report = scanner.scan('abc \u0434\u0436abc');
    expect(report.mixedWords).toHaveLength(1);
    expect(report.mixedWords[0]?.scripts).toEqual(['Cyrillic', 'Latin']);
    expect(report.lookalikeCount).toBe(0);
  });

  it('does not count Japanese or Chinese text with Latin letters as mixed', () => {
    const report = scanner.scan('\u65e5\u672c\u8a9e\u3068English\u30ab\u30bf\u30ab\u30ca');
    expect(report.mixedWordCount).toBe(0);
    expect(report.scripts.map((share) => share.script)).toEqual(
      expect.arrayContaining(['Han', 'Hiragana', 'Katakana', 'Latin']),
    );
  });

  it('counts the letters of each script, the largest first, ignoring digits and marks', () => {
    const report = scanner.scan('ab \u0434\u0436\u0437 12 e\u0301');
    expect(report.scripts).toEqual([
      { script: 'Cyrillic', letters: 3 },
      { script: 'Latin', letters: 3 },
    ]);
  });

  it('gives offsets in UTF-16 units, past characters outside the first plane', () => {
    const report = scanner.scan('\u{1f600} p\u0430y');
    expect(report.lookalikes[0]?.offset).toBe(4);
  });

  it('keeps counting past the number of findings it lists', () => {
    const report = scanner.scan('a\u0430 '.repeat(30), { lookalikeLimit: 10, mixedWordLimit: 5 });
    expect(report.lookalikeCount).toBe(30);
    expect(report.lookalikes).toHaveLength(10);
    expect(report.mixedWordCount).toBe(30);
    expect(report.mixedWords).toHaveLength(5);
    // The lookalikes come in the order of the text.
    expect(report.lookalikes.map((found) => found.offset)).toEqual([
      1, 4, 7, 10, 13, 16, 19, 22, 25, 28,
    ]);
  });

  it('knows other scripts by name', () => {
    const report = scanner.scan(
      '\u05e9\u05dc\u05d5\u05dd \u0645\u0631\u062d\u0628\u0627 \u0e2a\u0e27\u0e31\u0e2a\u0e14\u0e35 \ud55c\uae00',
    );
    expect(report.scripts.map((share) => share.script).sort()).toEqual([
      'Arabic',
      'Hangul',
      'Hebrew',
      'Thai',
    ]);
  });
});
