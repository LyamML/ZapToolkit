import { decodePercent, encodePercent, parseQuery, stringifyQuery, textOfParam } from './Query';

describe('decodePercent', () => {
  it('decodes percent codes as UTF-8', () => {
    expect(decodePercent('caf%C3%A9%20noir')).toBe('café noir');
    expect(decodePercent('%E2%9C%93')).toBe('✓');
  });

  it('keeps what is not a valid code, and decodes around it', () => {
    expect(decodePercent('100%')).toBe('100%');
    expect(decodePercent('50%zz%20off')).toBe('50%zz off');
    expect(decodePercent('%E2%9C')).toBe('%E2%9C');
  });
});

describe('encodePercent', () => {
  it('writes everything but unreserved characters as codes, a space as %20', () => {
    expect(encodePercent('a b&c=d')).toBe('a%20b%26c%3Dd');
    expect(encodePercent('café')).toBe('caf%C3%A9');
    expect(encodePercent('a-b_c.d~e')).toBe('a-b_c.d~e');
  });

  it('writes the characters encodeURIComponent leaves too', () => {
    expect(encodePercent("!'()*")).toBe('%21%27%28%29%2A');
  });
});

describe('parseQuery', () => {
  it('reads names and values, decoded, + as a space', () => {
    expect(parseQuery('?q=hello+world&lang=fr')).toMatchObject([
      { name: 'q', value: 'hello world' },
      { name: 'lang', value: 'fr' },
    ]);
  });

  it('accepts a query without the question mark', () => {
    expect(parseQuery('a=1&b=2').map((p) => p.name)).toEqual(['a', 'b']);
  });

  it('keeps duplicates and their order', () => {
    expect(parseQuery('tag=a&tag=b&x=1&tag=c').map((p) => p.value)).toEqual(['a', 'b', '1', 'c']);
  });

  it('reads a name with no value, an empty value, and an equal sign inside a value', () => {
    expect(parseQuery('flag&empty=&eq=a=b')).toMatchObject([
      { name: 'flag', value: '' },
      { name: 'empty', value: '' },
      { name: 'eq', value: 'a=b' },
    ]);
  });

  it('skips empty pairs and gives nothing for an empty query', () => {
    expect(parseQuery('a=1&&b=2&')).toHaveLength(2);
    expect(parseQuery('')).toEqual([]);
    expect(parseQuery('?')).toEqual([]);
  });

  it('decodes names too', () => {
    expect(parseQuery('a%20b=c')[0]?.name).toBe('a b');
  });
});

describe('stringifyQuery', () => {
  it('writes untouched parameters exactly as they were read', () => {
    const text = 'q=hello+world&flag&e=%7e&x=a=b';
    expect(stringifyQuery(parseQuery(text))).toBe(text);
  });

  it('encodes an edited parameter', () => {
    const [first] = parseQuery('q=old');
    expect(first).toBeDefined();
    expect(stringifyQuery([{ name: 'q', value: 'new value&more' }])).toBe('q=new%20value%26more');
    expect(stringifyQuery([{ name: 'k y', value: '' }])).toBe('k%20y=');
  });

  it('leaves out a row nothing was typed in', () => {
    expect(
      stringifyQuery([
        { name: '', value: '' },
        { name: 'a', value: '1' },
      ]),
    ).toBe('a=1');
    expect(stringifyQuery([{ name: '', value: 'x' }])).toBe('=x');
  });

  it('writes nothing for no parameter', () => {
    expect(stringifyQuery([])).toBe('');
  });
});

describe('textOfParam', () => {
  it('is the form a parameter is written in', () => {
    expect(textOfParam({ name: 'a', value: 'b c' })).toBe('a=b%20c');
    expect(textOfParam(parseQuery('a=b+c')[0] ?? { name: '', value: '' })).toBe('a=b+c');
  });
});
