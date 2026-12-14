import { buildUtm, EMPTY_UTM, type UtmFields } from './UtmBuilder';

function fields(patch: Partial<UtmFields>): UtmFields {
  return { ...EMPTY_UTM, ...patch };
}

describe('buildUtm', () => {
  it('adds the filled fields as utm_ parameters, in the usual order', () => {
    const result = buildUtm(
      'https://example.com/landing',
      fields({
        campaign: 'spring',
        source: 'newsletter',
        medium: 'email',
        content: 'hero',
        term: 'shoes',
      }),
    );
    expect(result).toMatchObject({
      kind: 'ok',
      href: 'https://example.com/landing?utm_source=newsletter&utm_medium=email&utm_campaign=spring&utm_term=shoes&utm_content=hero',
      missing: [],
    });
  });

  it('skips the empty fields, and trims the others', () => {
    expect(
      buildUtm('https://example.com/', fields({ source: '  news ', medium: 'email', term: '  ' })),
    ).toMatchObject({
      href: 'https://example.com/?utm_source=news&utm_medium=email',
      missing: ['campaign'],
    });
  });

  it('keeps the parameters and the fragment of the address', () => {
    expect(
      buildUtm(
        'https://example.com/p?id=7#reviews',
        fields({ source: 'a', medium: 'b', campaign: 'c' }),
      ),
    ).toMatchObject({
      href: 'https://example.com/p?id=7&utm_source=a&utm_medium=b&utm_campaign=c#reviews',
    });
  });

  it('replaces the utm_ parameters the address already has', () => {
    const result = buildUtm(
      'https://example.com/?utm_source=old&id=1&UTM_MEDIUM=old',
      fields({ source: 'new', medium: 'email', campaign: 'c' }),
    );
    expect(result).toMatchObject({
      href: 'https://example.com/?id=1&utm_source=new&utm_medium=email&utm_campaign=c',
      replaced: ['utm_source', 'UTM_MEDIUM'],
    });
  });

  it('encodes spaces and symbols in the values', () => {
    expect(
      buildUtm(
        'https://example.com/',
        fields({ source: 'a', medium: 'b', campaign: 'summer sale & more' }),
      ),
    ).toMatchObject({
      href: expect.stringContaining('utm_campaign=summer%20sale%20%26%20more') as string,
    });
  });

  it('warns about what makes a campaign counted twice', () => {
    const result = buildUtm(
      'https://example.com/',
      fields({ source: 'Newsletter', medium: 'email', campaign: 'spring sale' }),
    );
    expect(result.kind === 'ok' && result.notes).toEqual([
      { field: 'source', note: 'uppercase' },
      { field: 'campaign', note: 'spaces' },
    ]);
  });

  it('adds https to an address without a scheme', () => {
    expect(buildUtm('example.com/x', fields({ source: 'a' }))).toMatchObject({
      kind: 'ok',
      href: 'https://example.com/x?utm_source=a',
      assumedScheme: true,
    });
  });

  it('says what is wrong with the address', () => {
    expect(buildUtm('', fields({ source: 'a' }))).toEqual({ kind: 'empty' });
    expect(buildUtm('not an address', fields({ source: 'a' }))).toEqual({
      kind: 'invalid',
      reason: 'invalid',
    });
    expect(buildUtm('mailto:me@example.com', fields({ source: 'a' }))).toEqual({
      kind: 'invalid',
      reason: 'not-web',
    });
    expect(buildUtm('https://a.com\nhttps://b.com', fields({}))).toEqual({
      kind: 'invalid',
      reason: 'several',
    });
  });

  it('gives the address back when nothing is filled', () => {
    expect(buildUtm('https://example.com/?a=1', EMPTY_UTM)).toMatchObject({
      kind: 'ok',
      href: 'https://example.com/?a=1',
      missing: ['source', 'medium', 'campaign'],
    });
  });
});
