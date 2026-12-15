import { timeLimit } from '../../test-timing';
import { TextCleaner } from './TextCleaner';

const cleaner = new TextCleaner();
const FAMILY = '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}';
const ENGLAND_FLAG = '\u{1f3f4}\u{e0067}\u{e0062}\u{e0065}\u{e006e}\u{e0067}\u{e007f}';

describe('remove-invisible', () => {
  const remove = (text: string) => cleaner.apply(text, { type: 'remove-invisible' });

  it('takes out zero-width characters, soft hyphens, byte order marks and joiners', () => {
    expect(remove('a\u200bb\u00adc\ufeffd\u2060e\u2062f')).toEqual({
      text: 'abcdef',
      changed: true,
      count: 5,
    });
  });

  it('takes out the bidirectional controls, the ones that make a text read backwards', () => {
    expect(remove('x\u202ey\u2066z\u200e').text).toBe('xyz');
  });

  it('takes out controls but keeps tabs and line breaks, the next-line control included', () => {
    expect(remove('a\u0000b\u001bc\u007fd\u0085e\tf\r\ng\nh').text).toBe('abcd\u0085e\tf\r\ng\nh');
  });

  it('takes out the blank letters that print nothing', () => {
    expect(remove('a\u3164b\u2800c\u115fd').text).toBe('abcd');
  });

  it('keeps every kind of space and line break: they print', () => {
    const text = 'a b\u00a0c\u202fd\u2003e\u3000f\u2028g\u2029h';
    expect(remove(text)).toEqual({ text, changed: false, count: 0 });
  });

  it('keeps the joiner inside an emoji sequence, and drops it in a Latin word', () => {
    expect(remove(`x${FAMILY}`).text).toBe(`x${FAMILY}`);
    expect(remove('ab\u200dcd').text).toBe('abcd');
  });

  it('keeps the non-joiner and joiner of the scripts that need them', () => {
    const persian = '\u0645\u06cc\u200c\u062e\u0648\u0627\u0647\u0645';
    expect(remove(persian).text).toBe(persian);
    expect(remove('ab\u200ccd').text).toBe('abcd');
  });

  it('keeps the variation selector of an emoji or a keycap, and drops a stray one', () => {
    expect(remove('\u2764\ufe0f 1\ufe0f\u20e3').text).toBe('\u2764\ufe0f 1\ufe0f\u20e3');
    expect(remove('a\ufe0fb').text).toBe('ab');
  });

  it('keeps the tags of a flag such as England, and drops tags hidden in a text', () => {
    expect(remove(`${ENGLAND_FLAG}!`).text).toBe(`${ENGLAND_FLAG}!`);
    expect(remove('hi\u{e0041}\u{e0042}').text).toBe('hi');
  });

  it('works on a lone surrogate without failing', () => {
    expect(remove('a\ud800\u200bb').text).toBe('a\ud800b');
  });
});

describe('normalise', () => {
  const normalise = (text: string, form: 'NFC' | 'NFD' | 'NFKC' | 'NFKD') =>
    cleaner.apply(text, { type: 'normalise', form });

  it('composes with NFC and decomposes with NFD', () => {
    expect(normalise('e\u0301', 'NFC')).toEqual({ text: '\u00e9', changed: true });
    expect(normalise('\u00e9', 'NFD')).toEqual({ text: 'e\u0301', changed: true });
  });

  it('folds the compatibility forms with NFKC', () => {
    expect(normalise('\ufb01 \u2460 \uff21', 'NFKC').text).toBe('fi 1 A');
    expect(normalise('\u1e9b\u0323', 'NFKD').text).toBe('s\u0323\u0307');
  });

  it('says nothing changed when the text already is in the form', () => {
    expect(normalise('caf\u00e9', 'NFC')).toEqual({ text: 'caf\u00e9', changed: false });
  });
});

describe('plain-spaces', () => {
  it('replaces no-break and special spaces by a plain space, not the ideographic space', () => {
    expect(cleaner.apply('a\u00a0b\u202fc\u2009d\u3000e\u2003f', { type: 'plain-spaces' })).toEqual(
      { text: 'a b c d\u3000e f', changed: true, count: 4 },
    );
  });

  it('leaves a text with plain spaces alone', () => {
    expect(cleaner.apply('a b', { type: 'plain-spaces' })).toEqual({
      text: 'a b',
      changed: false,
      count: 0,
    });
  });
});

describe('line-endings', () => {
  const text = 'a\r\nb\rc\nd\u2028e\u2029f\u0085g';

  it('writes every line break as LF, counting the ones that changed', () => {
    expect(cleaner.apply(text, { type: 'line-endings', ending: 'lf' })).toEqual({
      text: 'a\nb\nc\nd\ne\nf\ng',
      changed: true,
      count: 5,
    });
  });

  it('writes every line break as CRLF', () => {
    expect(cleaner.apply(text, { type: 'line-endings', ending: 'crlf' })).toEqual({
      text: 'a\r\nb\r\nc\r\nd\r\ne\r\nf\r\ng',
      changed: true,
      count: 5,
    });
  });

  it('writes every line break as CR', () => {
    expect(cleaner.apply(text, { type: 'line-endings', ending: 'cr' }).text).toBe(
      'a\rb\rc\rd\re\rf\rg',
    );
  });

  it('keeps a text that already has one ending', () => {
    expect(cleaner.apply('a\nb\n', { type: 'line-endings', ending: 'lf' })).toEqual({
      text: 'a\nb\n',
      changed: false,
      count: 0,
    });
  });
});

describe('a text of 1 MB', () => {
  it('is cleaned in a second or so by each action', () => {
    const big =
      'Le caf\u00e9\u200b \u00e0\u00a0c\u00f4t\u00e9, \u00ab\u00a0bonjour\u00a0\u00bb \u{1f600}\r\n'.repeat(
        33_334,
      );
    const start = performance.now();
    const removed = cleaner.apply(big, { type: 'remove-invisible' });
    cleaner.apply(big, { type: 'plain-spaces' });
    cleaner.apply(big, { type: 'line-endings', ending: 'lf' });
    cleaner.apply(big, { type: 'normalise', form: 'NFD' });
    expect(removed.count).toBe(33_334);
    expect(performance.now() - start).toBeLessThan(timeLimit(2000));
  });
});
