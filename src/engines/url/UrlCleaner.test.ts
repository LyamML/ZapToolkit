import { cleanLines, cleanUrl, cleanedText, parseNames } from './UrlCleaner';

describe('cleanUrl', () => {
  it('removes the tracking parameters and says what went', () => {
    const row = cleanUrl(
      'https://shop.example.com/item?id=42&utm_source=news&utm_medium=email&fbclid=abc123&color=red#reviews',
    );
    expect(row).toMatchObject({
      kind: 'cleaned',
      output: 'https://shop.example.com/item?id=42&color=red#reviews',
    });
    expect(row.kind === 'cleaned' && row.removed).toEqual([
      { name: 'utm_source', value: 'news', group: 'utm' },
      { name: 'utm_medium', value: 'email', group: 'utm' },
      { name: 'fbclid', value: 'abc123', group: 'facebook' },
    ]);
  });

  it('drops the question mark when nothing is left', () => {
    expect(cleanUrl('https://example.com/a?gclid=1&_ga=2')).toMatchObject({
      output: 'https://example.com/a',
    });
  });

  it('leaves an address without trackers exactly as it was written', () => {
    const text = 'HTTPS://Example.com/a?q=hello+world';
    expect(cleanUrl(text)).toEqual({ kind: 'unchanged', input: text, output: text });
  });

  it('keeps the other parameters as they were written', () => {
    expect(cleanUrl('https://example.com/?q=a+b&utm_term=x&e=%7e')).toMatchObject({
      output: 'https://example.com/?q=a+b&e=%7e',
    });
  });

  it('removes extra names, whatever their case', () => {
    const row = cleanUrl('https://example.com/?Session=1&q=2', { extra: ['session'] });
    expect(row).toMatchObject({ kind: 'cleaned', output: 'https://example.com/?q=2' });
    expect(row.kind === 'cleaned' && row.removed[0]).toEqual({
      name: 'Session',
      value: '1',
      group: undefined,
    });
  });

  it('applies the rules of a site only on that site', () => {
    expect(cleanUrl('https://youtu.be/abc?si=xyz&t=30')).toMatchObject({
      output: 'https://youtu.be/abc?t=30',
    });
    expect(cleanUrl('https://example.com/?si=xyz')).toMatchObject({ kind: 'unchanged' });
  });

  it('adds https to an address without a scheme and says so', () => {
    expect(cleanUrl('example.com/p?utm_source=a')).toMatchObject({
      kind: 'cleaned',
      output: 'https://example.com/p',
      assumedScheme: true,
    });
  });

  it('says why an address cannot be read', () => {
    expect(cleanUrl('not an address')).toEqual({
      kind: 'invalid',
      input: 'not an address',
      reason: 'invalid',
    });
  });
});

describe('cleanLines', () => {
  const text = [
    'https://a.com/?utm_source=x',
    '',
    'https://b.com/?q=1',
    '  https://c.com/?fbclid=9  ',
    'nope nope',
  ].join('\n');

  it('cleans each line and skips the empty ones', () => {
    const rows = cleanLines(text);
    expect(rows.map((row) => row.kind)).toEqual(['cleaned', 'unchanged', 'cleaned', 'invalid']);
    expect(rows[2]).toMatchObject({ input: 'https://c.com/?fbclid=9', output: 'https://c.com/' });
  });

  it('gives back the lines as text, an unreadable one as written', () => {
    expect(cleanedText(cleanLines(text))).toBe(
      ['https://a.com/', 'https://b.com/?q=1', 'https://c.com/', 'nope nope'].join('\n'),
    );
  });

  it('copes with Windows line breaks', () => {
    expect(cleanLines('https://a.com/?gclid=1\r\nhttps://b.com/')).toHaveLength(2);
  });
});

describe('parseNames', () => {
  it('reads names split by commas, spaces or line breaks, in lower case, once each', () => {
    expect(parseNames('Session, ref  token\nsession')).toEqual(['session', 'ref', 'token']);
    expect(parseNames('  ')).toEqual([]);
  });
});
