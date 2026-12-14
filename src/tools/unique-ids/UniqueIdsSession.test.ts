import { CryptoRandomSource } from '../../engines/random/CryptoRandomSource';
import { RandomError } from '../../engines/random/RandomError';
import { kindOf, pathOf, UNIQUE_IDS_ALIASES } from './aliases';
import {
  clampInteger,
  UniqueIdsSession,
  type IdKind,
  type UniqueIdsDeps,
} from './UniqueIdsSession';

const NOW = Date.UTC(2026, 11, 14, 9, 30);

function session(kind: IdKind = 'uuid-v4', deps: Partial<UniqueIdsDeps> = {}): UniqueIdsSession {
  return new UniqueIdsSession(
    { createSource: () => CryptoRandomSource.fromGlobal(), now: () => NOW, ...deps },
    kind,
  );
}

function values(of: UniqueIdsSession): readonly string[] {
  const { result } = of.getState();
  if (result.status !== 'ready') throw new Error(result.status);
  return result.values;
}

describe('UniqueIdsSession', () => {
  it('draws one UUID v4 on arrival, with its bits and its safe count', () => {
    const ids = session();
    expect(values(ids)).toHaveLength(1);
    expect(values(ids)[0]).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    const { result, draw } = ids.getState();
    expect(draw).toBe(1);
    expect(result).toMatchObject({ status: 'ready', bits: 122, time: undefined });
    if (result.status === 'ready') expect(result.safeCount).toBeGreaterThan(1e17);
  });

  it('writes UUIDs in capitals, without hyphens, in braces', () => {
    const ids = session();
    ids.updateUuid({ uppercase: true, hyphens: false, braces: true });
    expect(values(ids)[0]).toMatch(/^\{[0-9A-F]{32}\}$/);
  });

  it('reads the time back from a UUID v7 and a ULID', () => {
    const ids = session('uuid-v7');
    expect(values(ids)[0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
    expect(ids.getState().result).toMatchObject({ bits: 74, time: NOW });
    ids.setKind('ulid');
    expect(values(ids)[0]).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(ids.getState().result).toMatchObject({ bits: 80, time: NOW });
    ids.updateUlid({ lowercase: true });
    expect(values(ids)[0]).toMatch(/^[0-9a-hjkmnp-tv-z]{26}$/);
    expect(ids.getState().result).toMatchObject({ time: NOW });
  });

  it('keeps v7 and ULID sorted from one draw to the next, in the same millisecond', () => {
    const ids = session('uuid-v7');
    ids.setCount(20);
    const first = values(ids);
    ids.regenerate();
    const all = [...first, ...values(ids)];
    expect([...all].sort()).toEqual(all);
  });

  it('draws as many as asked, between 1 and 1000', () => {
    const ids = session('nanoid');
    ids.setCount(1000);
    expect(new Set(values(ids)).size).toBe(1000);
    ids.setCount(5000);
    expect(ids.getState().count).toBe(1000);
    ids.setCount(0);
    expect(ids.getState().count).toBe(1);
    ids.setCount(Number.NaN);
    expect(ids.getState().count).toBe(1);
  });

  it('makes Nano IDs of the length and characters chosen', () => {
    const ids = session('nanoid');
    expect(values(ids)[0]).toMatch(/^[\w-]{21}$/);
    ids.updateNanoId({ length: 8, alphabet: 'numbers' });
    expect(values(ids)[0]).toMatch(/^\d{8}$/);
    ids.updateNanoId({ length: 500 });
    expect(ids.getState().nanoid.length).toBe(128);
    ids.updateNanoId({ alphabet: 'custom', custom: 'ab' });
    expect(values(ids)[0]).toMatch(/^[ab]{128}$/);
    expect(ids.getState().result).toMatchObject({ bits: 128 });
  });

  it('says why a custom alphabet of one character cannot work, and keeps the settings', () => {
    const ids = session('nanoid');
    ids.updateNanoId({ alphabet: 'custom', custom: 'zzz' });
    expect(ids.getState().result).toEqual({ status: 'invalid', issues: ['alphabet-too-small'] });
    ids.setKind('uuid-v4');
    expect(values(ids)).toHaveLength(1);
    ids.setKind('nanoid');
    expect(ids.getState().result.status).toBe('invalid');
  });

  it('tells when the browser has no safe randomness', () => {
    const ids = session('uuid-v4', {
      createSource: () => {
        throw new RandomError('no-crypto', 'none');
      },
    });
    expect(ids.getState().result).toEqual({ status: 'error', error: 'no-crypto' });
  });

  it('lets other errors through', () => {
    expect(() =>
      session('uuid-v4', {
        createSource: () => {
          throw new Error('boom');
        },
      }),
    ).toThrow('boom');
  });

  it('tells its listeners about each change, until they leave', () => {
    const ids = session();
    const listener = vi.fn();
    const leave = ids.subscribe(listener);
    ids.regenerate();
    expect(listener).toHaveBeenCalledTimes(1);
    ids.setKind('uuid-v4'); // the same kind: nothing to do
    expect(listener).toHaveBeenCalledTimes(1);
    leave();
    ids.regenerate();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('unique ID aliases', () => {
  it('gives each kind its own address under /developer/unique-ids', () => {
    expect(UNIQUE_IDS_ALIASES.map((alias) => alias.path)).toEqual([
      '/developer/unique-ids',
      '/developer/unique-ids/uuid-v7',
      '/developer/unique-ids/ulid',
      '/developer/unique-ids/nanoid',
    ]);
    for (const alias of UNIQUE_IDS_ALIASES) {
      expect(pathOf(kindOf(alias.preset))).toBe(alias.path);
    }
  });

  it('fails loudly on an unknown preset', () => {
    expect(() => kindOf('uuid-v1')).toThrow(RangeError);
  });
});

describe('clampInteger', () => {
  it('rounds and bounds', () => {
    expect(clampInteger(2.6, { min: 1, max: 5 })).toBe(3);
    expect(clampInteger(Infinity, { min: 1, max: 5 })).toBe(1);
  });
});
