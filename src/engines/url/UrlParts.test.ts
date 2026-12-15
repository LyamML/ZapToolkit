import { readUrl, segmentOf, segmentText, type UrlParts } from './UrlParts';

function parts(text: string): UrlParts {
  const result = readUrl(text);
  if (!result.ok) throw new Error(`not read: ${text}`);
  return result.parts;
}

function href(value: UrlParts): string {
  const built = value.build();
  if (!built.ok) throw new Error(`not built: ${built.reason}`);
  return built.href;
}

describe('readUrl', () => {
  it('splits a full address into its parts', () => {
    const p = parts('https://user:pa%24s@www.example.com:8080/a/b%20c/d.html?q=1&r=two+words#top');
    expect(p).toMatchObject({
      protocol: 'https',
      username: 'user',
      password: 'pa%24s',
      host: 'www.example.com',
      port: '8080',
      segments: ['a', 'b%20c', 'd.html'],
      trailingSlash: false,
      fragment: 'top',
      hasAuthority: true,
    });
    expect(p.params.map((x) => [x.name, x.value])).toEqual([
      ['q', '1'],
      ['r', 'two words'],
    ]);
  });

  it('reads a bare site as a root path', () => {
    const p = parts('https://example.com');
    expect(p.segments).toEqual([]);
    expect(p.port).toBe('');
    expect(href(p)).toBe('https://example.com/');
  });

  it('drops the default port, as the URL standard does', () => {
    expect(parts('https://example.com:443/x').port).toBe('');
    expect(parts('http://example.com:443/x').port).toBe('443');
  });

  it('notes a trailing slash apart from the segments', () => {
    const p = parts('https://example.com/docs/guide/');
    expect(p.segments).toEqual(['docs', 'guide']);
    expect(p.trailingSlash).toBe(true);
  });

  it('writes the host in letters and keeps the punycode apart', () => {
    const p = parts('https://xn--bcher-kva.example/');
    expect(p.host).toBe('bücher.example');
    const built = p.build();
    expect(built.ok && built.asciiHost).toBe('xn--bcher-kva.example');
    expect(built.ok && built.unicodeHost).toBe('bücher.example');
  });

  it('turns a host typed in letters into punycode', () => {
    expect(parts('https://bücher.example/straße').build()).toMatchObject({
      href: 'https://xn--bcher-kva.example/stra%C3%9Fe',
      asciiHost: 'xn--bcher-kva.example',
    });
  });

  it('reads an IPv6 host with its brackets', () => {
    expect(parts('http://[::1]:3000/x').host).toBe('[::1]');
  });

  it('adds https when the scheme is missing, and says so', () => {
    const result = readUrl('example.com/page?x=1');
    expect(result).toMatchObject({ ok: true, assumedScheme: true });
    expect(result.ok && result.parts.protocol).toBe('https');
    expect(readUrl('localhost:3000/x')).toMatchObject({ ok: true, assumedScheme: true });
    expect(readUrl('https://example.com')).toMatchObject({ ok: true, assumedScheme: false });
  });

  it('reads addresses without a site, as an opaque path', () => {
    const p = parts('mailto:me@example.com?subject=Hi%20there');
    expect(p).toMatchObject({
      protocol: 'mailto',
      hasAuthority: false,
      opaquePath: 'me@example.com',
      host: '',
    });
    expect(p.params[0]?.value).toBe('Hi there');
    expect(href(p)).toBe('mailto:me@example.com?subject=Hi%20there');
    expect(readUrl('tel:+33123456789')).toMatchObject({ ok: true, assumedScheme: false });
  });

  it('reads a file address', () => {
    expect(href(parts('file:///C:/Users/me/a.txt'))).toBe('file:///C:/Users/me/a.txt');
  });

  it('trims the text', () => {
    expect(parts('  https://example.com/a \n').segments).toEqual(['a']);
  });

  it('says why it cannot read', () => {
    expect(readUrl('')).toEqual({ ok: false, reason: 'empty' });
    expect(readUrl('   ')).toEqual({ ok: false, reason: 'empty' });
    expect(readUrl('not a url at all')).toEqual({ ok: false, reason: 'invalid' });
    expect(readUrl('https://')).toEqual({ ok: false, reason: 'invalid' });
    expect(readUrl('https://exa mple.com')).toEqual({ ok: false, reason: 'invalid' });
    expect(readUrl('https://example.com:99999')).toEqual({ ok: false, reason: 'invalid' });
    expect(readUrl('/just/a/path')).toEqual({ ok: false, reason: 'invalid' });
    expect(readUrl('https://a.com\nhttps://b.com')).toEqual({ ok: false, reason: 'several' });
  });
});

describe('UrlParts.build', () => {
  it('rebuilds the address it read, untouched parameters as written', () => {
    const text = 'https://example.com/a/b?q=hello+world&flag&x=%7e#frag';
    expect(href(parts(text))).toBe(text);
  });

  it('follows an edit of every part', () => {
    const p = parts('https://example.com/a?x=1#top').with({
      protocol: 'http',
      username: 'me',
      host: 'other.org',
      port: '81',
      segments: ['b', 'c'],
      trailingSlash: true,
      params: [{ name: 'y', value: 'a b' }],
      fragment: 'end',
    });
    expect(href(p)).toBe('http://me@other.org:81/b/c/?y=a%20b#end');
  });

  it('writes a password only with a user name', () => {
    expect(href(parts('https://example.com/').with({ username: 'u', password: 'p' }))).toBe(
      'https://u:p@example.com/',
    );
    expect(href(parts('https://example.com/').with({ password: 'p' }))).toBe(
      'https://example.com/',
    );
  });

  it('writes a segment typed as text, with its slash and percent sign encoded', () => {
    expect(segmentOf('a/b%c')).toBe('a%2Fb%25c');
    expect(segmentText('a%2Fb%25c')).toBe('a/b%c');
    expect(segmentText('100%')).toBe('100%');
    const p = parts('https://example.com/').with({ segments: [segmentOf('my file ü')] });
    expect(href(p)).toBe('https://example.com/my%20file%20%C3%BC');
  });

  it('writes a query only when there are parameters', () => {
    expect(href(parts('https://example.com/?a=1').with({ params: [] }))).toBe(
      'https://example.com/',
    );
  });

  it('names what is wrong', () => {
    const base = parts('https://example.com/');
    expect(base.with({ host: '' }).build()).toEqual({ ok: false, reason: 'host' });
    expect(base.with({ host: 'a b.com' }).build()).toEqual({ ok: false, reason: 'host' });
    expect(base.with({ host: 'a<b.com' }).build()).toEqual({ ok: false, reason: 'host' });
    expect(parts('file:///a').with({ host: 'h', port: '80' }).build()).toEqual({
      ok: false,
      reason: 'invalid',
    });
    expect(base.with({ port: 'abc' }).build()).toEqual({ ok: false, reason: 'port' });
    expect(base.with({ port: '70000' }).build()).toEqual({ ok: false, reason: 'port' });
    expect(base.with({ protocol: '1x' }).build()).toEqual({ ok: false, reason: 'scheme' });
    expect(base.with({ protocol: '' }).build()).toEqual({ ok: false, reason: 'scheme' });
  });

  it('rebuilds an opaque address from its path', () => {
    const p = parts('mailto:a@b.co').with({ opaquePath: 'c@d.co' });
    expect(href(p)).toBe('mailto:c@d.co');
  });

  it('keeps unknown schemes with a site', () => {
    expect(href(parts('ftp://files.example.com/pub/a.zip'))).toBe(
      'ftp://files.example.com/pub/a.zip',
    );
    expect(href(parts('git://example.com/r.git'))).toBe('git://example.com/r.git');
  });
});
