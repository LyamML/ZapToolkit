import type { ImageRequest, ImageResponse, ImageWorkerMessage } from './imageProtocol';
import type { ImageWorkerHost } from './ImageWorkerHost';

/** Sends a message to the page, moving the buffers listed instead of copying them. */
export type WorkerPost = (message: ImageWorkerMessage, transfer?: Transferable[]) => void;

/**
 * Takes the requests of the page one at a time, inside the worker. A WebAssembly encoder runs
 * synchronously and blocks the worker: if two images were started together, the second one's
 * 30 s would run while it is still waiting. So `started` is sent only when an image really
 * starts, and the time limit of the page measures that image alone.
 */
export class ImageWorkerQueue<R> {
  private last: Promise<void> = Promise.resolve();

  constructor(private readonly host: Promise<ImageWorkerHost<R>>) {}

  accept(request: ImageRequest, post: WorkerPost): Promise<void> {
    this.last = this.last.then(() => this.run(request, post));
    return this.last;
  }

  private async run(request: ImageRequest, post: WorkerPost): Promise<void> {
    post({ id: request.id, kind: 'started' });
    let response: ImageResponse;
    try {
      const host = await this.host;
      response = await host.handle(request, (message) => {
        post(message);
      });
    } catch {
      // The formats of the browser could not be probed: no pipeline to run.
      response = { id: request.id, ok: false, code: 'encode-failed' };
    }
    // The image moves back to the page instead of being copied.
    const transfer = 'result' in response ? [response.result.bytes.buffer as ArrayBuffer] : [];
    post(response, transfer);
  }
}
