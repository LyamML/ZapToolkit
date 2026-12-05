import { FieldEscaper } from './FieldEscaper';

describe('FieldEscaper', () => {
  describe('MeCard and Wi-Fi values', () => {
    it('escapes \\ ; , : and " with a backslash', () => {
      expect(FieldEscaper.meCard('a\\b;c,d:e"f')).toBe('a\\\\b\\;c\\,d\\:e\\"f');
    });

    it('leaves other characters alone', () => {
      expect(FieldEscaper.meCard('Café 2 (invités)')).toBe('Café 2 (invités)');
    });

    it('is undone by unMeCard', () => {
      const value = 'p@ss;word,with:"all"\\';

      expect(FieldEscaper.unMeCard(FieldEscaper.meCard(value))).toBe(value);
    });

    it('drops the backslash before any character when unescaping', () => {
      expect(FieldEscaper.unMeCard('a\\b\\\\')).toBe('ab\\');
    });
  });

  describe('vCard and iCalendar text', () => {
    it('escapes \\ ; , and line breaks (RFC 2426, RFC 5545)', () => {
      expect(FieldEscaper.vText('a\\b;c,d\ne\r\nf\rg')).toBe('a\\\\b\\;c\\,d\\ne\\nf\\ng');
    });

    it('leaves the colon alone', () => {
      expect(FieldEscaper.vText('10:30')).toBe('10:30');
    });

    it('is undone by unVText, \\N included', () => {
      expect(FieldEscaper.unVText(FieldEscaper.vText('a\\b;c,d\ne'))).toBe('a\\b;c,d\ne');
      expect(FieldEscaper.unVText('one\\Ntwo')).toBe('one\ntwo');
    });
  });

  describe('splitting on unescaped separators', () => {
    it('ignores escaped separators and keeps their escapes', () => {
      expect(FieldEscaper.split('a\\;b;c;', ';')).toEqual(['a\\;b', 'c', '']);
    });

    it('treats an escaped backslash as closed', () => {
      expect(FieldEscaper.split('a\\\\;b', ';')).toEqual(['a\\\\', 'b']);
    });

    it('returns the whole text when there is no separator', () => {
      expect(FieldEscaper.split('abc', ';')).toEqual(['abc']);
    });
  });
});
