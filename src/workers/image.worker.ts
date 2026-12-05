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
import type { ImageRequest, ImageStarted } from './imageProtocol';
import { ImageWorkerHost } from './ImageWorkerHost';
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

self.addEventListener('message', (event: MessageEvent<ImageRequest>) => {
  const request = event.data;
  const started: ImageStarted = { id: request.id, kind: 'started' };
  self.postMessage(started);
  void ready
    .then((host) =>
      host.handle(request, (message) => {
        self.postMessage(message);
      }),
    )
    .then((response) => {
      // The image moves back to the page instead of being copied.
      const transfer = 'result' in response ? [response.result.bytes.buffer as ArrayBuffer] : [];
      self.postMessage(response, transfer);
    });
});
