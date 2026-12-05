import type { OutputFormat, SizeRule } from './EncodeSettings';
import type { EncoderRouter } from './EncoderRouter';
import { ImageError } from './ImageError';
import type { SourceFormat } from './ImageInspector';
import type { ImageLimits } from './ImageLimits';
import { ImageSignature, type ByteSource, type ImageSize } from './ImageSignature';
import { ImageTraitsReader } from './ImageTraits';
import { MetadataStripper } from './MetadataStripper';
import { ResizePlan, type DrawPlan } from './ResizePlan';
import { ResultChooser } from './ResultChooser';

/** An image decoded by the browser, the right way up. */
export interface DecodedImage extends ImageSize {
  close(): void;
}

/**
 * Decodes and draws images; implemented with the browser's canvas in the worker. `S` is what it
 * decodes (a file, pixels drawn by the page), `R` what it draws into (an off-screen canvas).
 */
export interface ImageRenderer<S, R> {
  /** Applies the EXIF orientation and converts the colours to sRGB. */
  decode(source: S): Promise<DecodedImage>;
  /** Draws the part of the plan at its size, on `background` when given (JPEG). */
  render(image: DecodedImage, plan: DrawPlan, background: string | undefined): Promise<R>;
  release(rendered: R): void;
}

/** One image to write. */
export interface PipelineJob<S> {
  readonly source: S;
  readonly sourceFormat: SourceFormat;
  /** The file itself, to keep it cleaned when re-encoding only adds weight (A3). */
  readonly original: ByteSource | undefined;
  readonly output: OutputFormat;
  readonly quality: number;
  readonly size: SizeRule;
  /** `#RRGGBB`, what transparent areas become in a JPEG. */
  readonly background: string;
  /** Only a vector drawing may be enlarged. */
  readonly enlarge: boolean;
}

export interface PipelineResult {
  readonly bytes: Uint8Array;
  readonly format: OutputFormat;
  readonly width: number;
  readonly height: number;
  /** Size of the source, upright. */
  readonly sourceWidth: number;
  readonly sourceHeight: number;
  /** The original was kept, cleaned of its metadata (A3). */
  readonly kept: boolean;
  /** The result weighs more than the original (the user changed its format or size). */
  readonly heavier: boolean;
  /** The original was animated: only its first frame was written (A7). */
  readonly animated: boolean;
}

export interface PipelineHooks {
  /** A WebAssembly encoder is about to download (A4): the page says so. */
  readonly encoderLoading?: (format: OutputFormat) => void;
}

/** Where EXIF lies in a JPEG: its first bytes. */
const HEAD_BYTES = 128 * 1024;

async function bytesOf(source: ByteSource, end = source.size): Promise<Uint8Array> {
  return new Uint8Array(await source.slice(0, end).arrayBuffer());
}

/**
 * Writes one image (spec § 4.3): decode, plan the size, draw, encode with the encoder of the
 * format, check that the result really is that format, then keep the original instead when
 * that is lighter and changes nothing visible. Every step runs in the worker.
 */
export class ImagePipeline<S, R> {
  constructor(
    private readonly renderer: ImageRenderer<S, R>,
    private readonly router: EncoderRouter<R>,
    private readonly limits: ImageLimits,
  ) {}

  writable(): Set<OutputFormat> {
    return this.router.writable();
  }

  /**
   * @throws ImageError `unreadable`, `encode-failed` or `encoder-unavailable`.
   */
  async process(job: PipelineJob<S>, hooks: PipelineHooks = {}): Promise<PipelineResult> {
    const decoded = await this.renderer.decode(job.source).catch((cause: unknown) => {
      throw new ImageError('unreadable', 'The browser could not decode the image', { cause });
    });
    const source = { width: decoded.width, height: decoded.height };
    const plan = ResizePlan.plan(source, job.size, {
      enlarge: job.enlarge,
      maxSide: this.limits.maxOutputSide,
      maxPixels: this.limits.maxPixels,
    });
    let rendered: R;
    try {
      rendered = await this.renderer.render(
        decoded,
        plan,
        job.output === 'jpeg' ? job.background : undefined,
      );
    } catch (cause) {
      throw new ImageError('encode-failed', 'The image could not be drawn', { cause });
    } finally {
      decoded.close();
    }
    const bytes = await this.encode(rendered, job, hooks);
    const result = {
      format: job.output,
      width: plan.width,
      height: plan.height,
      sourceWidth: source.width,
      sourceHeight: source.height,
    };
    if (job.original === undefined) {
      return { ...result, bytes, kept: false, heavier: false, animated: false };
    }
    // A JPEG says its orientation in its head; the other formats are read whole.
    const original = await bytesOf(
      job.original,
      job.sourceFormat === 'jpeg' ? HEAD_BYTES : job.original.size,
    );
    const traits = ImageTraitsReader.read(original, job.sourceFormat);
    const outcome = ResultChooser.choose({
      source: job.sourceFormat,
      originalBytes: job.original.size,
      output: job.output,
      encodedBytes: bytes.length,
      resized: ResizePlan.changesSize(source, plan),
      orientation: traits.orientation,
      animated: traits.animated,
    });
    const encoded = { ...result, bytes, kept: false, animated: traits.animated };
    if (outcome.use === 'encoded') {
      return { ...encoded, heavier: outcome.heavier };
    }
    try {
      const whole = job.sourceFormat === 'jpeg' ? await bytesOf(job.original) : original;
      // `choose` keeps only a format the stripper handles, unchanged by the settings.
      const cleaned = MetadataStripper.strip(whole, job.output as 'jpeg' | 'png' | 'webp');
      return { ...result, bytes: cleaned, kept: true, heavier: false, animated: false };
    } catch {
      // An original the stripper cannot walk: the encoded result is clean, give it instead.
      return { ...encoded, heavier: true };
    }
  }

  private async encode(
    rendered: R,
    job: PipelineJob<S>,
    hooks: PipelineHooks,
  ): Promise<Uint8Array> {
    try {
      if (this.router.needsLoading(job.output)) {
        hooks.encoderLoading?.(job.output);
      }
      const encoder = await this.router.encoderFor(job.output);
      let bytes: Uint8Array;
      try {
        bytes = await encoder.encode(rendered, job.quality);
      } catch (cause) {
        throw new ImageError('encode-failed', 'The encoder failed', { cause, format: job.output });
      }
      // A browser asked for a format it does not write answers PNG without an error.
      if (ImageSignature.detect(bytes) !== job.output) {
        throw new ImageError('encode-failed', 'The encoder wrote another format', {
          format: job.output,
        });
      }
      return bytes;
    } finally {
      this.renderer.release(rendered);
    }
  }
}
