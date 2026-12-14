import { describe, expect, it } from 'vitest';

import { UniqueNames } from './UniqueNames';
import { timeLimit } from '../../../test-timing';

describe('UniqueNames', () => {
  it('numbers a name given again, and keeps apart names cut at 64 characters', () => {
    const names = new UniqueNames();
    expect([
      names.give('Item'),
      names.give('Item'),
      names.give('Item2'),
      names.give('Item'),
    ]).toEqual(['Item', 'Item2', 'Item22', 'Item3']);
    const long = 'A'.repeat(70);
    const first = names.give(`${long}One`);
    const second = names.give(`${long}Two`);
    expect(first).toHaveLength(64);
    expect(second).toHaveLength(64);
    expect(second).not.toBe(first);
    expect(names.has(first)).toBe(true);
  });

  it('gives 20,000 times the same name in linear time', () => {
    const names = new UniqueNames();
    const started = performance.now();
    const given = new Set(Array.from({ length: 20_000 }, () => names.give('Item')));
    expect(given.size).toBe(20_000);
    expect(performance.now() - started).toBeLessThan(timeLimit(100));
  });
});
