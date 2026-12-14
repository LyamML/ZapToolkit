import { UrlWorkshopSession, type UrlWorkshopState } from './UrlWorkshopSession';

function read(state: UrlWorkshopState) {
  if (state.reading.status !== 'read') throw new Error(state.reading.status);
  return state.reading;
}

describe('UrlWorkshopSession, read and edit', () => {
  it('starts empty, in the mode it is given', () => {
    const session = new UrlWorkshopSession('clean');
    expect(session.getState().mode).toBe('clean');
    expect(new UrlWorkshopSession('parse').getState().reading).toEqual({ status: 'empty' });
  });

  it('breaks an address into parts as it is typed', () => {
    const session = new UrlWorkshopSession('parse');
    session.setAddress('https://example.com:8080/a/b?x=1#top');
    const { parts, built } = read(session.getState());
    expect(parts).toMatchObject({ host: 'example.com', port: '8080', segments: ['a', 'b'] });
    expect(built).toMatchObject({ ok: true, href: 'https://example.com:8080/a/b?x=1#top' });
  });

  it('says what it cannot read', () => {
    const session = new UrlWorkshopSession('parse');
    session.setAddress('what is this');
    expect(session.getState().reading).toEqual({ status: 'invalid', reason: 'invalid' });
    session.setAddress('https://a.com\nhttps://b.com');
    expect(session.getState().reading).toEqual({ status: 'invalid', reason: 'several' });
    session.setAddress('');
    expect(session.getState().reading.status).toBe('empty');
  });

  it('rebuilds the address, in its field, as a part is edited', () => {
    const session = new UrlWorkshopSession('parse');
    session.setAddress('https://example.com/a?x=1');
    session.setParts({ host: 'other.org', segments: ['z'] });
    expect(session.getState().address).toBe('https://other.org/z?x=1');
    session.setParts({
      params: [...read(session.getState()).parts.params, { name: 'n', value: 'a b' }],
    });
    expect(session.getState().address).toBe('https://other.org/z?x=1&n=a%20b');
  });

  it('keeps the last good address, and says what is wrong, while a part is invalid', () => {
    const session = new UrlWorkshopSession('parse');
    session.setAddress('https://example.com/');
    session.setParts({ port: '99999' });
    expect(session.getState().address).toBe('https://example.com/');
    expect(read(session.getState()).built).toEqual({ ok: false, reason: 'port' });
    session.setParts({ port: '8080' });
    expect(session.getState().address).toBe('https://example.com:8080/');
    expect(read(session.getState()).built.ok).toBe(true);
  });

  it('does nothing to parts when there is no address', () => {
    const session = new UrlWorkshopSession('parse');
    session.setParts({ host: 'x.org' });
    expect(session.getState().reading.status).toBe('empty');
    session.removeTracking();
    expect(session.getState().address).toBe('');
  });

  it('removes the tracking parameters from the address', () => {
    const session = new UrlWorkshopSession('parse');
    session.setAddress('https://example.com/?id=1&utm_source=a&fbclid=b#x');
    session.removeTracking();
    expect(session.getState().address).toBe('https://example.com/?id=1#x');
  });

  it('reads an address typed without its scheme, and says so', () => {
    const session = new UrlWorkshopSession('parse');
    session.setAddress('example.com/p');
    expect(read(session.getState()).assumedScheme).toBe(true);
    expect(read(session.getState()).built).toMatchObject({ href: 'https://example.com/p' });
  });

  it('loads an example, and clears', () => {
    const session = new UrlWorkshopSession('parse');
    session.loadExample();
    expect(session.getState().reading.status).toBe('read');
    session.clear();
    expect(session.getState().address).toBe('');
    expect(session.getState().reading.status).toBe('empty');
  });
});

describe('UrlWorkshopSession, query string', () => {
  it('reads a query string, with or without its question mark, or inside an address', () => {
    const session = new UrlWorkshopSession('query');
    session.setQuery('?a=1&b=two+words');
    expect(session.getState().queryParams.map((p) => p.value)).toEqual(['1', 'two words']);
    session.setQuery('https://example.com/p?c=3#x');
    expect(session.getState().queryParams.map((p) => p.name)).toEqual(['c']);
  });

  it('writes the query string again as the parameters change', () => {
    const session = new UrlWorkshopSession('query');
    session.setQuery('a=1');
    session.setParams([...session.getState().queryParams, { name: 'b c', value: 'd&e' }]);
    expect(session.getState().query).toBe('a=1&b%20c=d%26e');
    session.setParams([]);
    expect(session.getState().query).toBe('');
  });

  it('builds a query string from nothing', () => {
    const session = new UrlWorkshopSession('query');
    session.setParams([{ name: 'q', value: 'zap' }]);
    expect(session.getState().query).toBe('q=zap');
  });

  it('removes the tracking parameters', () => {
    const session = new UrlWorkshopSession('query');
    session.setQuery('a=1&utm_campaign=x&gclid=y');
    session.removeTracking();
    expect(session.getState().query).toBe('a=1');
  });
});

describe('UrlWorkshopSession, clean', () => {
  it('cleans each line as it is typed, with its own list of names', () => {
    const session = new UrlWorkshopSession('clean');
    session.setBatch('https://a.com/?utm_source=x&k=1\nhttps://b.com/');
    expect(session.getState().cleaned.rows.map((row) => row.kind)).toEqual([
      'cleaned',
      'unchanged',
    ]);
    expect(session.getState().cleaned.text).toBe('https://a.com/?k=1\nhttps://b.com/');
    expect(session.getState().cleaned.removedCount).toBe(1);
    session.setExtraNames('k');
    expect(session.getState().cleaned.text).toBe('https://a.com/\nhttps://b.com/');
    expect(session.getState().cleaned.removedCount).toBe(2);
  });

  it('counts nothing for no address', () => {
    const session = new UrlWorkshopSession('clean');
    expect(session.getState().cleaned).toEqual({ rows: [], text: '', removedCount: 0 });
  });
});

describe('UrlWorkshopSession, UTM', () => {
  it('builds the address with its fields', () => {
    const session = new UrlWorkshopSession('utm');
    expect(session.getState().utmResult).toEqual({ kind: 'empty' });
    session.setUtmAddress('https://example.com/');
    session.setUtmField('source', 'news');
    session.setUtmField('medium', 'email');
    expect(session.getState().utmResult).toMatchObject({
      kind: 'ok',
      href: 'https://example.com/?utm_source=news&utm_medium=email',
    });
  });

  it('loads an example and clears the fields too', () => {
    const session = new UrlWorkshopSession('utm');
    session.loadExample();
    expect(session.getState().utmResult.kind).toBe('ok');
    session.clear();
    expect(session.getState().utm.source).toBe('');
    expect(session.getState().utmResult.kind).toBe('empty');
  });
});

describe('UrlWorkshopSession, GitHub', () => {
  it('reads a GitHub address', () => {
    const session = new UrlWorkshopSession('github');
    expect(session.getState().githubResult).toEqual({ ok: false, reason: 'empty' });
    session.setGithub('https://github.com/o/r/blob/main/a.ts#L3');
    const result = session.getState().githubResult;
    expect(result.ok && result.info).toMatchObject({ owner: 'o', repo: 'r', kind: 'blob' });
  });
});

describe('UrlWorkshopSession, modes', () => {
  it('keeps what was typed in each mode when the mode changes', () => {
    const session = new UrlWorkshopSession('parse');
    session.setAddress('https://example.com/');
    session.setMode('clean');
    session.setBatch('https://a.com/?gclid=1');
    session.setMode('parse');
    expect(session.getState().address).toBe('https://example.com/');
    session.setMode('clean');
    expect(session.getState().batch).toBe('https://a.com/?gclid=1');
  });

  it('tells its listeners of a change, until they leave', () => {
    const session = new UrlWorkshopSession('parse');
    const listener = vi.fn();
    const stop = session.subscribe(listener);
    session.setAddress('https://a.com');
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    session.setAddress('https://b.com');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
