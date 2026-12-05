import type { QrDecoder } from '../../engines/qr/QrDecoder';
import type { RgbaImage } from '../../engines/qr/RgbaImage';
import {
  CAMERA_CONSTRAINTS,
  CameraSession,
  FRAME_INTERVAL_MS,
  FrameScanner,
  type CameraDevices,
  type VideoSink,
} from './CameraSession';

class FakeTrack extends EventTarget {
  readyState: 'live' | 'ended' = 'live';

  constructor(
    readonly kind: 'video' | 'audio' = 'video',
    private readonly deviceId = 'back',
  ) {
    super();
  }

  stop(): void {
    this.readyState = 'ended';
  }

  getSettings(): MediaTrackSettings {
    return { deviceId: this.deviceId };
  }

  /** The camera was unplugged, or taken by another application. */
  lose(): void {
    this.readyState = 'ended';
    this.dispatchEvent(new Event('ended'));
  }
}

function fakeStream(deviceId = 'back'): { stream: MediaStream; tracks: FakeTrack[] } {
  const tracks = [new FakeTrack('video', deviceId)];
  const stream = {
    getTracks: () => tracks,
    getVideoTracks: () => tracks,
  } as unknown as MediaStream;
  return { stream, tracks };
}

const CAMERAS = [
  { kind: 'videoinput', deviceId: 'back', label: 'Back camera' },
  { kind: 'audioinput', deviceId: 'mic', label: 'Microphone' },
  { kind: 'videoinput', deviceId: 'front', label: 'Front camera' },
] as MediaDeviceInfo[];

function setUp(
  answer: (constraints: MediaStreamConstraints) => Promise<MediaStream> = () =>
    Promise.resolve(fakeStream().stream),
  devices: MediaDeviceInfo[] = [],
) {
  const asked: MediaStreamConstraints[] = [];
  const media: CameraDevices = {
    getUserMedia: (constraints) => {
      asked.push(constraints);
      return answer(constraints);
    },
    enumerateDevices: () => Promise.resolve(devices),
  };
  const camera = new CameraSession(media, { document, window });
  const video: VideoSink = { srcObject: null };
  camera.attach(video);
  return { camera, asked, video };
}

function setVisibility(state: DocumentVisibilityState): void {
  Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('CameraSession', () => {
  afterEach(() => {
    setVisibility('visible');
  });

  it('asks for nothing until started', () => {
    const { asked, camera } = setUp();

    expect(asked).toEqual([]);
    expect(camera.getState()).toEqual({ status: 'off' });
  });

  it('asks for the back camera, without the microphone, and shows it', async () => {
    const { stream } = fakeStream();
    const { camera, asked, video } = setUp(() => Promise.resolve(stream));

    await camera.start();

    expect(asked).toEqual([{ video: { facingMode: 'environment' }, audio: false }]);
    expect(CAMERA_CONSTRAINTS.audio).toBe(false);
    expect(camera.getState()).toEqual({ status: 'on', stream, cameras: [], cameraId: 'back' });
    expect(video.srcObject).toBe(stream);
  });

  it('shows the stream in a video attached later', async () => {
    const { stream } = fakeStream();
    const { camera } = setUp(() => Promise.resolve(stream));
    await camera.start();
    const late: VideoSink = { srcObject: null };

    camera.attach(late);

    expect(late.srcObject).toBe(stream);
  });

  it('asks only once when clicked twice', async () => {
    const { camera, asked } = setUp();

    await Promise.all([camera.start(), camera.start()]);

    expect(asked).toHaveLength(1);
  });

  it('stops every track and empties the video, any number of times', async () => {
    const { stream, tracks } = fakeStream();
    const { camera, video } = setUp(() => Promise.resolve(stream));
    await camera.start();

    camera.stop();
    camera.stop();

    expect(tracks.map(({ readyState }) => readyState)).toEqual(['ended']);
    expect(video.srcObject).toBeNull();
    expect(camera.getState()).toEqual({ status: 'off' });
  });

  it('stops when the tab is hidden, and does not start again when it comes back', async () => {
    const { stream, tracks } = fakeStream();
    const { camera, asked } = setUp(() => Promise.resolve(stream));
    await camera.start();

    setVisibility('hidden');
    expect(tracks[0]?.readyState).toBe('ended');
    setVisibility('visible');

    expect(camera.getState()).toEqual({ status: 'off' });
    expect(asked).toHaveLength(1);
  });

  it('stops when the page is left', async () => {
    const { stream, tracks } = fakeStream();
    const { camera } = setUp(() => Promise.resolve(stream));
    await camera.start();

    window.dispatchEvent(new Event('pagehide'));

    expect(tracks[0]?.readyState).toBe('ended');
  });

  it('stops when disposed (component unmounted)', async () => {
    const { stream, tracks } = fakeStream();
    const { camera } = setUp(() => Promise.resolve(stream));
    await camera.start();

    camera.dispose();

    expect(tracks.every(({ readyState }) => readyState === 'ended')).toBe(true);
  });

  it('ends a stream granted after it was stopped', async () => {
    const { stream, tracks } = fakeStream();
    let grant: (value: MediaStream) => void = () => undefined;
    const { camera, video } = setUp(
      () =>
        new Promise((resolve) => {
          grant = resolve;
        }),
    );
    const starting = camera.start();
    expect(camera.getState()).toMatchObject({ status: 'starting' });

    camera.stop();
    grant(stream);
    await starting;

    expect(tracks[0]?.readyState).toBe('ended');
    expect(video.srcObject).toBeNull();
    expect(camera.getState()).toEqual({ status: 'off' });
  });

  it.each([
    ['refused', new DOMException('no', 'NotAllowedError'), 'denied'],
    ['forbidden by the page', new DOMException('no', 'SecurityError'), 'denied'],
    ['absent', new DOMException('none', 'NotFoundError'), 'unavailable'],
    ['busy', new DOMException('busy', 'NotReadableError'), 'unavailable'],
  ])('says when the camera is %s (E16)', async (_, error, reason) => {
    const { camera } = setUp(() => Promise.reject(error));

    await camera.start();

    expect(camera.getState()).toEqual({ status: 'blocked', reason });
  });

  it('is unavailable when the browser has no camera API (page not secure)', async () => {
    const camera = new CameraSession(undefined, { document, window });

    await camera.start();

    expect(camera.getState()).toEqual({ status: 'blocked', reason: 'unavailable' });
  });

  it('stops when the camera is unplugged or taken by another application', async () => {
    const { stream, tracks } = fakeStream();
    const { camera, video } = setUp(() => Promise.resolve(stream));
    await camera.start();

    tracks[0]?.lose();

    expect(camera.getState()).toEqual({ status: 'off' });
    expect(video.srcObject).toBeNull();
  });

  it('lists the cameras once allowed, and marks the one in use', async () => {
    const { camera } = setUp(undefined, CAMERAS);

    await camera.start();

    expect(camera.getState()).toMatchObject({
      status: 'on',
      cameras: [
        { id: 'back', label: 'Back camera' },
        { id: 'front', label: 'Front camera' },
      ],
      cameraId: 'back',
    });
  });

  it('switches to another camera: ends the first stream, then asks for that one exactly', async () => {
    const first = fakeStream('back');
    const second = fakeStream('front');
    const { camera, asked, video } = setUp(
      (constraints) =>
        Promise.resolve(
          constraints.video === CAMERA_CONSTRAINTS.video ? first.stream : second.stream,
        ),
      CAMERAS,
    );
    await camera.start();
    const statuses: string[] = [];
    camera.subscribe(() => statuses.push(camera.getState().status));

    await camera.choose('front');

    expect(statuses).toEqual(['starting', 'on']);
    expect(first.tracks.map(({ readyState }) => readyState)).toEqual(['ended']);
    expect(asked[1]).toEqual({ video: { deviceId: { exact: 'front' } }, audio: false });
    expect(camera.getState()).toMatchObject({ status: 'on', cameraId: 'front' });
    expect(video.srcObject).toBe(second.stream);
  });

  it('chooses no camera while it is off', async () => {
    const { camera, asked } = setUp(undefined, CAMERAS);

    await camera.choose('front');

    expect(asked).toEqual([]);
  });

  it('can be asked again after a refusal', async () => {
    let refuse = true;
    const { camera } = setUp(() =>
      refuse
        ? Promise.reject(new DOMException('no', 'NotAllowedError'))
        : Promise.resolve(fakeStream().stream),
    );
    await camera.start();
    refuse = false;

    await camera.start();

    expect(camera.getState().status).toBe('on');
  });

  it('tells its listeners, and forgets them when disposed', async () => {
    const { camera } = setUp();
    const listener = vi.fn();
    const unsubscribe = camera.subscribe(listener);

    await camera.start();
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    camera.dispose();
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

describe('FrameScanner', () => {
  const FRAME: RgbaImage = { width: 1, height: 1, data: new Uint8ClampedArray(4) };

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads about 5 frames a second and stops at the first code', async () => {
    const answers: string[][] = [[], [], ['hello']];
    const decode = vi.fn(() => Promise.resolve(answers.shift() ?? []));
    const onFound = vi.fn();
    const scanner = new FrameScanner({ grab: () => FRAME, decoder: { decode }, onFound });

    scanner.start();
    await vi.advanceTimersByTimeAsync(FRAME_INTERVAL_MS * 5);

    expect(decode).toHaveBeenCalledTimes(3);
    expect(onFound).toHaveBeenCalledExactlyOnceWith(['hello']);
    expect(scanner.running).toBe(false);
  });

  it('skips frames while one is being read', async () => {
    let finish: (texts: string[]) => void = () => undefined;
    const decode = vi.fn(
      () =>
        new Promise<string[]>((resolve) => {
          finish = resolve;
        }),
    );
    const scanner = new FrameScanner({ grab: () => FRAME, decoder: { decode }, onFound: vi.fn() });

    scanner.start();
    await vi.advanceTimersByTimeAsync(FRAME_INTERVAL_MS * 4);
    expect(decode).toHaveBeenCalledTimes(1);

    finish([]);
    await vi.advanceTimersByTimeAsync(FRAME_INTERVAL_MS);
    expect(decode).toHaveBeenCalledTimes(2);
    scanner.stop();
  });

  it('waits while the video has no frame, and goes on after a failed frame', async () => {
    const frames: (RgbaImage | undefined)[] = [undefined, FRAME, FRAME];
    let calls = 0;
    const decoder: QrDecoder = {
      decode: () => {
        calls += 1;
        return calls === 1 ? Promise.reject(new Error('bad frame')) : Promise.resolve(['ok']);
      },
    };
    const onFound = vi.fn();
    const scanner = new FrameScanner({ grab: () => frames.shift(), decoder, onFound });

    scanner.start();
    await vi.advanceTimersByTimeAsync(FRAME_INTERVAL_MS * 3);

    expect(onFound).toHaveBeenCalledWith(['ok']);
  });

  it('drops a code found after being stopped', async () => {
    let finish: (texts: string[]) => void = () => undefined;
    const decoder: QrDecoder = {
      decode: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    };
    const onFound = vi.fn();
    const scanner = new FrameScanner({ grab: () => FRAME, decoder, onFound });
    scanner.start();
    await vi.advanceTimersByTimeAsync(FRAME_INTERVAL_MS);

    scanner.stop();
    finish(['late']);
    await vi.advanceTimersByTimeAsync(0);

    expect(onFound).not.toHaveBeenCalled();
  });
});
