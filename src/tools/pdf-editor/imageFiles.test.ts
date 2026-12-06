import { forgedJpeg, forgedPng, forgedWebp } from '../../engines/image/forgedFiles';
import { checkImageBytes, ImageFileError, readImageFile, type PngEncoder } from './imageFiles';

function fileOf(bytes: Uint8Array, name = 'image.png'): File {
  return new File([bytes.slice()], name);
}

/** A PNG whose header claims the given size. */
function pngSized(width: number, height: number): Uint8Array {
  const png = forgedPng([]).slice();
  const view = new DataView(png.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return png;
}

const neverDecodes: PngEncoder = () => Promise.reject(new Error('must not decode'));

async function refusal(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return 'accepted';
  } catch (error) {
    return error instanceof ImageFileError ? error.reason : 'other';
  }
}

describe('readImageFile (A6, E10)', () => {
  it('takes a PNG or a JPEG as it is, its type read from the bytes', async () => {
    const png = await readImageFile(fileOf(forgedPng([]), 'photo.jpg'), neverDecodes);
    expect(png).toMatchObject({ format: 'png', width: 2, height: 3 });
    const jpeg = await readImageFile(fileOf(forgedJpeg(), 'x.png'), neverDecodes);
    expect(jpeg.format).toBe('jpeg');
  });

  it('turns a WebP into PNG', async () => {
    const toPng = vi.fn<PngEncoder>(() =>
      Promise.resolve({ bytes: forgedPng([]), size: { width: 2, height: 3 } }),
    );
    const image = await readImageFile(fileOf(forgedWebp(false), 'a.webp'), toPng);
    expect(image.format).toBe('png');
    expect(toPng).toHaveBeenCalledTimes(1);
  });

  it('refuses before decoding: not an image, too big, too many pixels', async () => {
    expect(
      await refusal(readImageFile(fileOf(new TextEncoder().encode('<svg/>')), neverDecodes)),
    ).toBe('not-an-image');
    expect(await refusal(readImageFile(fileOf(forgedPng([])), neverDecodes, 10))).toBe('too-large');
    expect(await refusal(readImageFile(fileOf(pngSized(10_000, 10_000)), neverDecodes))).toBe(
      'too-many-pixels',
    );
    expect(() => checkImageBytes(pngSized(0, 5))).toThrow(ImageFileError);
  });
});
