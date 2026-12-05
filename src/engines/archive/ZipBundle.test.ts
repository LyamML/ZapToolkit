// @vitest-environment node
import { unzipSync } from 'fflate';

import { ZipBundle } from './ZipBundle';

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

describe('ZipBundle', () => {
  it('packs files into a ZIP that can be read back', () => {
    const zip = new ZipBundle().pack([
      { name: 'a.pdf', bytes: bytes('first') },
      { name: 'b.pdf', bytes: bytes('second') },
    ]);

    const files = unzipSync(zip);

    expect(Object.keys(files)).toEqual(['a.pdf', 'b.pdf']);
    expect(new TextDecoder().decode(files['b.pdf'])).toBe('second');
  });

  it('renames duplicates instead of overwriting them', () => {
    const zip = new ZipBundle().pack([
      { name: 'a.pdf', bytes: bytes('1') },
      { name: 'a.pdf', bytes: bytes('2') },
      { name: 'noext', bytes: bytes('3') },
      { name: 'noext', bytes: bytes('4') },
    ]);

    expect(Object.keys(unzipSync(zip))).toEqual(['a.pdf', 'a (2).pdf', 'noext', 'noext (2)']);
  });

  it('sees names that differ only by case as duplicates', () => {
    const zip = new ZipBundle().pack([
      { name: 'Photo.png', bytes: bytes('1') },
      { name: 'photo.png', bytes: bytes('2') },
      { name: 'PHOTO.PNG', bytes: bytes('3') },
    ]);

    expect(Object.keys(unzipSync(zip))).toEqual(['Photo.png', 'photo (2).png', 'PHOTO (3).PNG']);
  });

  it('refuses an empty list', () => {
    expect(() => new ZipBundle().pack([])).toThrow(RangeError);
  });
});
