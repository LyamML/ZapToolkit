import { afterEach, describe, expect, it } from 'vitest';

import {
  converterHandoff,
  dataHandoff,
  TextHandoff,
  workshopHandoff,
  type HandoffStorage,
} from './TextHandoff';

describe('TextHandoff', () => {
  afterEach(() => {
    window.sessionStorage.clear();
  });

  it('gives the text offered once, then erases it', () => {
    converterHandoff.offer('{"a": 1}');
    expect(window.sessionStorage.getItem('zap.converter.source')).toBe('{"a": 1}');
    expect(converterHandoff.take()).toBe('{"a": 1}');
    expect(window.sessionStorage.getItem('zap.converter.source')).toBeNull();
    expect(converterHandoff.take()).toBeUndefined();
  });

  it('keeps the three hand-offs apart (data formats, workshop, converter)', () => {
    dataHandoff.offer('a');
    workshopHandoff.offer('b');
    converterHandoff.offer('c');
    expect(dataHandoff.take()).toBe('a');
    expect(workshopHandoff.take()).toBe('b');
    expect(converterHandoff.take()).toBe('c');
  });

  it('gives nothing without a storage, or when the storage refuses', () => {
    const none = new TextHandoff('k', () => undefined);
    none.offer('x');
    expect(none.take()).toBeUndefined();
    const refusing: HandoffStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => undefined,
    };
    const broken = new TextHandoff('k', () => refusing);
    expect(() => {
      broken.offer('x');
    }).not.toThrow();
    expect(broken.take()).toBeUndefined();
  });
});
