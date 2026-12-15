import type { HttpStatus } from './HttpStatus';
import { StatusCatalog } from './StatusCatalog';

function status(code: number, overrides: Partial<HttpStatus> = {}): HttpStatus {
  return {
    code,
    phrase: `Phrase ${String(code)}`,
    kind: 'standard',
    rfc: 'RFC 9110 §15',
    cacheable: false,
    summary: { en: `summary en ${String(code)}`, fr: `résumé fr ${String(code)}` },
    whenToUse: { en: `use en ${String(code)}`, fr: `usage fr ${String(code)}` },
    related: [],
    keywords: { en: [], fr: [] },
    ...overrides,
  };
}

const NOT_FOUND = status(404, {
  phrase: 'Not Found',
  keywords: { en: ['missing page'], fr: ['page introuvable', 'inexistante'] },
});
const GONE = status(410, { phrase: 'Gone', related: [404] });
const TOO_MANY = status(429, {
  phrase: 'Too Many Requests',
  keywords: { en: ['rate limit', 'throttling'], fr: ['limite de débit'] },
});
const MOVED = status(301, {
  phrase: 'Moved Permanently',
  keywords: { en: ['permanent redirect'], fr: ['redirection permanente'] },
});
const TEAPOT = status(418, { phrase: "I'm a teapot", kind: 'unofficial', origin: 'RFC 2324' });

const catalog = new StatusCatalog([TEAPOT, TOO_MANY, NOT_FOUND, MOVED, GONE]);

describe('StatusCatalog', () => {
  it('lists every code in ascending order', () => {
    expect(catalog.all.map((s) => s.code)).toEqual([301, 404, 410, 418, 429]);
  });

  it('finds a status by its code', () => {
    expect(catalog.get(404)).toBe(NOT_FOUND);
    expect(catalog.get(999)).toBeUndefined();
  });

  it('refuses a duplicate code, a missing translation or an unknown related code', () => {
    expect(() => new StatusCatalog([NOT_FOUND, NOT_FOUND])).toThrow(/duplicate/i);
    expect(() => new StatusCatalog([status(404, { summary: { en: 'x', fr: ' ' } })])).toThrow(
      /404.*summary/,
    );
    expect(() => new StatusCatalog([status(404, { related: [999] })])).toThrow(/999/);
  });

  it('refuses a code outside 100-599', () => {
    expect(() => new StatusCatalog([status(99)])).toThrow(/range/);
  });

  describe('search', () => {
    const codes = (query: string, ...rest: [Parameters<StatusCatalog['search']>[1]?]): number[] =>
      catalog.search(query, ...rest).map((s) => s.code);

    it('returns everything for an empty query, narrowed by class', () => {
      expect(codes('  ')).toEqual([301, 404, 410, 418, 429]);
      expect(codes('', { cls: 4 })).toEqual([404, 410, 418, 429]);
    });

    it('finds an exact code first, then the codes that start with the digits', () => {
      expect(codes('404')).toEqual([404]);
      expect(codes('4')).toEqual([404, 410, 418, 429]);
      expect(codes('41')).toEqual([410, 418]);
    });

    it('reads "4xx" as a class', () => {
      expect(codes('3xx')).toEqual([301]);
      expect(codes('4XX')).toEqual([404, 410, 418, 429]);
    });

    it('finds by reason phrase, ignoring case', () => {
      expect(codes('not found')).toEqual([404]);
      expect(codes('TEAPOT')).toEqual([418]);
    });

    it('finds by keyword in either language, ignoring accents', () => {
      expect(codes('rate limit')).toEqual([429]);
      expect(codes('limite de debit')).toEqual([429]);
      expect(codes('redirection permanente')).toEqual([301]);
      expect(codes('page introuvable')).toEqual([404]);
    });

    it('finds by a word of the explanations', () => {
      expect(codes('résumé fr 410')).toEqual([410]);
      expect(codes('use en')).toEqual([301, 404, 410, 429, 418]);
    });

    it('needs every word to match', () => {
      expect(codes('not teapot')).toEqual([]);
    });

    it('ranks a phrase hit above a text hit', () => {
      const ranked = new StatusCatalog([
        status(200, { phrase: 'OK', summary: { en: 'the gone request', fr: 'x' } }),
        { ...GONE, related: [] },
      ]);
      expect(ranked.search('gone').map((s) => s.code)).toEqual([410, 200]);
    });

    it('combines a query and a class', () => {
      expect(codes('page', { cls: 3 })).toEqual([]);
      expect(codes('redirection', { cls: 3 })).toEqual([301]);
    });
  });
});

describe('StatusCatalog ranking of unofficial codes', () => {
  const twin = (code: number, kind: HttpStatus['kind']): HttpStatus =>
    status(code, {
      kind,
      ...(kind === 'unofficial' ? { origin: 'nginx' } : {}),
      keywords: { en: ['throttle'], fr: [] },
    });

  it('puts a registered code before an unofficial one for the same words', () => {
    const ranked = new StatusCatalog([twin(420, 'unofficial'), twin(429, 'standard')]);
    expect(ranked.search('throttle').map((s) => s.code)).toEqual([429, 420]);
  });
});
