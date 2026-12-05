/// <reference lib="webworker" />
import { ImageScale } from '../engines/image/ImageScale';
import { FallbackQrDecoder } from '../engines/qr/FallbackQrDecoder';
import { NativeQrDecoder, type BarcodeRuntime } from '../engines/qr/NativeQrDecoder';
import { QrLibDecoder } from '../engines/qr/QrLibDecoder';
import type { RgbaImage } from '../engines/qr/RgbaImage';
import type { QrRequest, QrStarted } from './qrProtocol';
import { QrWorkerHost, type PixelReader } from './QrWorkerHost';

/** Decodes a file with the browser's own decoder, then draws it on an off-screen canvas. */
const pixels: PixelReader = {
  async read(file, maxSide) {
    const bitmap = await createImageBitmap(file);
    try {
      const fitted =
        maxSide === undefined
          ? { width: bitmap.width, height: bitmap.height, scale: 1 }
          : ImageScale.fit(bitmap, maxSide);
      const canvas = new OffscreenCanvas(fitted.width, fitted.height);
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (context === null) {
        throw new Error('No 2D canvas in this worker');
      }
      context.drawImage(bitmap, 0, 0, fitted.width, fitted.height);
      const image = context.getImageData(0, 0, fitted.width, fitted.height);
      return { image, width: bitmap.width, height: bitmap.height, scale: fitted.scale };
    } finally {
      bitmap.close();
    }
  },
};

const toImageData = (image: RgbaImage): ImageData =>
  new ImageData(new Uint8ClampedArray(image.data), image.width, image.height);

const host = new QrWorkerHost(
  new FallbackQrDecoder(
    new NativeQrDecoder(globalThis as BarcodeRuntime, toImageData),
    new QrLibDecoder(),
  ),
  pixels,
);

self.addEventListener('message', (event: MessageEvent<QrRequest>) => {
  const started: QrStarted = { id: event.data.id, kind: 'started' };
  self.postMessage(started);
  void host.handle(event.data).then((response) => {
    self.postMessage(response);
  });
});
