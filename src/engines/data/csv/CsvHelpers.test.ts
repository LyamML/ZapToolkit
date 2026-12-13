import { detectDelimiter } from './DelimiterDetector';
import { guardFormula } from './FormulaGuard';
import { guessValue } from './TypeGuesser';

describe('detectDelimiter', () => {
  it('reads a line with text after a quote only when asked to be tolerant', () => {
    const text = ['a;b', 'x;1', '"Dupont" Jean;1', 'x;2'].join('\n');
    expect(detectDelimiter(text).delimiter).not.toBe(';');
    expect(detectDelimiter(text, { tolerant: true })).toMatchObject({
      delimiter: ';',
      consistent: true,
    });
  });

  it.each([
    [',', 'a,b,c\n1,2,3\n4,5,6'],
    [';', 'a;b;c\n1,5;2;3\n4;5,5;6'],
    ['\t', 'a\tb\n1\t2'],
    ['|', 'a|b|c\n1|2|3'],
  ])('finds %j', (delimiter, text) => {
    expect(detectDelimiter(text)).toMatchObject({ delimiter, consistent: true });
  });

  it('is not fooled by delimiters inside quotes', () => {
    expect(detectDelimiter('"a;b";c\n"d;e";f').delimiter).toBe(';');
    expect(detectDelimiter('"a;b;c",d\n"e;f;g",h').delimiter).toBe(',');
  });

  it('prefers the delimiter that splits every line the same way', () => {
    // Commas in French decimals, semicolons between columns.
    expect(detectDelimiter('nom;prix\npomme;1,50\npoire;2,25,0').delimiter).toBe(';');
  });

  it('takes the most regular one when none is consistent', () => {
    expect(detectDelimiter('a;b\nc;d\ne;f;g')).toMatchObject({
      delimiter: ';',
      consistent: false,
      fields: 2,
    });
  });

  it('falls back to a comma when nothing splits', () => {
    expect(detectDelimiter('hello\nworld')).toEqual({
      delimiter: ',',
      consistent: false,
      lines: 0,
      fields: 1,
    });
  });

  it('ignores empty lines, reads a single line, and stops at 20 lines', () => {
    expect(detectDelimiter('a;b\n\nc;d')).toMatchObject({ delimiter: ';', lines: 2 });
    expect(detectDelimiter('a|b')).toMatchObject({ delimiter: '|', lines: 1 });
    const text = 'a;b\n'.repeat(20) + 'x,y,z,w\n'.repeat(30);
    expect(detectDelimiter(text)).toMatchObject({ delimiter: ';', consistent: true });
  });

  it('cuts the 64 KB sample at a line break', () => {
    const text = 'a,b\n'.repeat(10) + '"' + 'x'.repeat(70_000);
    expect(detectDelimiter(text)).toMatchObject({ delimiter: ',', lines: 10 });
    const long = 'a;b\n'.repeat(5) + 'c;d;e;f;g;h' + 'x'.repeat(70_000);
    expect(detectDelimiter(long)).toMatchObject({ delimiter: ';', consistent: true, lines: 5 });
  });

  it('skips a delimiter that makes the text unreadable', () => {
    expect(detectDelimiter('a,"b"c;d\ne,f;g').delimiter).toBe(';');
  });
});

describe('guessValue', () => {
  it.each(['0', '-12', '3.14', '-0.5', '123456789012345'])('reads %s as a number', (text) => {
    expect(guessValue(text)).toEqual({
      value: { kind: 'number', raw: text, offset: 0, length: 0 },
      type: 'number',
    });
  });

  it.each([
    '007',
    '+33612345678',
    '1e3',
    '1.',
    '.5',
    '1234567890123456',
    '0123456789012345678',
    '2026-12-10',
    'TRUE',
    'NULL',
    '',
    ' 1',
  ])('keeps %j as text', (text) => {
    expect(guessValue(text).value).toMatchObject({ kind: 'string', value: text });
    expect(guessValue(text).type).toBeUndefined();
  });

  it('reads true, false and null', () => {
    expect(guessValue('true')).toMatchObject({
      value: { kind: 'boolean', value: true },
      type: 'boolean',
    });
    expect(guessValue('false')).toMatchObject({ value: { kind: 'boolean', value: false } });
    expect(guessValue('null')).toMatchObject({ value: { kind: 'null' }, type: 'null' });
  });
});

describe('guardFormula', () => {
  it.each([
    ["=cmd|' /C calc'!A0", "'=cmd|' /C calc'!A0"],
    ['+1+1', "'+1+1"],
    ['-2+3', "'-2+3"],
    ['@SUM(1)', "'@SUM(1)"],
    ['\t=1', "'\t=1"],
    ['\r=1', "'\r=1"],
    [' =1+1', "' =1+1"],
    ['\n@x', "'\n@x"],
    ['\u{ff1d}1+1', "'\u{ff1d}1+1"],
    ['\u{ff0b}1', "'\u{ff0b}1"],
    ['\u{ff0d}1', "'\u{ff0d}1"],
    ['  \u{ff20}SUM(1)', "'  \u{ff20}SUM(1)"],
  ])('neutralises %j', (text, guarded) => {
    expect(guardFormula(text)).toBe(guarded);
  });

  it('leaves other texts alone', () => {
    expect(guardFormula('Prix TTC')).toBeUndefined();
    expect(guardFormula('')).toBeUndefined();
  });
});
