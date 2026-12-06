import { ImageSignature, type ImageSize } from '../../engines/image/ImageSignature';

/** An image ready to go into the PDF: PNG or JPEG bytes (pdf-lib embeds nothing else). */
export interface PlacedImageFile {
  readonly name: string;
  readonly format: 'png' | 'jpeg';
  readonly bytes: Uint8Array;
  readonly width: number;
  readonly height: number;
}

export type ImageRefusal = 'not-an-image' | 'too-large' | 'too-many-pixels';

export class ImageFileError extends Error {
  constructor(readonly reason: ImageRefusal) {
    super(`Image refused: ${reason}`);
  }
}

/** Spec § 5: 20 MB and 50 Mpx for an image, 5 MB for an imported signature. */
export const IMAGE_LIMITS = {
  bytes: 20 * 1024 * 1024,
  pixels: 50_000_000,
  signatureBytes: 5 * 1024 * 1024,
};

/** Turns pixels into PNG bytes; the browser's canvas does it, a fake in tests. */
export type PngEncoder = (file: Blob) => Promise<{ bytes: Uint8Array; size: ImageSize }>;

/**
 * Reads an image chosen or dropped by the user (A6): the type comes from the bytes, never the
 * name; PNG and JPEG go in as they are (the JPEG loses its metadata when written), WebP is
 * turned into PNG first.
 */
export async function readImageFile(
  file: File,
  toPng: PngEncoder,
  maxBytes: number = IMAGE_LIMITS.bytes,
): Promise<PlacedImageFile> {
  if (file.size > maxBytes) {
    throw new ImageFileError('too-large');
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const format = ImageSignature.detect(bytes);
  if (format !== 'png' && format !== 'jpeg' && format !== 'webp') {
    throw new ImageFileError('not-an-image');
  }
  const size = ImageSignature.dimensions(bytes);
  if (size !== undefined && size.width * size.height > IMAGE_LIMITS.pixels) {
    throw new ImageFileError('too-many-pixels');
  }
  if (format === 'webp' || size === undefined) {
    const png = await toPng(file);
    if (png.size.width * png.size.height > IMAGE_LIMITS.pixels) {
      throw new ImageFileError('too-many-pixels');
    }
    return { name: file.name, format: 'png', bytes: png.bytes, ...png.size };
  }
  return { name: file.name, format, bytes, ...size };
}

/** The browser's PNG encoder: decodes the file and draws it on a canvas. */
export const canvasPng: PngEncoder = async (file) => {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/png');
  });
  if (blob === null) {
    throw new ImageFileError('not-an-image');
  }
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    size: { width: canvas.width, height: canvas.height },
  };
};
