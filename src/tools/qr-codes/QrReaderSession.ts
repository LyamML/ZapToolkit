import { ImageSignature, type ImageFormat } from '../../engines/image/ImageSignature';
import { ContentAnalyzer, type ScannedContent } from '../../engines/qr/ContentAnalyzer';
import { QrError } from '../../engines/qr/QrError';
import type { CodeBox } from '../../engines/qr/QrFinder';
import { QrLimits } from '../../engines/qr/QrLimits';
import type { ReadImage } from '../../workers/QrWorkerClient';

/** Reads every code of an image file, off the main thread (the worker client). */
export interface ImageReader {
  read(file: Blob): Promise<ReadImage>;
}

/** One code found, and where it is on the image (none for the camera). */
export interface ReadItem {
  readonly scanned: ScannedContent;
  readonly box: CodeBox | undefined;
}

export type ReaderState =
  | { readonly status: 'idle' }
  /** Checking then decoding; the page shows "Reading…" after 300 ms. */
  | { readonly status: 'reading'; readonly fileName: string }
  | {
      readonly status: 'found';
      readonly source: 'image' | 'camera';
      /** The image read, for the spots of A14; kept only in memory, never stored. */
      readonly image:
        { readonly file: Blob; readonly width: number; readonly height: number } | undefined;
      readonly items: readonly ReadItem[];
    }
  /** E13. */
  | { readonly status: 'none'; readonly fileName: string }
  /** E9 to E12, E14. */
  | { readonly status: 'failed'; readonly error: QrError };

/** The formats the QR reader takes (D-043): AVIF, read by the image tool, is not one of them. */
const READ_TYPES = new Set<ImageFormat>(['png', 'jpeg', 'webp', 'gif', 'bmp']);

/**
 * Application layer of "Read": checks an image by its content and its header before any
 * decoding (E9 to E11), has the worker find the codes, and recognises what each one holds.
 * Nothing is opened, stored or sent: the result is only shown (spec § 2.2).
 */
export class QrReaderSession {
  private state: ReaderState = { status: 'idle' };
  private readonly listeners = new Set<() => void>();
  private request = 0;

  constructor(
    private readonly reader: ImageReader,
    private readonly analyzer: ContentAnalyzer = new ContentAnalyzer(),
    private readonly limits: QrLimits = QrLimits.standard(),
  ) {}

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): ReaderState {
    return this.state;
  }

  /** Reads a dropped, picked or pasted image; a new image replaces the last result (A15). */
  async read(file: File): Promise<void> {
    const request = ++this.request;
    this.set({ status: 'reading', fileName: file.name });
    try {
      await this.check(file);
      const image = await this.reader.read(file);
      if (request !== this.request) {
        return;
      }
      if (image.codes.length === 0) {
        this.set({ status: 'none', fileName: file.name });
        return;
      }
      this.set({
        status: 'found',
        source: 'image',
        image: { file, width: image.width, height: image.height },
        items: image.codes.map(({ text, box }) => ({ scanned: this.analyzer.analyze(text), box })),
      });
    } catch (error) {
      if (request === this.request) {
        this.set({ status: 'failed', error: QrReaderSession.named(error, file.name) });
      }
    }
  }

  /** Shows the codes the camera found. */
  showScanned(texts: readonly string[]): void {
    this.request += 1;
    this.set({
      status: 'found',
      source: 'camera',
      image: undefined,
      items: texts.map((text) => ({ scanned: this.analyzer.analyze(text), box: undefined })),
    });
  }

  /** Back to the empty drop zone. */
  clear(): void {
    this.request += 1;
    this.set({ status: 'idle' });
  }

  /**
   * @throws QrError `not-an-image`, `image-unreadable` (no size found), `image-too-large` or
   * `image-too-many-pixels`.
   */
  private async check(file: File): Promise<void> {
    const { format, size } = await ImageSignature.inspect(file);
    if (format === undefined || !READ_TYPES.has(format)) {
      throw new QrError('not-an-image', 'Not a PNG, JPEG, WebP, GIF or BMP image', {
        fileName: file.name,
      });
    }
    if (size === undefined) {
      throw new QrError('image-unreadable', 'The size of the image could not be read', {
        fileName: file.name,
      });
    }
    this.limits.assertImage(file.size, size, file.name);
  }

  /** The worker's errors do not know the file name the message shows. */
  private static named(error: unknown, fileName: string): QrError {
    if (error instanceof QrError) {
      return error.fileName === undefined
        ? new QrError(error.code, error.message, { fileName, cause: error })
        : error;
    }
    return new QrError('image-unreadable', 'The image could not be read', {
      fileName,
      cause: error,
    });
  }

  private set(state: ReaderState): void {
    this.state = state;
    for (const listener of this.listeners) {
      listener();
    }
  }
}
