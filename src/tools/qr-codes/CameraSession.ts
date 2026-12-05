import type { QrDecoder } from '../../engines/qr/QrDecoder';
import type { RgbaImage } from '../../engines/qr/RgbaImage';

/** The part of `navigator.mediaDevices` the camera uses; a fake stands in for it in tests. */
export interface CameraDevices {
  getUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream>;
  enumerateDevices(): Promise<MediaDeviceInfo[]>;
}

/** A camera of the device, as the browser names it once access is granted. */
export interface CameraChoice {
  readonly id: string;
  /** Empty when the browser gives no name. */
  readonly label: string;
}

/** The page events that must stop the camera (spec A16). */
export interface PageLifecycle {
  readonly document: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>;
  readonly window: Pick<Window, 'addEventListener' | 'removeEventListener'>;
}

/** The video element showing the stream; only its source is touched. */
export interface VideoSink {
  srcObject: MediaProvider | null;
}

export type CameraState =
  | { readonly status: 'off' }
  /** Waiting for the browser's permission prompt, or switching to another camera. */
  | {
      readonly status: 'starting';
      readonly cameras: readonly CameraChoice[];
      readonly cameraId: string | undefined;
    }
  | {
      readonly status: 'on';
      readonly stream: MediaStream;
      /** Every camera of the device, to switch between them. */
      readonly cameras: readonly CameraChoice[];
      readonly cameraId: string | undefined;
    }
  /** E16: refused, absent, busy, or forbidden by the page's policy. */
  | { readonly status: 'blocked'; readonly reason: 'denied' | 'unavailable' };

/** Back camera when there is one, never the microphone (spec A16 point 2). */
export const CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  video: { facingMode: 'environment' },
  audio: false,
};

/**
 * Sole owner of the camera stream, and the only place of the site that asks for it. `start()`
 * is called from a click only; the stream stops on `stop()`, when the tab is hidden, when the
 * page is left and on `dispose()`, and never starts again without a new click.
 */
export class CameraSession {
  private state: CameraState = { status: 'off' };
  private readonly listeners = new Set<() => void>();
  private video: VideoSink | null = null;
  /** Bumped by every stop, so a permission granted after a stop is not used. */
  private generation = 0;

  private readonly onVisibility = (): void => {
    if (this.page.document.visibilityState === 'hidden') {
      this.stop();
    }
  };

  private readonly onPageHide = (): void => {
    this.stop();
  };

  constructor(
    private readonly media: CameraDevices | undefined,
    private readonly page: PageLifecycle,
  ) {}

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): CameraState {
    return this.state;
  }

  /** Shows the stream in a video element (or detaches it with `null`). */
  attach(video: VideoSink | null): void {
    this.video = video;
    if (video !== null) {
      video.srcObject = this.state.status === 'on' ? this.state.stream : null;
    }
  }

  /** Asks for the camera. Call it from a click handler only. */
  async start(): Promise<void> {
    if (this.state.status === 'starting' || this.state.status === 'on') {
      return;
    }
    await this.open(CAMERA_CONSTRAINTS);
  }

  /** Switches to another camera of the device. Call it from the camera picker only. */
  async choose(cameraId: string): Promise<void> {
    if (this.state.status !== 'on' || this.state.cameraId === cameraId) {
      return;
    }
    // Straight from one camera to the other: the view stays, only the stream changes.
    CameraSession.end(this.state.stream);
    if (this.video !== null) {
      this.video.srcObject = null;
    }
    await this.open(
      { video: { deviceId: { exact: cameraId } }, audio: false },
      {
        cameras: this.state.cameras,
        cameraId,
      },
    );
  }

  /** Stops every track and empties the video. Safe to call at any time, any number of times. */
  stop(): void {
    this.generation += 1;
    this.unlisten();
    if (this.state.status === 'on') {
      CameraSession.end(this.state.stream);
    }
    if (this.video !== null) {
      this.video.srcObject = null;
    }
    if (this.state.status !== 'off') {
      this.set({ status: 'off' });
    }
  }

  /** The component is unmounted (the address changed within the site). */
  dispose(): void {
    this.stop();
    this.listeners.clear();
  }

  private async open(
    constraints: MediaStreamConstraints,
    known: { cameras: readonly CameraChoice[]; cameraId: string | undefined } = {
      cameras: [],
      cameraId: undefined,
    },
  ): Promise<void> {
    if (this.media === undefined) {
      this.set({ status: 'blocked', reason: 'unavailable' });
      return;
    }
    const generation = ++this.generation;
    this.set({ status: 'starting', ...known });
    this.page.document.addEventListener('visibilitychange', this.onVisibility);
    this.page.window.addEventListener('pagehide', this.onPageHide);
    let stream: MediaStream;
    let cameras: CameraChoice[];
    try {
      stream = await this.media.getUserMedia(constraints);
      cameras = await this.camerasOf(this.media);
    } catch (error) {
      if (generation === this.generation) {
        this.unlisten();
        this.set({ status: 'blocked', reason: CameraSession.reasonOf(error) });
      }
      return;
    }
    if (generation !== this.generation) {
      CameraSession.end(stream); // Stopped while the prompt was open.
      return;
    }
    // The camera was unplugged or taken by another application: the stream is over.
    for (const track of stream.getTracks()) {
      track.addEventListener('ended', () => {
        if (this.state.status === 'on' && this.state.stream === stream) {
          this.stop();
        }
      });
    }
    if (this.video !== null) {
      this.video.srcObject = stream;
    }
    const cameraId = stream.getVideoTracks()[0]?.getSettings().deviceId;
    this.set({ status: 'on', stream, cameras, cameraId });
  }

  /** Names are only given once access is granted; a failure leaves the picker out. */
  private async camerasOf(media: CameraDevices): Promise<CameraChoice[]> {
    try {
      return (await media.enumerateDevices())
        .filter(({ kind }) => kind === 'videoinput')
        .map(({ deviceId, label }) => ({ id: deviceId, label }));
    } catch {
      return [];
    }
  }

  private unlisten(): void {
    this.page.document.removeEventListener('visibilitychange', this.onVisibility);
    this.page.window.removeEventListener('pagehide', this.onPageHide);
  }

  private static end(stream: MediaStream): void {
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }

  private static reasonOf(error: unknown): 'denied' | 'unavailable' {
    return error instanceof DOMException &&
      (error.name === 'NotAllowedError' || error.name === 'SecurityError')
      ? 'denied'
      : 'unavailable';
  }

  private set(state: CameraState): void {
    this.state = state;
    for (const listener of this.listeners) {
      listener();
    }
  }
}

/** About 5 frames a second (spec A16 point 4). */
export const FRAME_INTERVAL_MS = 200;

export interface FrameScannerOptions {
  /** The current frame of the video, or `undefined` while it has none. */
  readonly grab: () => RgbaImage | undefined;
  readonly decoder: QrDecoder;
  /** Called once, with the codes of the first frame that has some. */
  readonly onFound: (texts: readonly string[]) => void;
  readonly intervalMs?: number;
}

/**
 * Looks for codes in the video, one frame at a time: a frame that comes while the last one is
 * still being read is skipped. Stops by itself at the first code found.
 */
export class FrameScanner {
  private timer: ReturnType<typeof setInterval> | undefined;
  private busy = false;

  constructor(private readonly options: FrameScannerOptions) {}

  get running(): boolean {
    return this.timer !== undefined;
  }

  start(): void {
    if (this.timer === undefined) {
      this.timer = setInterval(() => {
        void this.tick();
      }, this.options.intervalMs ?? FRAME_INTERVAL_MS);
    }
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  private async tick(): Promise<void> {
    if (this.busy) {
      return;
    }
    const frame = this.options.grab();
    if (frame === undefined) {
      return;
    }
    this.busy = true;
    try {
      const texts = await this.options.decoder.decode(frame);
      if (texts.length > 0 && this.running) {
        this.stop();
        this.options.onFound(texts);
      }
    } catch {
      // A frame that fails is just skipped; the next one is read.
    } finally {
      this.busy = false;
    }
  }
}
