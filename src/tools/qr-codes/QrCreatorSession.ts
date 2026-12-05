import { ImageSignature } from '../../engines/image/ImageSignature';
import { ErrorCorrection, type ErrorCorrectionLevel } from '../../engines/qr/ErrorCorrection';
import type { FieldIssue } from '../../engines/qr/FieldIssue';
import type { HexColor } from '../../engines/qr/HexColor';
import type { ContentKind } from '../../engines/qr/QrContent';
import { QrCapacity } from '../../engines/qr/QrCapacity';
import type { QrEncoder } from '../../engines/qr/QrEncoder';
import { QrError } from '../../engines/qr/QrError';
import { QrLimits } from '../../engines/qr/QrLimits';
import type { QrMatrix } from '../../engines/qr/QrMatrix';
import { QrPayload } from '../../engines/qr/QrPayload';
import { QrRasterizer, type RasterizedQr } from '../../engines/qr/QrRasterizer';
import { MAX_MARGIN, QrStyle, type LogoSize } from '../../engines/qr/QrStyle';
import { QrSvgWriter } from '../../engines/qr/QrSvgWriter';
import type {
  ReadabilityCheck,
  ReadabilityFix,
  ReadabilityResult,
} from '../../engines/qr/ReadabilityCheck';
import type { RgbaImage } from '../../engines/qr/RgbaImage';
import { contentOf, EMPTY_FORMS, type ContentForms } from './contentForms';

/** A logo the page has redrawn (at most 512 px, metadata gone), never the original file. */
export interface PreparedLogo {
  readonly name: string;
  /** The redrawn PNG, base64, for the SVG file. */
  readonly pngBase64: string;
  /** The redrawn picture, for the canvas. */
  readonly picture: CanvasImageSource;
}

/** A code drawn by the page: the pixels to check, and the PNG to save. */
export interface PaintedQr {
  readonly pixels: RgbaImage;
  png(): Promise<Blob>;
}

/** Presentation side: canvas drawing, which the engine cannot do. */
export interface QrPainter {
  /** Adds the logo's picture to the engine's pixels. */
  paint(raster: RasterizedQr, logo: PreparedLogo | undefined): Promise<PaintedQr>;
}

export interface LogoDrawer {
  /** Redraws a checked image file as a PNG of at most 512 px. */
  draw(file: File): Promise<PreparedLogo>;
}

export type CreatorOutcome =
  /** E1: nothing typed yet. */
  | { readonly status: 'empty' }
  /** E3: fields to correct. */
  | { readonly status: 'invalid'; readonly issues: readonly FieldIssue[] }
  /** E2: over the capacity of version 40 at the chosen level. */
  | { readonly status: 'too-long'; readonly bytes: number; readonly maxBytes: number }
  | {
      readonly status: 'ready';
      readonly text: string;
      readonly svg: string;
      /** Above version 10: a remark, not an error. */
      readonly dense: boolean;
    };

/** `pending` while the read-back runs (or waits for typing to pause). */
export type CheckState = { readonly status: 'pending' } | ReadabilityResult;

export interface CreatorState {
  readonly kind: ContentKind;
  readonly forms: ContentForms;
  /** The level picked by the user; kept while a logo forces H. */
  readonly chosenCorrection: ErrorCorrectionLevel;
  /** The level actually used. */
  readonly correction: ErrorCorrectionLevel;
  readonly style: QrStyle;
  /** The size picked for the logo, kept while there is none. */
  readonly logoSize: Exclude<LogoSize, 'none'>;
  readonly logoName: string | undefined;
  /** The redrawn logo (PNG, base64), for its thumbnail. */
  readonly logoPng: string | undefined;
  /** Side of the saved PNG, in pixels. */
  readonly pngSide: number;
  /** The smallest PNG that holds the code (one pixel per module), for a ready code. */
  readonly minPngSide: number | undefined;
  readonly outcome: CreatorOutcome;
  /** Only for a ready code. */
  readonly check: CheckState | undefined;
}

export type Schedule = (task: () => void, delayMs: number) => () => void;

export interface CreatorDependencies {
  readonly encoder: QrEncoder;
  readonly checker: ReadabilityCheck;
  readonly painter: QrPainter;
  readonly logoDrawer: LogoDrawer;
  readonly limits?: QrLimits;
  readonly schedule?: Schedule;
}

/** Default side of the saved PNG (D-043). */
export const PNG_SIDE = 1024;
/** The read-back reads the PNG as saved, scaled down to this side when larger (spec point 4). */
export const CHECK_MAX_SIDE = 1024;
/** Typing pause before the read-back (spec point 3). */
export const CHECK_DELAY_MS = 150;
const LOGO_TYPES = new Set(['png', 'jpeg', 'webp']);

const defaultSchedule: Schedule = (task, delayMs) => {
  const timer = setTimeout(task, delayMs);
  return () => {
    clearTimeout(timer);
  };
};

/**
 * Application layer of "Create": the forms of every template (kept during the visit), the
 * style, the logo, the encoding and the read-back. No React here, so the whole behaviour is
 * tested without a browser; drawing on a canvas is the painter's job.
 */
export class QrCreatorSession {
  private kind: ContentKind = 'text';
  private forms: ContentForms = EMPTY_FORMS;
  private chosenCorrection: ErrorCorrectionLevel = ErrorCorrection.DEFAULT;
  private colors = QrStyle.standard();
  private logoSize: Exclude<LogoSize, 'none'> = 'medium';
  private logo: PreparedLogo | undefined;
  private matrix: QrMatrix | undefined;
  private check: CheckState | undefined;
  private pngSide = PNG_SIDE;
  private painted: { revision: number; side: number; painted: Promise<PaintedQr> } | undefined;
  private revision = 0;
  private cancelCheck: () => void = () => undefined;
  private state: CreatorState;
  private readonly listeners = new Set<() => void>();
  private readonly rasterizer = new QrRasterizer();
  private readonly svgWriter = new QrSvgWriter();
  private readonly limits: QrLimits;
  private readonly schedule: Schedule;

  constructor(private readonly deps: CreatorDependencies) {
    this.limits = deps.limits ?? QrLimits.standard();
    this.schedule = deps.schedule ?? defaultSchedule;
    this.state = this.recompute();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): CreatorState {
    return this.state;
  }

  setKind(kind: ContentKind): void {
    this.kind = kind;
    this.changed();
  }

  /** Changes some fields of a form; the other forms stay as they are (spec A3). */
  setForm<K extends ContentKind>(kind: K, change: Partial<ContentForms[K]>): void {
    this.forms = { ...this.forms, [kind]: { ...this.forms[kind], ...change } };
    this.changed();
  }

  /** Opens a template with the fields of a code that was read (A13). */
  load(kind: ContentKind, change: Partial<ContentForms>): void {
    this.forms = { ...this.forms, ...change };
    this.kind = kind;
    this.changed();
  }

  setCorrection(level: ErrorCorrectionLevel): void {
    this.chosenCorrection = level;
    this.changed();
  }

  setColors(colors: { foreground?: HexColor; background?: HexColor }): void {
    this.colors = this.colors.with(colors);
    this.changed();
  }

  /** Margin in modules, kept between 0 and 10 (spec A5). */
  setMargin(modules: number): void {
    const margin = Number.isFinite(modules) ? Math.round(modules) : 0;
    this.colors = this.colors.with({ marginModules: Math.min(Math.max(margin, 0), MAX_MARGIN) });
    this.changed();
  }

  /** Side of the saved PNG, kept within the limits (128 to 4 096 px, D-043). */
  setPngSide(side: number): void {
    const { minPngSide, maxPngSide } = this.limits;
    const rounded = Number.isFinite(side) ? Math.round(side) : minPngSide;
    this.pngSide = Math.min(Math.max(rounded, minPngSide), maxPngSide);
    this.changed();
  }

  setLogoSize(size: Exclude<LogoSize, 'none'>): void {
    this.logoSize = size;
    this.changed();
  }

  /**
   * Checks an image by its content (PNG, JPEG or WebP; 2 MB; 4 096 px), then has it redrawn.
   * @throws QrError `logo-not-an-image`, `image-unreadable` (no size found), `logo-too-large`
   * or `logo-too-many-pixels` (E5).
   */
  async addLogo(file: File): Promise<void> {
    const { format, size } = await ImageSignature.inspect(file);
    if (format === undefined || !LOGO_TYPES.has(format)) {
      throw new QrError('logo-not-an-image', 'Not a PNG, JPEG or WebP image', {
        fileName: file.name,
      });
    }
    if (size === undefined) {
      throw new QrError('image-unreadable', 'The size of the image could not be read', {
        fileName: file.name,
      });
    }
    this.limits.assertLogo(file.size, size, file.name);
    this.logo = await this.deps.logoDrawer.draw(file);
    this.changed();
  }

  /** Back to the level chosen before the logo (spec A7). */
  removeLogo(): void {
    this.logo = undefined;
    this.changed();
  }

  /** The one-click correction of an unreadable code (spec A6). */
  applyFix(fix: ReadabilityFix): void {
    const smaller = QrStyle.smallerLogo(this.logoSize);
    switch (fix) {
      case 'shrink-logo':
        if (smaller !== undefined && smaller !== 'none') {
          this.logoSize = smaller;
        }
        break;
      case 'remove-logo':
        this.logo = undefined;
        break;
      case 'default-colors': {
        const { foreground, background } = QrStyle.standard();
        this.colors = this.colors.with({ foreground, background });
        break;
      }
      case 'default-margin':
        this.colors = this.colors.with({ marginModules: QrStyle.standard().marginModules });
        break;
      case 'raise-correction':
        this.chosenCorrection = 'H';
        break;
    }
    this.changed();
  }

  /** The PNG of the code as shown, without metadata. @throws QrError `export-failed` (E6). */
  async exportPng(): Promise<Blob> {
    try {
      return await (await this.paint(this.pngSide)).png();
    } catch (error) {
      throw new QrError('export-failed', 'The image could not be created', { cause: error });
    }
  }

  /** The SVG of the code as shown. */
  exportSvg(): string {
    if (this.state.outcome.status !== 'ready') {
      throw new QrError('content-empty', 'There is no code to save');
    }
    return this.state.outcome.svg;
  }

  /** Stops a read-back that has not started yet (page closed). */
  dispose(): void {
    this.cancelCheck();
  }

  private style(): QrStyle {
    return this.colors.with({ logoSize: this.logo === undefined ? 'none' : this.logoSize });
  }

  private correction(): ErrorCorrectionLevel {
    return ErrorCorrection.effective(this.chosenCorrection, { hasLogo: this.logo !== undefined });
  }

  private changed(): void {
    this.revision += 1;
    this.painted = undefined;
    this.cancelCheck();
    this.state = this.recompute();
    if (this.state.outcome.status === 'ready') {
      const revision = this.revision;
      const text = this.state.outcome.text;
      this.cancelCheck = this.schedule(() => {
        void this.runCheck(revision, text);
      }, CHECK_DELAY_MS);
    }
    this.emit();
  }

  private recompute(): CreatorState {
    const outcome = this.encode();
    this.check = outcome.status === 'ready' ? { status: 'pending' } : undefined;
    return this.snapshot(outcome);
  }

  private snapshot(outcome: CreatorOutcome): CreatorState {
    return {
      kind: this.kind,
      forms: this.forms,
      chosenCorrection: this.chosenCorrection,
      correction: this.correction(),
      style: this.style(),
      logoSize: this.logoSize,
      logoName: this.logo?.name,
      logoPng: this.logo?.pngBase64,
      pngSide: this.pngSide,
      minPngSide:
        this.matrix === undefined ? undefined : this.matrix.size + 2 * this.colors.marginModules,
      outcome,
      check: this.check,
    };
  }

  private encode(): CreatorOutcome {
    this.matrix = undefined;
    const correction = this.correction();
    let text: string;
    try {
      text = QrPayload.prepare(contentOf(this.kind, this.forms), correction);
    } catch (error) {
      if (!(error instanceof QrError)) {
        throw error;
      }
      return QrCreatorSession.failure(error);
    }
    const matrix = this.deps.encoder.encode(text, correction);
    this.matrix = matrix;
    return {
      status: 'ready',
      text,
      svg: this.svgWriter.write(matrix, this.style(), this.logo?.pngBase64),
      dense: QrCapacity.isDense(text, correction),
    };
  }

  private static failure(error: QrError): CreatorOutcome {
    switch (error.code) {
      case 'invalid-content':
        return { status: 'invalid', issues: error.issues };
      case 'content-too-long':
        return { status: 'too-long', bytes: error.bytes ?? 0, maxBytes: error.maxBytes ?? 0 };
      default:
        return { status: 'empty' };
    }
  }

  /** Draws the code at a side; the last drawing is kept until something changes. */
  private paint(side: number): Promise<PaintedQr> {
    if (this.matrix === undefined) {
      return Promise.reject(new QrError('content-empty', 'There is no code to draw'));
    }
    if (this.painted?.revision !== this.revision || this.painted.side !== side) {
      let raster: RasterizedQr;
      try {
        raster = this.rasterizer.rasterize(this.matrix, this.style(), side);
      } catch (error) {
        return Promise.reject(error instanceof Error ? error : new Error(String(error)));
      }
      this.painted = {
        revision: this.revision,
        side,
        painted: this.deps.painter.paint(raster, this.logo),
      };
    }
    return this.painted.painted;
  }

  private async runCheck(revision: number, text: string): Promise<void> {
    let result: ReadabilityResult;
    try {
      const { pixels } = await this.paint(Math.min(this.pngSide, CHECK_MAX_SIDE));
      result = await this.deps.checker.verify(pixels, {
        text,
        style: this.style(),
        correction: this.correction(),
      });
    } catch {
      result = { status: 'unchecked' };
    }
    // Typing went on meanwhile: only the latest check counts.
    if (revision === this.revision) {
      this.check = result;
      this.state = { ...this.state, check: result };
      this.emit();
    }
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}
