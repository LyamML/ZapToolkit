import {
  PDFDocument,
  PDFName,
  PDFNumber,
  type PDFContext,
  type PDFPage,
  type PDFPageLeaf,
} from '@cantoo/pdf-lib';

import type { PlacedGlyph } from '../content/ContentInterpreter';
import { formatNumber as f } from '../content/ContentWriter';
import { intersects, type Rect } from '../content/Geometry';
import { scanPage } from '../content/PageContent';
import type { JpegCodec } from '../edit/ImageAreaEraser';
import { EDITOR_LIMITS } from '../edit/PdfEditorDocument';
import { PdfGarbageCollector } from '../edit/PdfGarbageCollector';
import type { PageTextReader } from '../edit/TextCheck';
import type { PdfFont } from '../fonts/PdfFont';
import { numbersOf, PdfContentLimitError, resolve } from '../pdfObjects';
import { DocumentScrubber, type ScrubReport } from './DocumentScrubber';
import { encodePage, type PageImage } from './PageImage';
import {
  DEFAULT_RASTER_LIMITS,
  inkOutside,
  paintZones,
  rasterArea,
  type PageRaster,
  type PageRasterizer,
  type RasterLimits,
} from './PageRaster';
import { RedactError } from './RedactError';
import { checkPlan, touchedPages, type RedactionPlan, type RedactZone } from './RedactionPlan';
import {
  RedactionVerifier,
  type HiddenRun,
  type KeptText,
  type RedactionEvidence,
} from './RedactionVerifier';
import { fingerprint, ResourceUsage } from './ResourceUsage';

/** A page turned into an image, as the result panel describes it. */
export interface RedactedPage {
  readonly page: number;
  /** Lower than 200 for a page past the pixel ceiling (E5: "Page 3 rendue à 120 ppp."). */
  readonly dpi: number;
  readonly filter: PageImage['filter'];
}

/** The verified file and what the result panel shows (spec § 2, point 11). */
export interface RedactionOutcome {
  readonly bytes: Uint8Array;
  readonly pages: readonly RedactedPage[];
  /** What the document had and lost (metadata, annotations, form…). */
  readonly scrubbed: ScrubReport;
  /** Hidden texts still on pages the user did not redact (A2, "left on purpose"). */
  readonly kept: readonly KeptText[];
}

/** Where a pass is: drawing page `done` of `total`, then checking the file. */
export type RedactionProgress =
  | { readonly phase: 'pages'; readonly done: number; readonly total: number }
  | { readonly phase: 'verifying' };

export interface RedactionWriterOptions {
  /** Draws the pages of the document being redacted (pdf.js in the worker). */
  readonly rasterizer: PageRasterizer;
  /** JPEG for photo pages (D-059), and to check them; lossless only without it. */
  readonly jpeg?: JpegCodec;
  /** The independent reader of spec § 6, point 3 (pdf.js in the worker). */
  readonly reader?: PageTextReader;
  readonly progress?: (progress: RedactionProgress) => void;
  readonly limits?: RasterLimits;
}

/** The bytes of a glyph's code, as its string held them (one byte, or two for a CID font). */
function codeBytes(glyph: PlacedGlyph): number[] {
  const length = Math.max(1, glyph.end - glyph.start);
  const bytes: number[] = [];
  for (let index = length - 1; index >= 0; index -= 1) {
    bytes.push(Math.floor(glyph.code / 256 ** index) % 256);
  }
  return bytes;
}

/** Glyphs under the zones, grouped in runs of consecutive glyphs of one text operator. */
export function runsUnder(glyphs: readonly PlacedGlyph[], zones: readonly Rect[]): PlacedGlyph[][] {
  const runs: PlacedGlyph[][] = [];
  let current: PlacedGlyph[] = [];
  let key = '';
  for (const glyph of glyphs) {
    const under = zones.some((zone) => intersects(zone, glyph.box));
    const glyphKey = `${glyph.stream}|${String(glyph.op)}`;
    if (!under || glyphKey !== key) {
      if (current.length > 0) {
        runs.push(current);
      }
      current = [];
    }
    key = glyphKey;
    if (under) {
      current.push(glyph);
    }
  }
  if (current.length > 0) {
    runs.push(current);
  }
  return runs;
}

/**
 * Writes a redacted copy of a PDF (spec § 3, D-058, D-059), with pdf-lib as the only writer:
 * - each page with zones is drawn at 200 dpi (less for a giant page, E5), the zones burnt into
 *   the pixels, and the page rebuilt with that image alone, same boxes and rotation;
 * - what can repeat a hidden text is taken out of the whole document (§ 4.3);
 * - every object nothing reaches any more is swept (the old content, its fonts and images),
 *   and the file is written whole: one revision, no incremental update (§ 4.1, § 4.2);
 * - the file is read again and checked (§ 6): a failed check throws, no file comes out (E6).
 * pdf.js `saveDocument()` is never used.
 */
export class RedactionWriter {
  private readonly limits: RasterLimits;

  constructor(private readonly options: RedactionWriterOptions) {
    this.limits = options.limits ?? DEFAULT_RASTER_LIMITS;
  }

  /** The verified redacted file. @throws RedactError */
  async write(input: Uint8Array, plan: RedactionPlan): Promise<RedactionOutcome> {
    let built: Awaited<ReturnType<RedactionWriter['build']>>;
    try {
      built = await this.build(input, plan);
    } catch (error) {
      throw asRedactError(error);
    }
    this.options.progress?.({ phase: 'verifying' });
    const verifier = new RedactionVerifier(this.options.reader, this.options.jpeg);
    let report;
    try {
      report = await verifier.verify(built.bytes, {
        zones: plan.zones,
        queries: plan.queries,
        evidence: built.evidence,
      });
    } catch (error) {
      throw new RedactError('verification-failed', 'The written file could not be checked', {
        cause: error,
      });
    }
    if (report.problems.length > 0) {
      const kinds = [...new Set(report.problems.map((problem) => problem.kind))];
      throw new RedactError('verification-failed', `Check failed: ${kinds.join(', ')}`, {
        problems: report.problems,
      });
    }
    return { bytes: built.bytes, pages: built.pages, scrubbed: built.scrubbed, kept: report.kept };
  }

  private async build(
    input: Uint8Array,
    plan: RedactionPlan,
  ): Promise<{
    bytes: Uint8Array;
    pages: RedactedPage[];
    scrubbed: ScrubReport;
    evidence: RedactionEvidence;
  }> {
    if (input.length > EDITOR_LIMITS.fileBytes) {
      throw new RedactError('invalid-plan', 'The file is over the limit');
    }
    const document = await PDFDocument.load(input, { updateMetadata: false });
    const context = document.context;
    const allPages = document.getPages();
    if (allPages.length > EDITOR_LIMITS.pages) {
      throw new RedactError('invalid-plan', 'The file has too many pages');
    }
    checkPlan(plan, allPages.length);
    const touched = touchedPages(plan.zones);
    const gathered = this.gather(context, allPages, plan.zones, touched);
    const evidence: RedactionEvidence = {
      runs: gathered.runs,
      drawings: this.drawingsOf(context, allPages, touched),
    };
    const pages: RedactedPage[] = [];
    this.options.progress?.({ phase: 'pages', done: 0, total: touched.length });
    for (const [done, index] of touched.entries()) {
      const page = allPages[index];
      if (page !== undefined) {
        const zones = plan.zones.filter((zone) => zone.page === index).map((zone) => zone.rect);
        pages.push(await this.rebuild(context, page, index, zones, gathered.inked.has(index)));
      }
      this.options.progress?.({ phase: 'pages', done: done + 1, total: touched.length });
    }
    const scrubbed = DocumentScrubber.scrub(
      context,
      document.catalog,
      allPages.map((page) => page.node),
    );
    for (const [index, page] of allPages.entries()) {
      if (!touched.includes(index)) {
        this.prune(context, page.node);
      }
    }
    this.sweep(context);
    const bytes = await document.save({
      useObjectStreams: true,
      updateFieldAppearances: false,
      addDefaultPage: false,
    });
    return { bytes, pages, scrubbed, evidence };
  }

  /** Removes every object nothing reaches any more (§ 4.2). The witness test turns it off. */
  protected sweep(context: PDFContext): void {
    PdfGarbageCollector.collect(context);
  }

  /**
   * Gives a kept page its own resources, pruned to what its content draws (spec § 4.2.3):
   * what it shared with a redacted page, unused, goes with the sweep. The witness test
   * turns it off.
   */
  protected prune(context: PDFContext, node: PDFPageLeaf): boolean {
    return ResourceUsage.prunePage(context, node);
  }

  /** The prints of the images and Forms the touched pages could reach in the original. */
  private drawingsOf(
    context: PDFContext,
    pages: readonly PDFPage[],
    touched: readonly number[],
  ): string[] {
    const prints = new Set<string>();
    for (const index of touched) {
      const page = pages[index];
      for (const stream of page === undefined ? [] : ResourceUsage.drawings(context, page.node)) {
        prints.add(fingerprint(stream));
      }
    }
    return [...prints];
  }

  /**
   * The texts and codes under the zones of each touched page, read from the original, and
   * the touched pages that show text outside their zones (their image cannot be blank).
   */
  private gather(
    context: PDFContext,
    pages: readonly PDFPage[],
    zones: readonly RedactZone[],
    touched: readonly number[],
  ): { runs: HiddenRun[]; inked: Set<number> } {
    const runs: HiddenRun[] = [];
    const inked = new Set<number>();
    const fonts = new Map<string, PdfFont>();
    for (const index of touched) {
      const page = pages[index];
      if (page === undefined) {
        continue;
      }
      let glyphs: readonly PlacedGlyph[];
      try {
        glyphs = scanPage(context, page, fonts).scan.glyphs;
      } catch {
        // A page Zap cannot read is still drawn by pdf.js and replaced whole; the other
        // checks (image only, nothing left over, searched texts) still apply to it.
        continue;
      }
      const rects = zones.filter((zone) => zone.page === index).map((zone) => zone.rect);
      const crop = page.getCropBox();
      const cropRect = {
        x0: crop.x,
        y0: crop.y,
        x1: crop.x + crop.width,
        y1: crop.y + crop.height,
      };
      const shown = (glyph: PlacedGlyph): boolean =>
        !glyph.invisible &&
        glyph.text.trim() !== '' &&
        intersects(cropRect, glyph.box) &&
        !rects.some((rect) => intersects(rect, glyph.box));
      if (glyphs.some(shown)) {
        inked.add(index);
      }
      for (const run of runsUnder(glyphs, rects)) {
        const text = run.map((glyph) => glyph.text).join('');
        if (text.trim() !== '') {
          runs.push({ page: index, text, codes: Uint8Array.from(run.flatMap(codeBytes)) });
        }
      }
    }
    return { runs, inked };
  }

  /**
   * Replaces a page by its drawing with the zones burnt in. The page dictionary keeps its
   * place in the tree but loses every key: what it pointed to becomes unreachable and goes
   * with the sweep.
   */
  private async rebuild(
    context: PDFContext,
    page: PDFPage,
    index: number,
    zones: readonly Rect[],
    inked: boolean,
  ): Promise<RedactedPage> {
    const node = page.node;
    const mediaBox = numbersOf(context, node.MediaBox());
    const cropArray = node.CropBox();
    const cropBox = cropArray === undefined ? undefined : numbersOf(context, cropArray);
    const rotate = node.Rotate()?.asNumber() ?? 0;
    const userUnit = resolve(context, node.get(PDFName.of('UserUnit')));
    const parent = node.get(PDFName.of('Parent'));

    const raster = await this.render(index);
    if (inked && !inkOutside(raster, zones)) {
      // pdf.js drew nothing where the original shows text: most often a font it could not
      // load. A blank page would lose the text the user meant to keep (spec I1).
      throw new RedactError('render-failed', 'A page with text came out blank');
    }
    paintZones(raster, zones);
    const image = await encodePage(raster, zones, this.options.jpeg);
    const imageRef = context.register(
      context.stream(image.bytes, {
        Type: 'XObject',
        Subtype: 'Image',
        Width: image.width,
        Height: image.height,
        ColorSpace: image.colorSpace,
        BitsPerComponent: 8,
        Filter: image.filter,
      }),
    );
    const area = rasterArea(raster);
    const content = context.register(
      context.flateStream(
        `q ${f(area.x1 - area.x0)} 0 0 ${f(area.y1 - area.y0)} ${f(area.x0)} ${f(area.y0)} cm /Im0 Do Q`,
      ),
    );

    for (const key of node.keys()) {
      node.delete(key);
    }
    node.set(PDFName.of('Type'), PDFName.of('Page'));
    if (parent !== undefined) {
      node.set(PDFName.of('Parent'), parent);
    }
    node.set(PDFName.of('MediaBox'), context.obj(mediaBox));
    if (cropBox !== undefined) {
      node.set(PDFName.of('CropBox'), context.obj(cropBox));
    }
    if (rotate % 360 !== 0) {
      node.set(PDFName.of('Rotate'), PDFNumber.of(rotate));
    }
    if (userUnit instanceof PDFNumber) {
      node.set(PDFName.of('UserUnit'), PDFNumber.of(userUnit.asNumber()));
    }
    node.set(PDFName.of('Resources'), context.obj({ XObject: { Im0: imageRef } }));
    node.set(PDFName.of('Contents'), content);
    return { page: index, dpi: raster.dpi, filter: image.filter };
  }

  /** Draws a page, upright and the size it says. @throws RedactError */
  private async render(index: number): Promise<PageRaster> {
    let raster: PageRaster;
    try {
      raster = await this.options.rasterizer.render(index, this.limits);
    } catch (error) {
      throw new RedactError('render-failed', 'A page could not be drawn', { cause: error });
    }
    const [a, b, c, d] = raster.transform;
    if (
      b !== 0 ||
      c !== 0 ||
      !(a > 0) ||
      !(d < 0) ||
      raster.width < 1 ||
      raster.height < 1 ||
      raster.width * raster.height > this.limits.maxPixels ||
      raster.rgba.length !== raster.width * raster.height * 4
    ) {
      throw new RedactError('render-failed', 'The page was drawn turned or with a wrong size');
    }
    return raster;
  }
}

function asRedactError(error: unknown): RedactError {
  if (error instanceof RedactError) {
    return error;
  }
  if (error instanceof PdfContentLimitError) {
    return new RedactError('too-complex', 'The document asks for more than the limits', {
      cause: error,
    });
  }
  return new RedactError('write-failed', 'The redacted file could not be written', {
    cause: error,
  });
}
