import { describe, expect, it } from 'vitest';

import { classifyValue, comparableOf, inFamily, typeOfFamily } from './ValueClassifier';

const kind = (text: string): string => classifyValue(text).kind;

describe('classifyValue', () => {
  it.each([
    ['', 'empty'],
    ['   ', 'empty'],
    ['12', 'integer'],
    ['-3', 'integer'],
    ['1 234', 'integer'],
    ['1\u202f234\u00a0567', 'integer'],
    ['12.5', 'decimal'],
    ['1 234,56', 'decimal-comma'],
    ['0,5', 'decimal-comma'],
    ['TRUE', 'boolean'],
    ['oui', 'boolean'],
    ['Non', 'boolean'],
    ['2026-03-15', 'date-iso'],
    ['2026-03-15T10:30', 'date-iso'],
    ['2026-03-15 10:30:05.123Z', 'date-iso'],
    ['2026-03-15T10:30:00+02:00', 'date-iso'],
    ['15/03/2026', 'date-fr'],
    ['3/4/2026', 'date-fr'],
    ['ada@example.com', 'email'],
    ['1ada@example.com', 'email'],
    ['https://lyamml.fr/a?b=1', 'url'],
    ['http://exemple', 'url'],
    ['abc', 'text'],
  ])('reads %j as %s', (text, expected) => {
    expect(kind(text)).toBe(expected);
  });

  it.each([
    ['007', 'leading zero'],
    ['+33612345678', 'phone'],
    ['1234567890123456', 'more than 15 digits'],
    ['1e3', 'exponent'],
    ['1,234.56', 'mixed separators'],
    ['12 34', 'spaces not of thousands'],
    ['2026-02-30', 'no such day'],
    ['2026-13-01', 'no such month'],
    ['2026-03-15T25:00', 'no such hour'],
    ['31/02/2026', 'no such French day'],
    ['a@b', 'no dot in the domain'],
    ['a b@c.fr', 'a space'],
    ['ftp://x.fr', 'not the web'],
    ['https://exa mple.fr', 'a space in a web address'],
    ['-', 'a dash alone'],
  ])('keeps %j as text (%s)', (text) => {
    expect(kind(text)).toBe('text');
  });

  it('gives the value of numbers and dates', () => {
    expect(classifyValue('1 234,5').value).toBe(1234.5);
    expect(classifyValue(' 12 ').value).toBe(12);
    expect(classifyValue('15/03/2026').value).toBe(Date.UTC(2026, 2, 15));
    expect(classifyValue('2026-03-15T01:02:03').value).toBe(Date.UTC(2026, 2, 15, 1, 2, 3));
  });

  it('reads a web address the URL parser refuses as text', () => {
    expect(kind('http://[::1')).toBe('text');
  });
});

describe('families and types', () => {
  it('lets an integer fit both kinds of decimals', () => {
    expect(inFamily('integer', 'number-dot')).toBe(true);
    expect(inFamily('integer', 'number-comma')).toBe(true);
    expect(inFamily('decimal', 'number-comma')).toBe(false);
    expect(inFamily('date-fr', 'date-iso')).toBe(false);
    expect(inFamily('email', 'email')).toBe(true);
  });

  it('names the type of each family', () => {
    expect(typeOfFamily('number-comma')).toBe('number');
    expect(typeOfFamily('date-fr')).toBe('date');
    expect(typeOfFamily('url')).toBe('url');
    expect(typeOfFamily(undefined)).toBe('text');
  });

  it('reads the value a filter compares with', () => {
    expect(comparableOf('1 000,5', 'number')).toBe(1000.5);
    expect(comparableOf('abc', 'number')).toBeUndefined();
    expect(comparableOf('2026-01-01', 'date')).toBe(Date.UTC(2026, 0, 1));
    expect(comparableOf('12', 'date')).toBeUndefined();
    expect(comparableOf('12', 'text')).toBeUndefined();
  });

  it('compares times in UTC, offsets and fractions of a second included', () => {
    expect(comparableOf('2026-03-15T10:30:00+02:00', 'date')).toBe(Date.UTC(2026, 2, 15, 8, 30));
    expect(comparableOf('2026-03-15T10:30:00-0130', 'date')).toBe(Date.UTC(2026, 2, 15, 12, 0));
    expect(comparableOf('2026-03-15T10:30:00Z', 'date')).toBe(Date.UTC(2026, 2, 15, 10, 30));
    expect(comparableOf('2026-03-15 10:30:05.25', 'date')).toBe(
      Date.UTC(2026, 2, 15, 10, 30, 5, 250),
    );
    expect(comparableOf('2026-03-15T10:30:05.123456789Z', 'date')).toBe(
      Date.UTC(2026, 2, 15, 10, 30, 5, 123),
    );
    expect(comparableOf('2026-03-15T10:30:00+24:00', 'date')).toBeUndefined();
  });
});
