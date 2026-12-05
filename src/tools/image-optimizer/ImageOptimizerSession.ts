import { ZipBundle } from '../../engines/archive/ZipBundle';
import {
  DEFAULT_SETTINGS,
  OUTPUT_FORMATS,
  type EncodeSettings,
  type OutputFormat,
} from '../../engines/image/EncodeSettings';
import { ImageError } from '../../engines/image/ImageError';
import { ImageInspector, type InspectedImage } from '../../engines/image/ImageInspector';
import { ImageLimits } from '../../engines/image/ImageLimits';
import { ImageOutputName } from '../../engines/image/ImageOutputName';
import type { PipelineResult } from '../../engines/image/ImagePipeline';
import type { ImageProcessor, ProcessSource } from '../../engines/image/ImageProcessor';
import type { ImageSize } from '../../engines/image/ImageSignature';
import { OutputFormats } from '../../engines/image/OutputFormats';
import { ResizePlan, type DrawPlan } from '../../engines/image/ResizePlan';
import { TaskQueue } from '../../engines/shared/TaskQueue';

/** Draws an SVG as an image, in the page (a worker cannot), at the size of the plan. */
export interface SvgDrawer {
  draw(file: Blob, size: ImageSize, plan: DrawPlan): Promise<ImageBitmap>;
}

export type ItemStatus =
  /** Refused at the door: not an image, too heavy… (E11). Final. */
  'refused' | 'idle' | 'waiting' | 'running' | 'done' | 'failed' | 'cancelled';

/** One file of the session. */
export interface ImageItem {
  readonly id: number;
  readonly file: File;
  /** Format and size read before decoding; `undefined` when refused. */
  readonly image: InspectedImage | undefined;
  readonly status: ItemStatus;
  /** The refusal or the failure. */
  readonly error: ImageError | undefined;
  /** The last result, maybe made with older settings (see `isFresh`). */
  readonly result: PipelineResult | undefined;
  /** The quality the last result was written with (the setting may have moved since). */
  readonly quality?: number;
  /** The settings version of the last result or failure. */
  readonly version: number | undefined;
}

export type BatchStatus = 'idle' | 'running' | 'done' | 'cancelled';

export interface OptimizerState {
  readonly items: readonly ImageItem[];
  readonly settings: EncodeSettings;
  /** Goes up whenever a setting that changes the pixels changes. */
  readonly version: number;
  /** Formats that can be written here, failed encoders taken out (E14). */
  readonly writable: ReadonlySet<OutputFormat>;
  /** The item shown alone from a batch (A12). */
  readonly focus: number | undefined;
  readonly batch: BatchStatus;
  /** Items of the last run, for "k of N". */
  readonly runIds: readonly number[];
  /** A WebAssembly encoder downloading (A4). */
  readonly preparing: OutputFormat | undefined;
  /** Files left out of the last addition (E9). */
  readonly leftOut: number;
  /** Files refused when nothing else was given: the screen stays empty, with their reasons. */
  readonly refusals: readonly ImageError[];
}

export type OptimizerView = 'empty' | 'single' | 'batch';

/** Wait after a change of setting before encoding again (spec § 2.1, point 6). */
export const PREVIEW_DELAY_MS = 300;

const FINISHED = new Set<ItemStatus>(['done', 'failed', 'cancelled']);

/** Which screen the state shows: empty, one image compared, or the list. */
export function viewOf(state: OptimizerState): OptimizerView {
  if (!state.items.some((item) => item.status !== 'refused')) {
    return 'empty';
  }
  return state.focus !== undefined || state.items.length === 1 ? 'single' : 'batch';
}

/** Whether a file is an image the tool can work on (not refused at the door). */
const isValid = (item: ImageItem): boolean => item.status !== 'refused';

/** The item of the comparison: the focused one, or the only one. */
export function shownItem(state: OptimizerState): ImageItem | undefined {
  if (viewOf(state) !== 'single') {
    return undefined;
  }
  return state.items.find((item) => item.id === state.focus) ?? state.items[0];
}

/** Whether the item's result was made with the current settings. */
export function isFresh(state: OptimizerState, item: ImageItem): boolean {
  return item.status === 'done' && item.version === state.version && item.result !== undefined;
}

/**
 * Whether "Optimize N images" still has to encode the item: valid, and neither a fresh result
 * nor a failure with the current settings (a failed image is not tried again for nothing).
 */
export function needsRun(state: OptimizerState, item: ImageItem): boolean {
  if (item.status === 'refused' || isFresh(state, item)) {
    return false;
  }
  return !(item.status === 'failed' && item.version === state.version);
}

/** Results that can be downloaded: fresh and complete. */
export function readyItems(state: OptimizerState): ImageItem[] {
  return state.items.filter((item) => isFresh(state, item));
}

export interface SessionOptions {
  readonly processor: ImageProcessor;
  readonly svg: SvgDrawer;
  readonly limits?: ImageLimits;
  /** Timers, replaced by fakes in tests. */
  readonly schedule?: (work: () => void, delayMs: number) => () => void;
}

const defaultSchedule = (work: () => void, delayMs: number): (() => void) => {
  const timer = setTimeout(work, delayMs);
  return () => {
    clearTimeout(timer);
  };
};

/**
 * Application layer of the image tool (spec § 2): checks the files, keeps the settings, encodes
 * one image as soon as it comes (and again after each change, 300 ms later, the last one only),
 * runs a batch two images at a time on a click, cancels it, builds the ZIP. Nothing is sent or
 * stored: results live in memory until the page closes.
 */
export class ImageOptimizerSession {
  private state: OptimizerState;
  private readonly listeners = new Set<() => void>();
  private readonly limits: ImageLimits;
  private readonly inspector: ImageInspector;
  private readonly schedule: NonNullable<SessionOptions['schedule']>;
  private readonly unavailable = new Set<OutputFormat>();
  private nextId = 1;
  private previewToken = 0;
  private runToken = 0;
  private cancelPreview: (() => void) | undefined;
  /** Set when the page closes: late answers and late additions are dropped. */
  private closed = false;

  constructor(private readonly options: SessionOptions) {
    this.limits = options.limits ?? ImageLimits.standard();
    this.inspector = new ImageInspector(this.limits);
    this.schedule = options.schedule ?? defaultSchedule;
    this.state = {
      items: [],
      settings: DEFAULT_SETTINGS,
      version: 1,
      writable: new Set(OUTPUT_FORMATS),
      focus: undefined,
      batch: 'idle',
      runIds: [],
      preparing: undefined,
      leftOut: 0,
      refusals: [],
    };
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): OptimizerState {
    return this.state;
  }

  /** Asks the worker which formats it writes; until then, all are offered. */
  async probe(): Promise<void> {
    try {
      const writable = await this.options.processor.writable();
      this.set({ writable: this.withoutFailed(writable) });
    } catch {
      // The worker will say again on the first image; keep the optimistic list.
    }
  }

  /** Settings of an address (alias preset), before any file. */
  start(settings: EncodeSettings): void {
    this.set({ settings, version: this.state.version + 1 });
  }

  /** Adds dropped, picked or pasted files; one valid image is encoded at once (A8). */
  async add(files: readonly File[]): Promise<void> {
    if (this.isClosed()) {
      return;
    }
    const present = this.state.items.filter((item) => item.status !== 'refused');
    const admission = this.limits.admit(
      present.length,
      present.reduce((total, item) => total + item.file.size, 0),
      files.map((file) => file.size),
    );
    const admitted = files.slice(0, admission.accepted);
    const checked = await Promise.all(admitted.map((file) => this.check(file)));
    if (this.isClosed()) {
      return;
    }
    const items = [...this.state.items, ...checked];
    if (!items.some((item) => item.status !== 'refused')) {
      // Nothing valid: back to the empty screen, saying why (E1 to E3, E7).
      this.set({
        items: [],
        leftOut: admission.leftOut,
        refusals: checked.flatMap((item) => (item.error === undefined ? [] : [item.error])),
      });
      return;
    }
    // A batch under way carries on; the new images wait for the next run (A13).
    const batch = this.state.batch === 'running' ? 'running' : 'idle';
    this.set({ items, leftOut: admission.leftOut, refusals: [], batch });
    this.previewShown();
  }

  /** The trash of a line, or the cross of the file (A9, A15). */
  remove(id: number): void {
    let items = this.state.items.filter((item) => item.id !== id);
    const valid = items.filter(isValid);
    if (valid.length === 0) {
      this.clear();
      return;
    }
    // One image left: its comparison, without the refused lines that only made sense in a list.
    if (valid.length === 1) {
      items = valid;
    }
    this.set({
      items,
      focus: this.state.focus === id ? undefined : this.state.focus,
      // The progress counts only the images still there.
      runIds: this.state.runIds.filter((runId) => runId !== id),
      refusals: [],
    });
    this.previewShown();
  }

  /** Forgets every file and stops what runs. */
  clear(): void {
    this.cancelPreview?.();
    this.runToken += 1;
    this.previewToken += 1;
    this.options.processor.cancelAll();
    this.set({
      items: [],
      focus: undefined,
      batch: 'idle',
      runIds: [],
      leftOut: 0,
      refusals: [],
      preparing: undefined,
    });
  }

  /** Read through a method: the page may close while an addition or an image is awaited. */
  private isClosed(): boolean {
    return this.closed;
  }

  /** The page opens (again, in development, where React runs its effects twice). */
  open(): void {
    this.closed = false;
  }

  /** The page closes: everything is dropped, and nothing more is taken or encoded. */
  close(): void {
    this.closed = true;
    this.clear();
  }

  /** Opens one image of the batch in the comparison, or goes back to the list (A12). */
  focus(id: number | undefined): void {
    this.set({ focus: id });
    this.previewShown();
  }

  /**
   * Changes settings. The suffix only renames; anything else makes the results stale: one
   * image is encoded again after a short pause, a batch waits for a click (A13).
   */
  update(change: Partial<EncodeSettings>): void {
    const settings = { ...this.state.settings, ...change };
    const pixels = Object.keys(change).some((key) => key !== 'suffix');
    this.set({
      settings,
      version: pixels ? this.state.version + 1 : this.state.version,
      batch: pixels && this.state.batch !== 'running' ? 'idle' : this.state.batch,
    });
    if (pixels && viewOf(this.state) === 'single') {
      this.cancelPreview?.();
      this.cancelPreview = this.schedule(() => {
        this.cancelPreview = undefined;
        this.previewShown();
      }, PREVIEW_DELAY_MS);
    }
  }

  /** "Optimize N images": every valid image without a fresh result, two at a time. */
  async run(): Promise<void> {
    const token = ++this.runToken;
    const targets = this.state.items.filter((item) => needsRun(this.state, item));
    const ids = new Set(targets.map((item) => item.id));
    this.set({
      batch: 'running',
      runIds: [...ids],
      items: this.state.items.map((item) =>
        ids.has(item.id) ? { ...item, status: 'waiting' as const } : item,
      ),
    });
    const queue = new TaskQueue(2);
    await Promise.all(
      [...ids].map((id) =>
        queue.run(async () => {
          if (token === this.runToken) {
            await this.encode(id, () => token === this.runToken);
          }
        }),
      ),
    );
    if (token === this.runToken) {
      this.set({ batch: 'done' });
    }
  }

  /** Stops the batch: what is done stays, the rest is marked cancelled (A14). */
  cancel(): void {
    this.runToken += 1;
    this.options.processor.cancelAll();
    this.set({
      batch: 'cancelled',
      preparing: undefined,
      items: this.state.items.map((item) =>
        item.status === 'waiting' || item.status === 'running'
          ? { ...item, status: 'cancelled' as const }
          : item,
      ),
    });
  }

  /** The output name of an item, with the current suffix. */
  outputName(item: ImageItem): string {
    const format = item.result?.format ?? 'png';
    return ImageOutputName.for(item.file.name, format, this.state.settings.suffix);
  }

  /**
   * One ZIP of every fresh result, names made unique.
   * @throws ImageError `zip-failed` (E13).
   */
  zip(): Uint8Array {
    const files = readyItems(this.state).map((item) => ({
      name: this.outputName(item),
      bytes: item.result?.bytes ?? new Uint8Array(),
    }));
    try {
      return new ZipBundle().pack(files);
    } catch (cause) {
      throw new ImageError('zip-failed', 'The ZIP could not be built', { cause });
    }
  }

  private async check(file: File): Promise<ImageItem> {
    const id = this.nextId++;
    const base = { id, file, result: undefined, version: undefined };
    try {
      const image = await this.inspector.inspect(file);
      return { ...base, image, status: 'idle', error: undefined };
    } catch (error) {
      const refusal =
        error instanceof ImageError
          ? error
          : new ImageError('unreadable', 'The file could not be read', { fileName: file.name });
      return { ...base, image: undefined, status: 'refused', error: refusal };
    }
  }

  /** Encodes the image of the comparison when its result is missing or stale. */
  private previewShown(): void {
    const item = shownItem(this.state);
    const inBatch =
      this.state.batch === 'running' && (item?.status === 'running' || item?.status === 'waiting');
    if (item === undefined || item.version === this.state.version || inBatch) {
      return;
    }
    const token = ++this.previewToken;
    void this.encode(item.id, () => token === this.previewToken);
  }

  /** Encodes one item; `current` says whether its result still matters when it comes. */
  private async encode(id: number, current: () => boolean): Promise<void> {
    const item = this.state.items.find((candidate) => candidate.id === id);
    if (this.isClosed() || item?.image === undefined) {
      return;
    }
    const { image } = item;
    const version = this.state.version;
    const { settings } = this.state;
    this.patch(id, { status: 'running' });
    try {
      const output = OutputFormats.resolve(image.format, settings.format, this.state.writable);
      const source = await this.sourceOf(item.file, image);
      const result = await this.options.processor.process(
        {
          source,
          sourceFormat: image.format,
          output: output.format,
          quality: settings.quality,
          size: image.format === 'svg' ? { kind: 'original' } : settings.size,
          background: settings.background,
          enlarge: false,
        },
        {
          encoderLoading: (format) => {
            this.set({ preparing: format });
          },
        },
      );
      if (current() && !this.isClosed()) {
        this.patch(id, {
          status: 'done',
          result,
          error: undefined,
          version,
          quality: settings.quality,
        });
      }
    } catch (caught) {
      const error =
        caught instanceof ImageError
          ? caught.named(item.file.name)
          : new ImageError('encode-failed', 'The image could not be written', {
              fileName: item.file.name,
            });
      if (error.code === 'encoder-unavailable' && error.format !== undefined) {
        this.unavailable.add(error.format);
        this.set({ writable: this.withoutFailed(this.state.writable) });
      }
      if (!this.isClosed() && (current() || error.code === 'cancelled')) {
        const status = error.code === 'cancelled' ? 'cancelled' : 'failed';
        this.patch(id, { status, error, version });
      }
    } finally {
      if (this.state.preparing !== undefined) {
        this.set({ preparing: undefined });
      }
    }
  }

  /** The file itself, or an SVG drawn by the page at the size of the settings (A6). */
  private async sourceOf(file: File, image: InspectedImage): Promise<ProcessSource> {
    if (image.format !== 'svg') {
      return { kind: 'file', file };
    }
    const plan = ResizePlan.plan(image.size, this.state.settings.size, {
      enlarge: true,
      maxSide: this.limits.maxOutputSide,
      maxPixels: this.limits.maxPixels,
    });
    try {
      return { kind: 'pixels', image: await this.options.svg.draw(file, image.size, plan) };
    } catch (cause) {
      throw new ImageError('svg-unreadable', 'The browser could not draw the SVG', { cause });
    }
  }

  private withoutFailed(formats: ReadonlySet<OutputFormat>): Set<OutputFormat> {
    return new Set([...formats].filter((format) => !this.unavailable.has(format)));
  }

  private patch(id: number, change: Partial<ImageItem>): void {
    this.set({
      items: this.state.items.map((item) => (item.id === id ? { ...item, ...change } : item)),
    });
  }

  private set(change: Partial<OptimizerState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) {
      listener();
    }
  }
}

/** Items of the last run that are over, for "k of N" (A14). */
export function finishedCount(state: OptimizerState): number {
  const ids = new Set(state.runIds);
  return state.items.filter((item) => ids.has(item.id) && FINISHED.has(item.status)).length;
}
