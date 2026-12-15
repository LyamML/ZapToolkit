import { editRaw, insertRaw, normalised, toRawOffset } from './rawText';

describe('normalised', () => {
  it('reads CR LF and CR as the one line feed a text box shows', () => {
    expect(normalised('a\r\nb\rc\nd')).toBe('a\nb\nc\nd');
  });
});

describe('toRawOffset', () => {
  it('maps a position of the text box to the text it was made from', () => {
    const raw = 'a\r\nb';
    expect([0, 1, 2, 3].map((offset) => toRawOffset(raw, offset))).toEqual([0, 1, 3, 4]);
    expect(toRawOffset('a\rb', 2)).toBe(2);
    expect(toRawOffset(raw, 99)).toBe(4);
  });
});

describe('editRaw', () => {
  it('keeps the CR of the lines around what was typed', () => {
    expect(editRaw('a\r\nb', 'a\nbX')).toBe('a\r\nbX');
    expect(editRaw('a\r\nb\r\nc', 'a\nXb\nc')).toBe('a\r\nXb\r\nc');
    expect(editRaw('a\r\nb\r\nc', 'a\nb\nc!')).toBe('a\r\nb\r\nc!');
  });

  it('is the text itself when nothing changed', () => {
    expect(editRaw('a\r\nb\rc', 'a\nb\nc')).toBe('a\r\nb\rc');
  });

  it('drops a line break that was deleted, with its CR', () => {
    expect(editRaw('a\r\nb', 'ab')).toBe('ab');
    expect(editRaw('a\r\nb\r\nc', 'a\nbc')).toBe('a\r\nbc');
  });

  it('replaces and inserts in text without CR as a plain edit', () => {
    expect(editRaw('abc', 'aXc')).toBe('aXc');
    expect(editRaw('', 'hello')).toBe('hello');
    expect(editRaw('aa', 'aaa')).toBe('aaa');
    expect(editRaw('hello', '')).toBe('');
  });

  it('keeps invisible characters that the text box does not touch', () => {
    expect(editRaw('a\u200bb', 'a\u200bbc')).toBe('a\u200bbc');
  });
});

describe('insertRaw', () => {
  it('puts a pasted text, CR included, in place of the selection of the text box', () => {
    expect(insertRaw('a\r\nbc', 2, 3, 'X\r\nY')).toEqual({ text: 'a\r\nX\r\nYc', caret: 5 });
    expect(insertRaw('', 0, 0, 'a\r\nb')).toEqual({ text: 'a\r\nb', caret: 3 });
  });
});
