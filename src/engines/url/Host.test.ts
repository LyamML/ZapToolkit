import { toUnicodeHost } from './Host';

describe('toUnicodeHost', () => {
  it('leaves a plain ASCII host as it is', () => {
    expect(toUnicodeHost('www.example.com')).toBe('www.example.com');
  });

  it('turns the punycode labels back into letters', () => {
    expect(toUnicodeHost('xn--bcher-kva.example')).toBe('bücher.example');
    expect(toUnicodeHost('xn--80ak6aa92e.com')).toBe('аррӏе.com');
    expect(toUnicodeHost('xn--i-7iq.ws')).toBe('i❤.ws');
    expect(toUnicodeHost('xn--mnchen-3ya.de')).toBe('münchen.de');
  });

  it('decodes only the labels that are punycode', () => {
    expect(toUnicodeHost('shop.xn--bcher-kva.example')).toBe('shop.bücher.example');
  });

  it('keeps a label that is not valid punycode', () => {
    expect(toUnicodeHost('xn--.example')).toBe('xn--.example');
    expect(toUnicodeHost('xn--zzzzzzzzzzzzzzzzzz.ru')).toBe('xn--zzzzzzzzzzzzzzzzzz.ru');
    expect(toUnicodeHost('xn--a!b.ru')).toBe('xn--a!b.ru');
    expect(toUnicodeHost('xn--a-.ru')).toBe('xn--a-.ru');
    expect(toUnicodeHost('xn--ü.example')).toBe('xn--ü.example');
  });

  it('keeps an IPv6 address and an empty host', () => {
    expect(toUnicodeHost('[::1]')).toBe('[::1]');
    expect(toUnicodeHost('')).toBe('');
  });
});
