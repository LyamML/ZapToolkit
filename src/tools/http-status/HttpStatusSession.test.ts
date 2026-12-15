import { HTTP_STATUSES } from '../../engines/http-status/httpStatuses';
import { HttpStatusSession } from './HttpStatusSession';

const codes = (session: HttpStatusSession): number[] =>
  session.getState().results.map((status) => status.code);

describe('HttpStatusSession', () => {
  it('starts with every code, none open', () => {
    const session = new HttpStatusSession(HTTP_STATUSES);
    expect(codes(session)).toEqual(HTTP_STATUSES.all.map((status) => status.code));
    expect(session.getState().selected).toBeUndefined();
  });

  it('opens the code of the address it is given', () => {
    expect(new HttpStatusSession(HTTP_STATUSES, 404).getState().selected).toBe(404);
  });

  it('narrows the results as the query is typed', () => {
    const session = new HttpStatusSession(HTTP_STATUSES);
    session.setQuery('rate limit');
    expect(codes(session)[0]).toBe(429);
    session.setQuery('');
    expect(codes(session)).toHaveLength(HTTP_STATUSES.all.length);
  });

  it('filters by class, with or without a query', () => {
    const session = new HttpStatusSession(HTTP_STATUSES);
    session.setClass(3);
    expect(codes(session).every((code) => code >= 300 && code < 400)).toBe(true);
    session.setQuery('permanent');
    expect(codes(session)).toEqual(expect.arrayContaining([301, 308]));
    expect(codes(session)).not.toContain(404);
    session.setClass(undefined);
    expect(codes(session)).not.toHaveLength(0);
  });

  it('opens and closes a code without touching the results', () => {
    const session = new HttpStatusSession(HTTP_STATUSES);
    session.setQuery('gone');
    const before = session.getState().results;
    session.select(410);
    expect(session.getState().selected).toBe(410);
    expect(session.getState().results).toBe(before);
    session.select(undefined);
    expect(session.getState().selected).toBeUndefined();
  });

  it('tells its listeners of a change, once, and not of an unchanged selection', () => {
    const session = new HttpStatusSession(HTTP_STATUSES);
    const listener = vi.fn();
    const stop = session.subscribe(listener);
    session.select(404);
    session.select(404);
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    session.setQuery('x');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
