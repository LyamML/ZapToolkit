import type { FoundQrCode } from '../engines/qr/QrFinder';
import type { RgbaImage } from '../engines/qr/RgbaImage';

/** Messages between the page and the QR Web Worker, which reads codes off the main thread. */

export type QrRequestBody =
  /** Pixels already drawn by the page: a created code to check, a camera frame. */
  | { readonly type: 'decode'; readonly image: RgbaImage }
  /** An image file, decoded by the browser inside the worker. */
  | { readonly type: 'read'; readonly file: Blob };

export type QrRequest = QrRequestBody & { readonly id: number };

export type QrResponse =
  | {
      readonly id: number;
      readonly ok: true;
      /** Boxes in pixels of the image as given (a file: its full size). */
      readonly codes: readonly FoundQrCode[];
      readonly width: number;
      readonly height: number;
    }
  | { readonly id: number; readonly ok: false; readonly code: 'image-unreadable' };

/** Sent as soon as the worker takes a request up: its time limit starts then (D-043). */
export interface QrStarted {
  readonly id: number;
  readonly kind: 'started';
}

/** Everything the worker sends back. */
export type QrWorkerMessage = QrStarted | QrResponse;
