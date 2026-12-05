import { Punycode } from './Punycode';

describe('Punycode', () => {
  it('decodes ACE labels (RFC 3492)', () => {
    expect(Punycode.toUnicodeHost('xn--mnchen-3ya.de')).toBe('münchen.de');
    expect(Punycode.toUnicodeHost('xn--bcher-kva.example')).toBe('bücher.example');
    expect(Punycode.toUnicodeHost('xn--fiqs8s')).toBe('中国');
  });

  it('decodes what the URL parser encodes, e.g. a Cyrillic look-alike', () => {
    const ascii = new URL('https://p\u0430ypal.com').hostname;

    expect(ascii.startsWith('xn--')).toBe(true);
    expect(Punycode.toUnicodeHost(ascii)).toBe('p\u0430ypal.com');
  });

  it('decodes a label made only of non-ASCII characters', () => {
    const ascii = new URL('https://ü.example').hostname;

    expect(Punycode.toUnicodeHost(ascii)).toBe('ü.example');
  });

  it('leaves plain labels, and labels it cannot decode, as they are', () => {
    expect(Punycode.toUnicodeHost('exemple.fr')).toBe('exemple.fr');
    expect(Punycode.toUnicodeHost('xn--a-?.fr')).toBe('xn--a-?.fr');
    expect(Punycode.toUnicodeHost('xn--99999999999.fr')).toBe('xn--99999999999.fr');
    expect(Punycode.toUnicodeHost('xn--é.fr')).toBe('xn--é.fr');
  });

  it('tells whether a host has an ACE label', () => {
    expect(Punycode.hasAceLabel('www.xn--mnchen-3ya.de')).toBe(true);
    expect(Punycode.hasAceLabel('XN--MNCHEN-3YA.de')).toBe(true);
    expect(Punycode.hasAceLabel('exemple.fr')).toBe(false);
  });
});
