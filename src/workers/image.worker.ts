/// <reference lib="webworker" />
import { EncoderRouter } from '../engines/image/EncoderRouter';
import { ImageLimits } from '../engines/image/ImageLimits';
import { ImagePipeline } from '../engines/image/ImagePipeline';
import {
  CanvasImageRenderer,
  CanvasPixelEncoder,
  nativeFormats,
  webAssemblyAvailable,
} from './CanvasImageRenderer';
import type { ImageRequest } from './imageProtocol';
import { ImageWorkerHost } from './ImageWorkerHost';
import { ImageWorkerQueue } from './ImageWorkerQueue';
import { JsquashAvifEncoder } from './JsquashAvifEncoder';
import { JsquashWebpEncoder } from './JsquashWebpEncoder';

/** The pipeline, built once the formats the browser writes are known. */
const ready = nativeFormats().then(
  (native) =>
    new ImageWorkerHost(
      new ImagePipeline(
        new CanvasImageRenderer(),
        new EncoderRouter<OffscreenCanvas>({
          native,
          nativeEncoder: (format) => new CanvasPixelEncoder(format),
          // Loaded on the first need only (A4): nothing of jSquash comes with the worker.
          wasm: { avif: () => JsquashAvifEncoder.load(), webp: () => JsquashWebpEncoder.load() },
          wasmAvailable: webAssemblyAvailable(),
        }),
        ImageLimits.standard(),
      ),
    ),
);

const queue = new ImageWorkerQueue(ready);

self.addEventListener('message', (event: MessageEvent<ImageRequest>) => {
  void queue.accept(event.data, (message, transfer = []) => {
    self.postMessage(message, transfer);
  });
});
