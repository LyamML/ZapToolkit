import { ImageError } from './ImageError';
import { ImageInspector, type InspectedSource } from './ImageInspector';
import { ImageLimits } from './ImageLimits';
import { jpegHeader } from './testing';

function source(name: string, bytes: Uint8Array, size = bytes.length): InspectedSource {
  return {
    name,
    size,
    slice: (start, end) => ({
      arrayBuffer: () => Promise.resolve(bytes.slice(start, end).buffer),
    }),
  };
}

const text = (value: string): Uint8Array => new TextEncoder().encode(value);

async function codeOf(work: Promise<unknown>): Promise<string | undefined> {
  try {
    await work;
  } catch (error) {
    return error instanceof ImageError ? `${error.code}:${String(error.fileName)}` : 'other';
  }
  return undefined;
}

describe('ImageInspector', () => {
  const inspector = new ImageInspector(ImageLimits.standard());

  it('accepts a JPEG by its content, even named .png (E8)', async () => {
    expect(await inspector.inspect(source('photo.png', jpegHeader(4032, 3024)))).toEqual({
      format: 'jpeg',
      size: { width: 4032, height: 3024 },
    });
  });

  it('accepts an SVG with its declared size (A6)', async () => {
    expect(
      await inspector.inspect(source('logo.svg', text('<svg width="64" height="32"/>'))),
    ).toEqual({ format: 'svg', size: { width: 64, height: 32 } });
  });

  it.each([
    ['a file over 50 MB', source('big.jpg', jpegHeader(10, 10), 60 * 1024 * 1024), 'too-heavy'],
    [
      'a bomb of 50 000 × 50 000 px',
      source('bomb.jpg', jpegHeader(50_000, 50_000)),
      'too-many-pixels',
    ],
    [
      'a JPEG without a frame',
      source('cut.jpg', Uint8Array.from([0xff, 0xd8, 0xff])),
      'unreadable',
    ],
    ['a PDF', source('a.pdf', text('%PDF-1.7')), 'not-an-image'],
    [
      'a HEIC photo',
      source('IMG_2041.heic', Uint8Array.from([0, 0, 0, 16, ...text('ftypheic'), 0, 0, 0, 0])),
      'heic',
    ],
    [
      'an SVG with entities',
      source('lol.svg', text('<svg><!ENTITY a "a"></svg>')),
      'svg-unreadable',
    ],
  ])('refuses %s, naming the file', async (_, file, code) => {
    expect(await codeOf(inspector.inspect(file))).toBe(`${code}:${file.name}`);
  });

  it('refuses an SVG over 2 MB without reading it all (E7)', async () => {
    const svg = source('huge.svg', text('<svg></svg>'), 3 * 1024 * 1024);

    expect(await codeOf(inspector.inspect(svg))).toBe('svg-unreadable:huge.svg');
  });
});
