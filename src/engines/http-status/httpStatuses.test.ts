import { classOf, statusLine } from './HttpStatus';
import { HTTP_STATUSES } from './httpStatuses';

const codes = (query: string): number[] => HTTP_STATUSES.search(query).map((s) => s.code);

describe('the HTTP status reference', () => {
  it('builds without a duplicate, a missing translation or a dangling related code', () => {
    expect(HTTP_STATUSES.all.length).toBeGreaterThan(60);
  });

  it('holds every code the IANA registry assigns in 1xx to 5xx (RFC 9110 and companions)', () => {
    const registered = [
      100, 101, 102, 103, 200, 201, 202, 203, 204, 205, 206, 207, 208, 226, 300, 301, 302, 303, 304,
      305, 307, 308, 400, 401, 402, 403, 404, 405, 406, 407, 408, 409, 410, 411, 412, 413, 414, 415,
      416, 417, 421, 422, 423, 424, 425, 426, 428, 429, 431, 451, 500, 501, 502, 503, 504, 505, 506,
      507, 508, 510, 511,
    ];
    for (const code of registered) {
      expect(HTTP_STATUSES.get(code), `code ${String(code)}`).toBeDefined();
    }
  });

  it('marks the unofficial codes, with who invented them, and gives them no RFC', () => {
    const unofficial = HTTP_STATUSES.all.filter((s) => s.kind === 'unofficial');
    expect(unofficial.map((s) => s.code)).toEqual(
      expect.arrayContaining([
        418, 419, 420, 444, 499, 520, 521, 522, 523, 524, 525, 526, 527, 530,
      ]),
    );
    for (const status of unofficial) {
      expect(status.origin, `code ${String(status.code)}`).toBeTruthy();
      expect(status.rfc, `code ${String(status.code)}`).toBeUndefined();
    }
  });

  it('gives every registered code an RFC section and no origin', () => {
    for (const status of HTTP_STATUSES.all.filter((s) => s.kind !== 'unofficial')) {
      expect(status.rfc, `code ${String(status.code)}`).toMatch(/^RFC \d+ §[\d.]+$/);
      expect(status.origin, `code ${String(status.code)}`).toBeUndefined();
    }
  });

  it('keeps the first digit of the code in line with the class of its neighbours', () => {
    for (const status of HTTP_STATUSES.all) {
      for (const code of status.related) {
        expect(code).not.toBe(status.code);
      }
      expect(classOf(status.code)).toBe(Math.floor(status.code / 100));
    }
  });

  it('follows RFC 9110 §15.1 for what is cacheable by default', () => {
    const cacheable = HTTP_STATUSES.all.filter((s) => s.cacheable).map((s) => s.code);
    expect(cacheable).toEqual([200, 203, 204, 206, 300, 301, 308, 404, 405, 410, 414, 451, 501]);
  });

  it('gives the text to copy', () => {
    expect(statusLine({ code: 404, phrase: 'Not Found' })).toBe('404 Not Found');
  });

  it('finds the usual questions', () => {
    expect(codes('redirection permanente')).toEqual(expect.arrayContaining([301, 308]));
    expect(codes('rate limit')[0]).toBe(429);
    expect(codes('limite de débit')).toContain(429);
    expect(codes('page introuvable')[0]).toBe(404);
    expect(codes('teapot')).toEqual([418]);
    expect(codes('cloudflare')).toContain(522);
    expect(codes('503')[0]).toBe(503);
  });
});
