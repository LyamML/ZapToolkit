import {
  PDFArray,
  PDFCheckBox,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFName,
  PDFOptionList,
  PDFRadioGroup,
  PDFRef,
  PDFStream,
  PDFTextField,
  type PDFPage,
  type PDFRawStream,
} from '@cantoo/pdf-lib';

import { MetadataStripper } from '../../image/MetadataStripper';
import { balancedWrap } from '../content/ContentBalance';
import type { ContentOperand, ContentOperation } from '../content/ContentOperand';
import type { PlacedGlyph, PlacedImage } from '../content/ContentInterpreter';
import { ContentTokenizer } from '../content/ContentTokenizer';
import { formatNumber as f } from '../content/ContentWriter';
import { intersects, union, type Matrix, type Rect } from '../content/Geometry';
import { pageContentBytes, pageResources, scanPage } from '../content/PageContent';
import { segmentsOf } from '../content/StreamPath';
import { removeGlyphs } from '../content/TextRemover';
import { PdfFont } from '../fonts/PdfFont';
import { decodedBytes, dictAt, PdfContentLimitError, resolve } from '../pdfObjects';
import { eraseAnnotations } from './AnnotationEraser';
import { addAnnotation } from './AnnotationWriter';
import type { Edit, EditPlan, FieldValue, ImageEdit, ReplaceEdit, WhiteoutEdit } from './EditPlan';
import { ImageAreaEraser, ImageEraseError, type JpegCodec } from './ImageAreaEraser';
import { alignedStart } from './LineAlignment';
import { PdfEditError } from './PdfEditError';
import { PdfGarbageCollector } from './PdfGarbageCollector';
import { RemnantFinder, type RemnantPlace } from './RemnantFinder';
import { RemovalVerifier, type RemovedArea } from './RemovalVerifier';
import { StreamRewriter } from './StreamRewriter';
import { textLeft, type PageTextChange, type PageTextReader } from './TextCheck';
import { TextPainter, type PaintedText, type ZapFontSource } from './TextPainter';

/** A removed glyph box is checked at its centre, shrunk so a neighbour never touches it. */
const SHRINK = 0.3;

/** What the producer of an edited file says it was written with (spec § 4.5). */
export const PRODUCER = 'pdf-lib (https://github.com/Hopding/pdf-lib)';

/** Marked-content properties that repeat the text they wrap (spec I1). */
const TEXT_PROPERTIES = new Set(['ActualText', 'Alt', 'E']);

/** The file written, and where outside the pages a removed word is still found. */
export interface EditOutcome {
  readonly bytes: Uint8Array;
  readonly remnants: readonly RemnantPlace[];
}

function shrink(rect: Rect): Rect {
  const dx = ((rect.x1 - rect.x0) * SHRINK) / 2;
  const dy = ((rect.y1 - rect.y0) * SHRINK) / 2;
  return { x0: rect.x0 + dx, y0: rect.y0 + dy, x1: rect.x1 - dx, y1: rect.y1 - dy };
}

function grow(rect: Rect, by: number): Rect {
  return { x0: rect.x0 - by, y0: rect.y0 - by, x1: rect.x1 + by, y1: rect.y1 + by };
}

function imageMatrix(rect: Rect, rotation: ImageEdit['rotation']): Matrix {
  const w = rect.x1 - rect.x0;
  const h = rect.y1 - rect.y0;
  switch (rotation) {
    case 90:
      return [0, -h, w, 0, rect.x0, rect.y1];
    case 180:
      return [-w, 0, 0, -h, rect.x1, rect.y1];
    case 270:
      return [0, h, -w, 0, rect.x1, rect.y0];
    default:
      return [w, 0, 0, h, rect.x0, rect.y0];
  }
}

function paintedTexts(edits: readonly Edit[]): PaintedText[] {
  return edits.flatMap((edit): PaintedText[] => {
    if (edit.kind === 'replace' || edit.kind === 'text') {
      return [{ text: edit.text, style: edit.style }];
    }
    return edit.kind === 'whiteout' && edit.text !== undefined
      ? [{ text: edit.text.value, style: edit.text.style }]
      : [];
  });
}

/** Texts of the runs of removed glyphs, in the order the page draws them. */
function runsOf(glyphs: readonly PlacedGlyph[], gone: ReadonlySet<PlacedGlyph>): string[] {
  const runs: string[] = [];
  let current = '';
  for (const glyph of glyphs) {
    if (gone.has(glyph)) {
      current += glyph.text;
    } else if (current !== '') {
      runs.push(current);
      current = '';
    }
  }
  if (current !== '') {
    runs.push(current);
  }
  return runs.filter((run) => run.trim() !== '');
}

/**
 * The glyphs a replacement takes out: its own, and the spaces between two of them in the same
 * stream. The words of a line leave their spaces out; left in the file, those would still
 * read between the words of the new text (D-062).
 */
function replacedGlyphs(
  glyphs: readonly PlacedGlyph[],
  replaces: readonly ReplaceEdit[],
): PlacedGlyph[] {
  const owner = new Map<string, string>();
  for (const edit of replaces) {
    edit.glyphIds.forEach((id) => owner.set(id, edit.id));
  }
  const taken: PlacedGlyph[] = [];
  let last: PlacedGlyph | undefined;
  let spaces: PlacedGlyph[] = [];
  for (const glyph of glyphs) {
    const edit = owner.get(glyph.id);
    if (edit !== undefined) {
      if (last !== undefined && owner.get(last.id) === edit && last.stream === glyph.stream) {
        taken.push(...spaces);
      }
      taken.push(glyph);
      last = glyph;
      spaces = [];
    } else if (glyph.text.trim() === '' && last !== undefined) {
      spaces.push(glyph);
    } else {
      last = undefined;
      spaces = [];
    }
  }
  return taken;
}

/**
 * Glyphs under the whiteout zones. A glyph whose box is a guess (no widths, vertical writing,
 * a skewed Type 3) cannot be cut finely: its whole text operator goes as soon as the zone
 * comes within a text size of it (spec § 4.4).
 */
function glyphsUnder(glyphs: readonly PlacedGlyph[], zones: readonly Rect[]): Set<PlacedGlyph> {
  const gone = new Set<PlacedGlyph>();
  const operators = new Map<string, PlacedGlyph[]>();
  for (const glyph of glyphs) {
    if (glyph.reliable) {
      if (zones.some((zone) => intersects(zone, glyph.box))) {
        gone.add(glyph);
      }
    } else {
      const key = `${glyph.stream}|${String(glyph.op)}`;
      operators.set(key, [...(operators.get(key) ?? []), glyph]);
    }
  }
  for (const members of operators.values()) {
    const box = members.map((glyph) => glyph.box).reduce(union);
    const size = Math.max(...members.map((glyph) => glyph.size));
    if (zones.some((zone) => intersects(zone, grow(box, size)))) {
      members.forEach((glyph) => gone.add(glyph));
    }
  }
  return gone;
}

/** The resources of a stream path (page or nested XObject). */
function resourcesAt(document: PDFDocument, page: PDFPage, path: string): PDFDict | undefined {
  const context = document.context;
  let resources = pageResources(context, page);
  for (const { name } of segmentsOf(path)) {
    const xObjects = resources === undefined ? undefined : dictAt(context, resources, 'XObject');
    const stream = resolve(context, xObjects?.get(PDFName.of(name)));
    if (!(stream instanceof PDFStream)) {
      return undefined;
    }
    resources = dictAt(context, stream.dict, 'Resources') ?? resources;
  }
  return resources;
}

/** Wraps a text into a content stream. */
function textStream(document: PDFDocument, text: string): PDFRef {
  return document.context.register(document.context.stream(text));
}

/**
 * Applies an edit plan to the original file with pdf-lib, the only writer (spec § 4.1):
 * - removed text leaves the content streams (never only covered), with the marked-content
 *   properties that repeat it; images (and their masks) under a whiteout zone are repainted;
 *   annotations and form widgets under a zone leave the page; each changed XObject call gets
 *   its own copy;
 * - additions go into a new content stream; annotations are standard ones;
 * - form values are written, and flattened on demand;
 * - unreachable objects are swept, the file is written whole (one revision), read again and
 *   checked, by Zap and, when given, by an independent text reader; a failed check fails the
 *   save (spec E9): no partial file comes out.
 */
export class PdfEditWriter {
  constructor(
    private readonly fonts: ZapFontSource,
    private readonly jpeg?: JpegCodec,
    private readonly now: () => Date = () => new Date(),
    private readonly reader?: PageTextReader,
  ) {}

  /** The edited file. @throws PdfEditError */
  async write(input: Uint8Array, plan: EditPlan): Promise<Uint8Array> {
    return (await this.writeWithReport(input, plan)).bytes;
  }

  /** The edited file and where a removed word is still found outside the pages. */
  async writeWithReport(input: Uint8Array, plan: EditPlan): Promise<EditOutcome> {
    let built: Awaited<ReturnType<PdfEditWriter['build']>>;
    try {
      built = await this.build(input, plan);
    } catch (error) {
      throw asEditError(error);
    }
    const problems = await RemovalVerifier.problems(built.output, built.removed);
    if (problems.length > 0) {
      throw new PdfEditError('verification-failed', `Check failed: ${problems.join(', ')}`);
    }
    if (this.reader !== undefined && built.changes.length > 0) {
      const pages = built.changes.map((change) => change.page);
      const [before, after] = await Promise.all([
        this.reader.read(input, pages),
        this.reader.read(built.output, pages),
      ]);
      const left = built.changes.some((change, index) =>
        textLeft(before[index] ?? '', after[index] ?? '', change),
      );
      if (left) {
        throw new PdfEditError('verification-failed', 'The removed text is still on the page');
      }
    }
    return { bytes: built.output, remnants: built.remnants };
  }

  private async build(
    input: Uint8Array,
    plan: EditPlan,
  ): Promise<{
    output: Uint8Array;
    removed: RemovedArea[];
    changes: PageTextChange[];
    remnants: RemnantPlace[];
  }> {
    const document = await PDFDocument.load(input, { updateMetadata: false });
    const fonts = new Map<string, PdfFont>();
    const painter = new TextPainter(document, fonts, this.fonts);
    await painter.prepare(paintedTexts(plan.edits));
    const acroForm = dictAt(document.context, document.catalog, 'AcroForm');
    const removed: RemovedArea[] = [];
    const changes: PageTextChange[] = [];
    const emptiedFields = new Set<string>();
    const pages = new Map<number, Edit[]>();
    for (const edit of plan.edits) {
      pages.set(edit.page, [...(pages.get(edit.page) ?? []), edit]);
    }
    for (const [index, edits] of pages) {
      if (index < 0 || index >= document.getPageCount()) {
        continue;
      }
      const page = document.getPage(index);
      const removal = await this.removeUnder(document, page, edits, fonts);
      const zones = edits.flatMap((edit) => (edit.kind === 'whiteout' ? [edit.rect] : []));
      for (const name of eraseAnnotations(document.context, page, acroForm, zones)) {
        emptiedFields.add(name);
      }
      // A thumbnail or an application's private copy would still show the old page.
      page.node.delete(PDFName.of('Thumb'));
      page.node.delete(PDFName.of('PieceInfo'));
      const additions = await this.additions(document, page, edits, painter);
      if (additions !== '') {
        this.appendContent(document, page, additions, removal !== undefined);
      }
      removed.push({
        page: index,
        areas: removal?.areas ?? [],
        skipLastStream: additions !== '',
      });
      if (removal !== undefined) {
        changes.push({
          page: index,
          removed: removal.runs,
          added: paintedTexts(edits).map((text) => text.text),
        });
      }
      for (const edit of edits) {
        if (edit.kind === 'annotation') {
          addAnnotation(document.context, page, edit, this.now());
        }
      }
    }
    painter.finish();
    this.writeFields(document, plan, emptiedFields);
    this.stamp(document);
    const remnants = RemnantFinder.find(
      document,
      changes.flatMap((change) => change.removed),
    );
    PdfGarbageCollector.collect(document.context);
    const output = await document.save({
      useObjectStreams: true,
      updateFieldAppearances: false,
      addDefaultPage: false,
    });
    return { output, removed, changes, remnants };
  }

  /**
   * Takes out the glyphs replaced or under a whiteout zone, and repaints images under the
   * zones. Returns the areas to check and the texts taken out, or `undefined` when nothing
   * was removed on the page.
   */
  private async removeUnder(
    document: PDFDocument,
    page: PDFPage,
    edits: readonly Edit[],
    fonts: Map<string, PdfFont>,
  ): Promise<{ areas: Rect[]; runs: string[] } | undefined> {
    const replaces = edits.filter((edit): edit is ReplaceEdit => edit.kind === 'replace');
    const whiteouts = edits.filter((edit): edit is WhiteoutEdit => edit.kind === 'whiteout');
    if (replaces.length === 0 && whiteouts.length === 0) {
      return undefined;
    }
    const { scan } = scanPage(document.context, page, fonts);
    const replaced = replacedGlyphs(scan.glyphs, replaces);
    if (replaced.some((glyph) => glyph.vertical)) {
      throw new PdfEditError('not-replaceable', 'Vertical text cannot be replaced');
    }
    const zones = whiteouts.map((edit) => edit.rect);
    const gone = glyphsUnder(scan.glyphs, zones);
    replaced.forEach((glyph) => gone.add(glyph));
    const byStream = new Map<string, PlacedGlyph[]>();
    for (const glyph of gone) {
      byStream.set(glyph.stream, [...(byStream.get(glyph.stream) ?? []), glyph]);
    }
    const contents = new Map<string, ContentOperation[]>();
    for (const [stream, glyphs] of byStream) {
      contents.set(stream, removeGlyphs(scan.streams.get(stream) ?? [], glyphs));
    }
    this.dropTextProperties(document, page, gone, contents, scan.streams);
    const images = await this.eraseImages(
      document,
      page,
      scan.images,
      whiteouts,
      contents,
      scan.streams,
    );
    new StreamRewriter(document.context).apply(page, { contents, images }, scan.streams);
    return {
      areas: [...[...gone].map((glyph) => shrink(glyph.box)), ...zones],
      runs: runsOf(scan.glyphs, gone),
    };
  }

  /**
   * Takes `ActualText`, `Alt` and `E` out of the marked content around removed glyphs: they
   * hold the text again, for search and screen readers (spec I1).
   */
  private dropTextProperties(
    document: PDFDocument,
    page: PDFPage,
    gone: ReadonlySet<PlacedGlyph>,
    contents: Map<string, ContentOperation[]>,
    streams: ReadonlyMap<string, readonly ContentOperation[]>,
  ): void {
    const marks = new Set([...gone].flatMap((glyph) => glyph.marks));
    for (const mark of marks) {
      const at = mark.lastIndexOf('#');
      const stream = mark.slice(0, at);
      const index = Number(mark.slice(at + 1));
      const operations = contents.get(stream) ?? [...(streams.get(stream) ?? [])];
      const operation = operations[index];
      const [tag, properties] = operation?.operands ?? [];
      if (operation?.operator !== 'BDC' || tag === undefined || properties === undefined) {
        continue;
      }
      const cleaned = this.cleanProperties(document, page, stream, tag, properties);
      if (cleaned !== undefined) {
        operations[index] = { operator: 'BDC', operands: [tag, cleaned] };
        contents.set(stream, operations);
      }
    }
  }

  private cleanProperties(
    document: PDFDocument,
    page: PDFPage,
    stream: string,
    tag: ContentOperand,
    properties: ContentOperand,
  ): ContentOperand | undefined {
    if (properties.kind === 'dict') {
      const kept = properties.entries.filter(([key]) => !TEXT_PROPERTIES.has(key));
      return kept.length === properties.entries.length
        ? undefined
        : { kind: 'dict', entries: kept };
    }
    if (properties.kind !== 'name' || (tag.kind === 'name' && tag.value === 'OC')) {
      return undefined;
    }
    // Named properties: the dictionary loses its text in place. A named property with an
    // ActualText describes one span; an inline copy would leave the text in the resources.
    const context = document.context;
    const resources = resourcesAt(document, page, stream);
    const list = resources === undefined ? undefined : dictAt(context, resources, 'Properties');
    const dict = resolve(context, list?.get(PDFName.of(properties.value)));
    if (dict instanceof PDFDict) {
      for (const key of TEXT_PROPERTIES) {
        dict.delete(PDFName.of(key));
      }
    }
    return undefined;
  }

  private async eraseImages(
    document: PDFDocument,
    page: PDFPage,
    placed: readonly PlacedImage[],
    whiteouts: readonly WhiteoutEdit[],
    contents: Map<string, ContentOperation[]>,
    streams: ReadonlyMap<string, readonly ContentOperation[]>,
  ): Promise<Map<string, PDFRawStream>> {
    const images = new Map<string, PDFRawStream>();
    const eraser = new ImageAreaEraser(document.context, this.jpeg);
    for (const image of placed) {
      const covering = whiteouts.filter((edit) => intersects(edit.rect, image.box));
      if (covering.length === 0) {
        continue;
      }
      if (image.name === undefined) {
        // An inline image: dropped when a zone hides it whole, refused otherwise.
        const whole = covering.some(
          (edit) =>
            edit.rect.x0 <= image.box.x0 &&
            edit.rect.y0 <= image.box.y0 &&
            edit.rect.x1 >= image.box.x1 &&
            edit.rect.y1 >= image.box.y1,
        );
        if (!whole) {
          throw new ImageEraseError('Inline image partly under a zone');
        }
        const operations = contents.get(image.stream) ?? [...(streams.get(image.stream) ?? [])];
        operations[image.op] = { operator: 'n', operands: [] };
        contents.set(image.stream, operations);
        continue;
      }
      const resources = resourcesAt(document, page, image.stream);
      const xObjects =
        resources === undefined ? undefined : dictAt(document.context, resources, 'XObject');
      const stream = resolve(document.context, xObjects?.get(PDFName.of(image.name)));
      if (!(stream instanceof PDFStream)) {
        continue;
      }
      images.set(
        `${image.stream}|${String(image.op)}`,
        await eraser.erase(
          stream,
          image.matrix,
          covering.map((edit) => edit.rect),
          covering[0]?.colour ?? [1, 1, 1],
        ),
      );
    }
    return images;
  }

  private async additions(
    document: PDFDocument,
    page: PDFPage,
    edits: readonly Edit[],
    painter: TextPainter,
  ): Promise<string> {
    const parts: string[] = [];
    for (const edit of edits) {
      switch (edit.kind) {
        case 'replace': {
          // A centred or right-aligned line keeps its place with the real width of the new text.
          const start = alignedStart(
            edit.origin,
            edit.angle,
            edit.anchor,
            edit.anchor === undefined ? 0 : painter.width(edit.text, edit.style),
          );
          parts.push(painter.draw(page, edit.text, start, edit.angle, edit.style));
          break;
        }
        case 'whiteout': {
          const { rect, colour } = edit;
          parts.push(
            `q ${colour.map(f).join(' ')} rg ${f(rect.x0)} ${f(rect.y0)} ${f(rect.x1 - rect.x0)} ${f(rect.y1 - rect.y0)} re f Q`,
          );
          if (edit.text !== undefined && edit.text.value !== '') {
            const size = edit.text.style.size;
            const origin = { x: rect.x0 + size * 0.2, y: rect.y1 - size };
            parts.push(painter.draw(page, edit.text.value, origin, 0, edit.text.style));
          }
          break;
        }
        case 'text':
          parts.push(painter.draw(page, edit.text, edit.origin, 0, edit.style));
          break;
        case 'image':
          parts.push(await this.image(document, page, edit));
          break;
        case 'annotation':
          break;
      }
    }
    return parts.join('\n');
  }

  private async image(document: PDFDocument, page: PDFPage, edit: ImageEdit): Promise<string> {
    // Pixels only: a PNG is decoded and written again by pdf-lib; a JPEG keeps its data but
    // loses its EXIF, XMP and comment blocks (GPS position, camera, author).
    const embedded =
      edit.format === 'png'
        ? await document.embedPng(edit.bytes)
        : await document.embedJpg(MetadataStripper.strip(edit.bytes, 'jpeg'));
    const name = page.node.newXObject('Ie', embedded.ref).decodeText();
    const matrix = imageMatrix(edit.rect, edit.rotation).map(f).join(' ');
    if (edit.opacity >= 1) {
      return `q ${matrix} cm /${name} Do Q`;
    }
    const state = page.node
      .newExtGState(
        'Ge',
        document.context.obj({ Type: 'ExtGState', ca: edit.opacity, CA: edit.opacity }),
      )
      .decodeText();
    return `q /${state} gs ${matrix} cm /${name} Do Q`;
  }

  /**
   * Adds a content stream. Untouched page content is wrapped first, with as many `q` as it
   * has unmatched `Q`, and closed (`ET`, `Q`) whatever state it leaves.
   */
  private appendContent(
    document: PDFDocument,
    page: PDFPage,
    operators: string,
    rewritten: boolean,
  ): void {
    const context = document.context;
    const added = context.register(context.flateStream(operators));
    const contents = resolve(context, page.node.get(PDFName.of('Contents')));
    const current = page.node.get(PDFName.of('Contents'));
    const list =
      contents instanceof PDFArray ? contents.asArray() : current === undefined ? [] : [current];
    if (rewritten) {
      page.node.set(PDFName.of('Contents'), context.obj([...list, added]));
      return;
    }
    let wrap = { prefix: 'q\n', suffix: '\nQ\n' };
    try {
      wrap = balancedWrap(ContentTokenizer.parse(pageContentBytes(context, page)));
    } catch (error) {
      if (error instanceof PdfContentLimitError) {
        throw error;
      }
      // Content that does not parse is still wrapped, with one `q … Q`.
    }
    page.node.set(
      PDFName.of('Contents'),
      context.obj([
        textStream(document, wrap.prefix),
        ...list,
        textStream(document, wrap.suffix),
        added,
      ]),
    );
  }

  /** `ModDate` and `Producer` in the document properties and in the XMP metadata. */
  private stamp(document: PDFDocument): void {
    const now = this.now();
    document.setModificationDate(now);
    document.setProducer(PRODUCER);
    const context = document.context;
    const metadata = resolve(context, document.catalog.get(PDFName.of('Metadata')));
    if (!(metadata instanceof PDFStream)) {
      return;
    }
    let xmp: string;
    try {
      xmp = new TextDecoder().decode(decodedBytes(metadata));
    } catch {
      return;
    }
    const iso = now.toISOString().replace(/\.\d{3}Z$/, 'Z');
    const updated = xmp
      .replace(/(<xmp:ModifyDate>)[^<]*(<\/xmp:ModifyDate>)/g, `$1${iso}$2`)
      .replace(/(xmp:ModifyDate=")[^"]*(")/g, `$1${iso}$2`)
      .replace(/(<xmp:MetadataDate>)[^<]*(<\/xmp:MetadataDate>)/g, `$1${iso}$2`)
      .replace(/(xmp:MetadataDate=")[^"]*(")/g, `$1${iso}$2`)
      .replace(/(<pdf:Producer>)[^<]*(<\/pdf:Producer>)/g, `$1${PRODUCER}$2`)
      .replace(/(pdf:Producer=")[^"]*(")/g, `$1${PRODUCER}$2`);
    if (updated === xmp) {
      return;
    }
    // `Uint8Array.from` keeps the bytes in this realm's typed array, as pdf-lib checks.
    const stream = context.stream(Uint8Array.from(new TextEncoder().encode(updated)), {
      Type: 'Metadata',
      Subtype: 'XML',
    });
    document.catalog.set(PDFName.of('Metadata'), context.register(stream));
  }

  private writeFields(document: PDFDocument, plan: EditPlan, emptied: ReadonlySet<string>): void {
    const names = Object.keys(plan.fields).filter((name) => !emptied.has(name));
    if (names.length === 0 && !plan.flatten) {
      return;
    }
    const form = document.getForm();
    try {
      for (const name of names) {
        const value = plan.fields[name];
        const field = form.getFieldMaybe(name);
        if (field !== undefined && value !== undefined) {
          if (field instanceof PDFTextField && typeof value === 'string' && value !== '') {
            checkFieldText(document, field, value);
          }
          writeField(field, value);
        }
      }
      form.updateFieldAppearances();
    } catch (error) {
      if (error instanceof PdfEditError) {
        throw error;
      }
      throw new PdfEditError('unsupported-character', 'A field value cannot be written', {
        cause: error,
      });
    }
    if (plan.flatten) {
      form.flatten();
      document.catalog.delete(PDFName.of('AcroForm'));
    } else {
      form.acroForm.dict.delete(PDFName.of('NeedAppearances'));
    }
  }
}

function asEditError(error: unknown): PdfEditError {
  if (error instanceof PdfEditError) {
    return error;
  }
  if (error instanceof ImageEraseError) {
    return new PdfEditError('image-not-erasable', error.message, { cause: error });
  }
  if (error instanceof PdfContentLimitError) {
    return new PdfEditError('too-complex', error.message, { cause: error });
  }
  return new PdfEditError('write-failed', 'The edited file could not be written', {
    cause: error,
  });
}

const FONT_OF_APPEARANCE = /\/([^\s/()<>[\]{}%]+)\s+[\d.+-]+\s+Tf/;

/**
 * pdf-lib drops the characters a field font cannot write without a word: the value is checked
 * first with the font of the field appearance (`DA`, found in the form resources), Helvetica
 * when the field names none.
 */
function checkFieldText(document: PDFDocument, field: PDFTextField, value: string): void {
  const context = document.context;
  const appearance = field.acroField.getDefaultAppearance() ?? '';
  const fontName = FONT_OF_APPEARANCE.exec(appearance)?.[1];
  const resources = dictAt(context, document.getForm().acroForm.dict, 'DR');
  const fonts = resources === undefined ? undefined : dictAt(context, resources, 'Font');
  const entry = fontName === undefined ? undefined : fonts?.get(PDFName.of(fontName));
  const dict = resolve(context, entry);
  const font =
    dict instanceof PDFDict
      ? new PdfFont(context, dict, entry instanceof PDFRef ? entry : undefined)
      : new PdfFont(
          context,
          context.obj({
            Type: 'Font',
            Subtype: 'Type1',
            BaseFont: 'Helvetica',
            Encoding: 'WinAnsiEncoding',
          }),
          undefined,
        );
  const result = font.encode(value.replace(/[\r\n]/g, ''));
  if (!result.ok) {
    throw new PdfEditError('unsupported-character', 'A field value cannot be written', {
      character: result.missing[0] ?? '',
    });
  }
}

function writeField(
  field: ReturnType<ReturnType<PDFDocument['getForm']>['getFields']>[number],
  value: FieldValue,
): void {
  if (field instanceof PDFTextField && typeof value === 'string') {
    field.setText(value === '' ? undefined : value);
  } else if (field instanceof PDFCheckBox && typeof value === 'boolean') {
    if (value) {
      field.check();
    } else {
      field.uncheck();
    }
  } else if (field instanceof PDFRadioGroup && typeof value === 'string') {
    if (value === '') {
      field.clear();
    } else {
      field.select(value);
    }
  } else if (
    (field instanceof PDFDropdown || field instanceof PDFOptionList) &&
    typeof value !== 'boolean'
  ) {
    const chosen = typeof value === 'string' ? (value === '' ? [] : [value]) : [...value];
    if (chosen.length === 0) {
      field.clear();
    } else {
      field.select(chosen);
    }
  }
}
