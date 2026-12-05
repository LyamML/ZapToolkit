import { unzipSync } from 'fflate';

import type { OutputFormat } from '../../engines/image/EncodeSettings';
import { forgedPng } from '../../engines/image/forgedFiles';
import { ImageError } from '../../engines/image/ImageError';
import { ImageLimits } from '../../engines/image/ImageLimits';
import type { PipelineHooks, PipelineResult } from '../../engines/image/ImagePipeline';
import type { ImageProcessor, ProcessRequest } from '../../engines/image/ImageProcessor';
import { jpegHeader } from '../../engines/image/testing';
import {
  finishedCount,
  ImageOptimizerSession,
  isFresh,
  needsRun,
  PREVIEW_DELAY_MS,
  readyItems,
  shownItem,
  viewOf,
  type SvgDrawer,
} from './ImageOptimizerSession';

/** A photo of `width` × `height` as far as the header goes, padded to `bytes`. */
function photo(name: string, width = 4000, height = 3000, bytes = 2000): File {
  const header = jpegHeader(width, height);
  const padded = new Uint8Array(Math.max(bytes, header.length));
  padded.set(header);
  return new File([padded], name, { type: 'image/jpeg' });
}

interface Call {
  readonly request: ProcessRequest;
  readonly hooks: PipelineHooks;
  resolve(result?: Partial<PipelineResult>): void;
  reject(error: Error): void;
}

/** A processor whose answers the test gives, one call at a time. */
class FakeProcessor implements ImageProcessor {
  readonly calls: Call[] = [];
  cancelled = 0;
  formats = new Set<OutputFormat>(['jpeg', 'png', 'webp', 'avif']);
  running = 0;
  mostAtOnce = 0;

  writable(): Promise<Set<OutputFormat>> {
    return Promise.resolve(this.formats);
  }

  process(request: ProcessRequest, hooks: PipelineHooks = {}): Promise<PipelineResult> {
    this.running += 1;
    this.mostAtOnce = Math.max(this.mostAtOnce, this.running);
    return new Promise((resolve, reject) => {
      this.calls.push({
        request,
        hooks,
        resolve: (result = {}) => {
          this.running -= 1;
          resolve({
            bytes: new Uint8Array([1, 2, 3]),
            format: request.output,
            width: 1920,
            height: 1440,
            sourceWidth: 4000,
            sourceHeight: 3000,
            kept: false,
            heavier: false,
            animated: false,
            ...result,
          });
        },
        reject: (error) => {
          this.running -= 1;
          reject(error);
        },
      });
    });
  }

  cancelAll(): void {
    this.cancelled += 1;
    for (const call of this.calls.splice(0)) {
      call.reject(new ImageError('cancelled', 'Cancelled'));
    }
  }

  last(): Call {
    const call = this.calls.at(-1);
    if (call === undefined) {
      throw new Error('No call yet');
    }
    return call;
  }

  /** Answers the waiting calls, oldest first. */
  answerAll(result: Partial<PipelineResult> = {}): void {
    for (const call of this.calls.splice(0)) {
      call.resolve(result);
    }
  }
}

/** Lets the promises of the session settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup() {
  const processor = new FakeProcessor();
  const timers: { work: () => void; delay: number; cancelled: boolean }[] = [];
  const draw = vi.fn<SvgDrawer['draw']>(() =>
    Promise.resolve({ width: 1, height: 1 } as unknown as ImageBitmap),
  );
  const svg: SvgDrawer = {
    draw,
  };
  const session = new ImageOptimizerSession({
    processor,
    svg,
    schedule: (work, delay) => {
      const timer = { work, delay, cancelled: false };
      timers.push(timer);
      return () => {
        timer.cancelled = true;
      };
    },
  });
  const fire = (): void => {
    for (const timer of timers.splice(0)) {
      if (!timer.cancelled) {
        timer.work();
      }
    }
  };
  return { session, processor, svg, draw, timers, fire };
}

describe('ImageOptimizerSession, one image', () => {
  it('starts empty, then encodes one image as soon as it comes (nominal)', async () => {
    const { session, processor } = setup();
    expect(viewOf(session.getState())).toBe('empty');

    await session.add([photo('plage-ete.jpg')]);

    expect(viewOf(session.getState())).toBe('single');
    expect(processor.last().request).toMatchObject({
      sourceFormat: 'jpeg',
      output: 'jpeg',
      quality: 80,
      size: { kind: 'original' },
      enlarge: false,
    });
    processor.answerAll();
    await settle();
    const item = shownItem(session.getState());
    expect(item?.status).toBe('done');
    expect(item && isFresh(session.getState(), item)).toBe(true);
  });

  it('encodes again 300 ms after the last change only (point 6)', async () => {
    const { session, processor, timers, fire } = setup();
    await session.add([photo('a.jpg')]);
    processor.answerAll();
    await settle();

    session.update({ quality: 60 });
    session.update({ quality: 50 });
    session.update({ format: 'webp' });

    expect(timers.filter((timer) => !timer.cancelled)).toHaveLength(1);
    expect(timers[0]?.delay).toBe(PREVIEW_DELAY_MS);
    fire();
    await settle();
    expect(processor.calls).toHaveLength(1);
    expect(processor.last().request).toMatchObject({ quality: 50, output: 'webp' });
  });

  it('keeps only the last result when an older one comes late', async () => {
    const { session, processor, fire } = setup();
    await session.add([photo('a.jpg')]);
    const first = processor.last();
    session.update({ format: 'png' });
    fire();
    await settle();
    const second = processor.last();

    second.resolve({ format: 'png' });
    await settle();
    first.resolve({ format: 'jpeg' });
    await settle();

    expect(shownItem(session.getState())?.result?.format).toBe('png');
  });

  it('only renames when the suffix changes: nothing is encoded again', async () => {
    const { session, processor, timers } = setup();
    await session.add([photo('plage-ete.jpg')]);
    processor.answerAll();
    await settle();

    session.update({ suffix: '-web' });

    expect(timers).toHaveLength(0);
    const item = shownItem(session.getState());
    expect(item && session.outputName(item)).toBe('plage-ete-web.jpg');
  });

  it('says when the AVIF encoder downloads (A4)', async () => {
    const { session, processor } = setup();
    session.start({ ...session.getState().settings, format: 'avif' });
    await session.add([photo('a.jpg')]);

    processor.last().hooks.encoderLoading?.('avif');
    expect(session.getState().preparing).toBe('avif');
    processor.answerAll();
    await settle();
    expect(session.getState().preparing).toBeUndefined();
  });

  it('turns a format off for the visit when its encoder cannot load (E14)', async () => {
    const { session, processor } = setup();
    session.start({ ...session.getState().settings, format: 'avif' });
    await session.add([photo('a.jpg')]);

    processor.last().reject(new ImageError('encoder-unavailable', 'x', { format: 'avif' }));
    await settle();

    const state = session.getState();
    expect(state.writable.has('avif')).toBe(false);
    expect(shownItem(state)?.error).toMatchObject({
      code: 'encoder-unavailable',
      fileName: 'a.jpg',
    });
    await session.probe();
    expect(session.getState().writable.has('avif')).toBe(false);
  });

  it('writes JPEG instead of a format this browser cannot write (A4)', async () => {
    const { session, processor } = setup();
    processor.formats = new Set<OutputFormat>(['jpeg', 'png', 'webp']);
    await session.probe();
    session.start({ ...session.getState().settings, format: 'avif' });

    await session.add([photo('a.jpg')]);

    expect(processor.last().request.output).toBe('jpeg');
  });

  it('shows a failure, with the file name, and no result (E5)', async () => {
    const { session, processor } = setup();
    await session.add([photo('a.jpg')]);

    processor.last().reject(new Error('boom'));
    await settle();

    expect(shownItem(session.getState())).toMatchObject({
      status: 'failed',
      error: { code: 'encode-failed', fileName: 'a.jpg' },
    });
    expect(readyItems(session.getState())).toEqual([]);
  });

  it('draws an SVG in the page at the size asked, then sends its pixels (A6)', async () => {
    const { session, processor, draw } = setup();
    session.start({ ...session.getState().settings, size: { kind: 'longest', side: 1920 } });
    const logo = new File(['<svg width="64" height="32"></svg>'], 'logo.svg');

    await session.add([logo]);
    await settle();

    expect(draw).toHaveBeenCalledWith(
      logo,
      { width: 64, height: 32 },
      expect.objectContaining({ width: 1920, height: 960 }),
    );
    expect(processor.last().request).toMatchObject({
      sourceFormat: 'svg',
      output: 'png',
      size: { kind: 'original' },
      source: { kind: 'pixels' },
    });
  });

  it('refuses an SVG the browser cannot draw (E7)', async () => {
    const { session, draw } = setup();
    draw.mockRejectedValueOnce(new Error('broken'));

    await session.add([new File(['<svg></svg>'], 'bad.svg')]);
    await settle();

    expect(shownItem(session.getState())?.error?.code).toBe('svg-unreadable');
  });

  it('goes back to the empty screen when the file is removed (A9)', async () => {
    const { session } = setup();
    await session.add([photo('a.jpg')]);

    session.remove(session.getState().items[0]?.id ?? 0);

    expect(viewOf(session.getState())).toBe('empty');
  });

  it('stays empty and says why when the only file is refused (E1)', async () => {
    const { session, processor } = setup();

    await session.add([new File(['%PDF-1.7'], 'devis.pdf')]);

    const state = session.getState();
    expect(viewOf(state)).toBe('empty');
    expect(state.refusals.map((error) => [error.code, error.fileName])).toEqual([
      ['not-an-image', 'devis.pdf'],
    ]);
    expect(processor.calls).toHaveLength(0);
  });
});

describe('ImageOptimizerSession, a batch', () => {
  async function batch(count = 5) {
    const tools = setup();
    await tools.session.add(
      Array.from({ length: count }, (_, index) => photo(`photo-${String(index + 1)}.jpg`)),
    );
    return tools;
  }

  it('shows the list and waits for a click (nominal, point 4)', async () => {
    const { session, processor } = await batch();

    expect(viewOf(session.getState())).toBe('batch');
    expect(processor.calls).toHaveLength(0);
  });

  it('encodes two images at a time, and counts them (point 5)', async () => {
    const { session, processor } = await batch();

    const running = session.run();
    await settle();
    expect(processor.calls).toHaveLength(2);
    expect(session.getState().batch).toBe('running');

    while (processor.calls.length > 0) {
      processor.answerAll();
      await settle();
    }
    await running;

    const state = session.getState();
    expect(processor.mostAtOnce).toBe(2);
    expect(state.batch).toBe('done');
    expect(finishedCount(state)).toBe(5);
    expect(readyItems(state)).toHaveLength(5);
  });

  it('lists a refused file with its reason, and leaves it out of the run (E11)', async () => {
    const { session, processor } = setup();
    await session.add([
      photo('a.jpg'),
      new File(
        [
          Uint8Array.from([
            0, 0, 0, 16, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63, 0, 0, 0, 0,
          ]),
        ],
        'IMG_2041.heic',
      ),
    ]);

    expect(viewOf(session.getState())).toBe('batch');
    expect(session.getState().items[1]).toMatchObject({
      status: 'refused',
      error: { code: 'heic' },
    });
    void session.run();
    await settle();
    expect(processor.calls).toHaveLength(1);
  });

  it('carries on when one image fails (E12)', async () => {
    const { session, processor } = await batch(2);
    const running = session.run();
    await settle();

    processor.calls[0]?.reject(new ImageError('timeout', 'slow'));
    processor.calls[1]?.resolve();
    await running;

    expect(session.getState().items.map((item) => item.status)).toEqual(['failed', 'done']);
    expect(session.getState().items.map((item) => needsRun(session.getState(), item))).toEqual([
      false,
      false,
    ]);
  });

  it('cancels: done results stay, the others are cancelled (A14)', async () => {
    const { session, processor } = await batch(3);
    const running = session.run();
    await settle();
    processor.calls[0]?.resolve();
    processor.calls.splice(0, 1);
    await settle();

    session.cancel();
    await running;

    const state = session.getState();
    expect(processor.cancelled).toBe(1);
    expect(state.batch).toBe('cancelled');
    expect(state.items.map((item) => item.status)).toEqual(['done', 'cancelled', 'cancelled']);
    expect(readyItems(state)).toHaveLength(1);
  });

  it('marks results stale when a setting changes, and runs again on a click only (A13)', async () => {
    const { session, processor, timers } = await batch(2);
    const first = session.run();
    await settle();
    processor.answerAll();
    await first;

    session.update({ quality: 50 });

    expect(timers).toHaveLength(0);
    expect(session.getState().batch).toBe('idle');
    expect(readyItems(session.getState())).toEqual([]);
    void session.run();
    await settle();
    expect(processor.calls).toHaveLength(2);
  });

  it('opens one image of the list in the comparison, and goes back (A12)', async () => {
    const { session, processor } = await batch(2);
    const id = session.getState().items[1]?.id;

    session.focus(id);
    await settle();
    expect(viewOf(session.getState())).toBe('single');
    expect(shownItem(session.getState())?.id).toBe(id);
    expect(processor.calls).toHaveLength(1);

    session.focus(undefined);
    expect(viewOf(session.getState())).toBe('batch');
  });

  it('becomes one image again when all others are removed (A15)', async () => {
    const { session, processor } = await batch(2);

    session.remove(session.getState().items[0]?.id ?? 0);
    await settle();

    expect(viewOf(session.getState())).toBe('single');
    expect(processor.calls).toHaveLength(1);
  });

  it('adds 100 images at most, and counts those left out (E9)', async () => {
    const { session } = setup();
    const many = Array.from({ length: 101 }, (_, index) => photo(`p${String(index)}.jpg`, 10, 10));

    await session.add(many);

    expect(session.getState().items).toHaveLength(100);
    expect(session.getState().leftOut).toBe(1);
  });

  it('zips the fresh results with unique names (point 7)', async () => {
    const { session, processor } = setup();
    await session.add([photo('a.jpg'), photo('a.png'), photo('b.jpg')]);
    const running = session.run();
    await settle();
    processor.answerAll({ format: 'webp' });
    await settle();
    processor.answerAll({ format: 'webp' });
    await running;

    const names = Object.keys(unzipSync(session.zip())).sort();

    expect(names).toEqual(['a (2).webp', 'a.webp', 'b.webp']);
  });

  it('cannot zip without results (E13)', () => {
    const { session } = setup();

    expect(() => session.zip()).toThrow(expect.objectContaining({ code: 'zip-failed' }) as Error);
  });

  it('forgets everything on clear, and stops what runs', async () => {
    const { session, processor } = await batch(2);
    void session.run();
    await settle();

    session.clear();
    await settle();

    expect(session.getState().items).toEqual([]);
    expect(processor.cancelled).toBe(1);
    expect(session.getState().batch).toBe('idle');
  });

  it('takes and encodes nothing more once the page has closed', async () => {
    const { session, processor } = setup();
    const adding = session.add([photo('late.jpg')]);

    session.close();
    await adding;
    await session.add([photo('later.jpg')]);
    await settle();

    expect(session.getState().items).toEqual([]);
    expect(processor.calls).toHaveLength(0);
  });

  it('opens again after a close (effects run twice in development)', async () => {
    const { session, processor } = setup();
    session.close();
    session.open();

    await session.add([photo('photo.jpg')]);
    await settle();

    expect(processor.calls).toHaveLength(1);
  });

  it('lets a batch carry on when images are added during it (point 9)', async () => {
    const { session, processor } = await batch(2);
    const running = session.run();
    await settle();

    await session.add([photo('late.jpg')]);
    expect(session.getState().batch).toBe('running');
    while (processor.calls.length > 0) {
      processor.answerAll();
      await settle();
    }
    await running;

    const state = session.getState();
    expect(state.batch).toBe('done');
    expect(state.items.at(-1)?.status).toBe('idle');
    expect(state.items.filter((item) => needsRun(state, item))).toHaveLength(1);
  });

  it('counts the progress without an image removed while it waits', async () => {
    const { session, processor } = await batch(3);
    void session.run();
    await settle();

    session.remove(session.getState().items[2]?.id ?? 0);
    processor.answerAll();
    await settle();

    const state = session.getState();
    expect(state.runIds).toHaveLength(2);
    expect(finishedCount(state)).toBe(2);
    expect(state.batch).toBe('done');
  });

  it('keeps the quality each result was written with', async () => {
    const { session, processor } = await batch(2);
    const running = session.run();
    await settle();
    processor.answerAll();
    await running;

    session.update({ quality: 40 });

    expect(session.getState().items.map((item) => item.quality)).toEqual([80, 80]);
  });

  it('shows the comparison when only one valid image is left (A15)', async () => {
    const { session } = setup();
    await session.add([photo('a.jpg'), photo('b.jpg'), new File(['%PDF'], 'notes.pdf')]);
    expect(viewOf(session.getState())).toBe('batch');

    session.remove(session.getState().items[0]?.id ?? 0);

    expect(viewOf(session.getState())).toBe('single');
    expect(shownItem(session.getState())?.file.name).toBe('b.jpg');
  });
});

const STANDARD = {
  maxBytes: 50 * 1024 * 1024,
  maxPixels: 50_000_000,
  maxOutputSide: 8192,
  maxSvgBytes: 2 * 1024 * 1024,
  maxFiles: 100,
  maxTotalBytes: 1024 * 1024 * 1024,
  timeoutMs: 30_000,
};

describe('ImageOptimizerSession, limits', () => {
  it('refuses a file over the limit with its reason (E2)', async () => {
    const tools = setup();
    const small = new ImageLimits({ ...STANDARD, maxBytes: 10 });
    const session = new ImageOptimizerSession({
      processor: tools.processor,
      svg: tools.svg,
      limits: small,
    });

    await session.add([new File([forgedPng([])], 'big.png')]);

    expect(session.getState().refusals[0]?.code).toBe('too-heavy');
  });
});
