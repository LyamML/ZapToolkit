import { graphemeStarts } from './Graphemes';

const FAMILY = '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}';

describe('graphemeStarts', () => {
  it('starts a cluster at each character of a plain text', () => {
    expect([...graphemeStarts('abc')]).toEqual([0, 1, 2]);
    expect([...graphemeStarts('')]).toEqual([]);
  });

  it('keeps an accent, an emoji family and a CRLF in one cluster', () => {
    expect([...graphemeStarts('e\u0301x')]).toEqual([0, 2]);
    expect([...graphemeStarts(`${FAMILY}x`)]).toEqual([0, 8]);
    expect([...graphemeStarts('a\r\nb')]).toEqual([0, 1, 3]);
  });

  it('counts a flag, two regional indicators, as one', () => {
    expect([...graphemeStarts('\u{1f1eb}\u{1f1f7}\u{1f1e9}\u{1f1ea}')]).toEqual([0, 4]);
  });

  it('does the same without Intl.Segmenter, for the browsers that lack it', () => {
    for (const text of [
      'abc',
      'e\u0301x',
      `${FAMILY}x`,
      'a\r\nb',
      '\u{1f1eb}\u{1f1f7}\u{1f1e9}\u{1f1ea}',
      '\u{1f44d}\u{1f3fd}!',
      '1\ufe0f\u20e3',
    ]) {
      expect([...graphemeStarts(text, null)], text).toEqual([...graphemeStarts(text)]);
    }
  });

  it('cuts as the segmenter alone does, on a text that mixes every kind of character', () => {
    const pieces = [
      'a',
      'Z',
      ' ',
      '\r\n',
      '\n',
      '\r',
      'é',
      'é',
      '’',
      FAMILY,
      '🇫🇷',
      'क्ष',
      '각',
      '\u200b',
      '\u00ad',
      '👍🏽',
      '1️⃣',
    ];
    let text = '';
    let seed = 7;
    for (let i = 0; i < 3000; i++) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      text += pieces[seed % pieces.length] ?? '';
    }
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    const expected = [...segmenter.segment(text)].map((part) => part.index);
    expect([...graphemeStarts(text, segmenter)]).toEqual(expected);
  });
});
