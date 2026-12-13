import {
  ImageSignature,
  JPEG_SCAN_LIMIT,
  type ImageFormat,
  type ImageSize,
} from '../image/ImageSignature';
import { SvgSignature } from '../image/SvgSignature';
import { ENCODING_LIMITS } from './EncodingTypes';

/** The kinds of file the encoder names; images are shown, the others only saved. */
export type FileKind = ImageFormat | 'ico' | 'svg' | 'pdf' | 'zip' | 'gzip' | 'wav' | 'mp3' | 'ogg';

/** A file recognised by its bytes, never by a name or an announced type (spec 2.4). */
export interface DetectedFile {
  readonly kind: FileKind;
  readonly mime: string;
  readonly extension: string;
  /** An image the preview may show (spec 2.4). */
  readonly image: boolean;
  /** Width and height from the header (or the root of an SVG); none when it does not say. */
  readonly size: ImageSize | undefined;
  /**
   * Whether the preview may draw it: an image whose header gives a size under 50 Mpx, or an
   * SVG without DOCTYPE. Never a type out of the list (HTML, script, PDF…).
   */
  readonly previewable: boolean;
}

const TYPES: Readonly<Record<FileKind, { readonly mime: string; readonly extension: string }>> = {
  png: { mime: 'image/png', extension: 'png' },
  jpeg: { mime: 'image/jpeg', extension: 'jpg' },
  gif: { mime: 'image/gif', extension: 'gif' },
  webp: { mime: 'image/webp', extension: 'webp' },
  avif: { mime: 'image/avif', extension: 'avif' },
  bmp: { mime: 'image/bmp', extension: 'bmp' },
  ico: { mime: 'image/x-icon', extension: 'ico' },
  svg: { mime: 'image/svg+xml', extension: 'svg' },
  pdf: { mime: 'application/pdf', extension: 'pdf' },
  zip: { mime: 'application/zip', extension: 'zip' },
  gzip: { mime: 'application/gzip', extension: 'gz' },
  wav: { mime: 'audio/wav', extension: 'wav' },
  mp3: { mime: 'audio/mpeg', extension: 'mp3' },
  ogg: { mime: 'audio/ogg', extension: 'ogg' },
};

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

const ascii = (text: string): number[] => Array.from(text, (char) => char.charCodeAt(0));

/** Kinds that are not images, by their first bytes. */
const OTHERS: readonly {
  readonly kind: FileKind;
  readonly test: (bytes: Uint8Array) => boolean;
}[] = [
  { kind: 'pdf', test: (bytes) => startsWith(bytes, ascii('%PDF-')) },
  { kind: 'zip', test: (bytes) => startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) },
  { kind: 'gzip', test: (bytes) => startsWith(bytes, [0x1f, 0x8b]) },
  {
    kind: 'wav',
    test: (bytes) => startsWith(bytes, ascii('RIFF')) && startsWith(bytes, ascii('WAVE'), 8),
  },
  // Only with its ID3 tag: a bare frame sync (`ff fb`) is too common in random bytes.
  { kind: 'mp3', test: (bytes) => startsWith(bytes, ascii('ID3')) },
  { kind: 'ogg', test: (bytes) => startsWith(bytes, ascii('OggS')) },
];

/** An ICO file: reserved 0, type 1, at least one image; width and height of the first (0 = 256). */
function icoSize(bytes: Uint8Array): ImageSize | undefined {
  if (
    !startsWith(bytes, [0, 0, 1, 0]) ||
    bytes.length < 22 ||
    (bytes[4] ?? 0) + (bytes[5] ?? 0) === 0
  ) {
    return undefined;
  }
  return { width: bytes[6] || 256, height: bytes[7] || 256 };
}

function image(kind: FileKind, size: ImageSize | undefined, drawable: boolean): DetectedFile {
  const fits = size !== undefined && size.width * size.height <= ENCODING_LIMITS.maxPreviewPixels;
  return {
    kind,
    ...TYPES[kind],
    image: true,
    size,
    previewable: drawable && (kind === 'svg' || fits),
  };
}

/**
 * What the bytes of a file are (spec 2.4, A5): the image signatures of Zap (`ImageSignature`,
 * `SvgSignature`) and a few common files. HTML dressed as an image is not recognised.
 */
export const FileSignature = {
  /** Whether Zap can tell a file of this type by its bytes: a label it can check. */
  knows(mime: string): boolean {
    const type = mime.toLowerCase();
    return type === 'image/jpg' || Object.values(TYPES).some((known) => known.mime === type);
  },

  detect(file: Uint8Array): DetectedFile | undefined {
    // Every signature and size sits in the first bytes: the work stays small for any file.
    const bytes = file.subarray(0, JPEG_SCAN_LIMIT);
    const format = ImageSignature.detect(bytes);
    if (format !== undefined) {
      return image(format, ImageSignature.dimensions(bytes), true);
    }
    const ico = icoSize(bytes);
    if (ico !== undefined) return image('ico', ico, true);
    if (SvgSignature.looksLikeSvg(bytes)) {
      // The start of the text is enough: the root is in its first bytes.
      const text = new TextDecoder().decode(bytes.subarray(0, 64 * 1024));
      const svg = SvgSignature.describe(text);
      return image('svg', svg?.declared, svg !== undefined);
    }
    const other = OTHERS.find(({ test }) => test(bytes));
    return other === undefined
      ? undefined
      : {
          kind: other.kind,
          ...TYPES[other.kind],
          image: false,
          size: undefined,
          previewable: false,
        };
  },
};
