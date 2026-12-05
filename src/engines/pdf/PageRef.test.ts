import { PageRef } from './PageRef';
import { Rotation } from './Rotation';

describe('PageRef', () => {
  it('points to a page of a source, upright by default', () => {
    const page = PageRef.of('a', 2);

    expect(page.sourceId).toBe('a');
    expect(page.pageIndex).toBe(2);
    expect(page.rotation.degrees).toBe(0);
  });

  it('returns a rotated copy and leaves the original unchanged', () => {
    const page = PageRef.of('a', 0);
    const turned = page.rotated(1);

    expect(turned.rotation.degrees).toBe(90);
    expect(page.rotation.degrees).toBe(0);
  });

  it('has a key that identifies the page whatever its rotation', () => {
    expect(PageRef.of('a', 3).key).toBe(PageRef.of('a', 3, Rotation.of(180)).key);
    expect(PageRef.of('a', 3).key).not.toBe(PageRef.of('b', 3).key);
  });

  it('tells apart two copies of the same page, which share their origin', () => {
    const page = PageRef.of('a', 3);
    const copy = page.withCopy(1);

    expect(copy.key).not.toBe(page.key);
    expect(copy.origin).toBe(page.origin);
    expect(copy.rotated(1).key).toBe(copy.key);
  });

  it('rejects a negative or fractional copy number', () => {
    expect(() => PageRef.of('a', 0).withCopy(-1)).toThrow(RangeError);
    expect(() => PageRef.of('a', 0).withCopy(0.5)).toThrow(RangeError);
  });

  it('rejects a negative or fractional page index', () => {
    expect(() => PageRef.of('a', -1)).toThrow(RangeError);
    expect(() => PageRef.of('a', 1.5)).toThrow(RangeError);
  });

  it('round-trips through plain data', () => {
    const page = PageRef.of('a', 4, Rotation.of(270));

    expect(PageRef.fromData(page.toData())).toEqual(page);
  });

  describe('blank page', () => {
    it('belongs to no file and says so', () => {
      const blank = PageRef.blank();

      expect(blank.isBlank).toBe(true);
      expect(PageRef.of('a', 0).isBlank).toBe(false);
      expect(blank.rotation.degrees).toBe(0);
    });

    it('keeps being blank once turned, copied or sent across the worker boundary', () => {
      const blank = PageRef.blank().rotated(1).withCopy(2);

      expect(blank.isBlank).toBe(true);
      expect(PageRef.fromData(blank.toData()).isBlank).toBe(true);
      expect(PageRef.fromData(blank.toData()).rotation.degrees).toBe(90);
    });

    it('gives each copy its own key', () => {
      expect(PageRef.blank().withCopy(1).key).not.toBe(PageRef.blank().key);
    });
  });
});
