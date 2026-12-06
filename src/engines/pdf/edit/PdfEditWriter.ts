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
import type { ContentOperation } from '../content/ContentOperand';
import type { PlacedGlyph } from '../content/ContentInterpreter';
import { formatNumber as f } from '../content/ContentWriter';
import { intersects, type Matrix, type Rect } from '../content/Geometry';
import { pageResources, scanPage } from '../content/PageContent';
import { removeGlyphs } from '../content/TextRemover';
import { PdfFont } from '../fonts/PdfFont';
import { dictAt, resolve } from '../pdfObjects';
import { addAnnotation } from './AnnotationWriter';
import type {
  Edit,
  EditPlan,
  FieldValue,
  ImageEdit,
  ReplaceEdit,
  TextStyle,
  WhiteoutEdit,
} from './EditPlan';
import { ImageAreaEraser, ImageEraseError, type JpegCodec } from './ImageAreaEraser';
import { PdfEditError } from './PdfEditError';
import { PdfGarbageCollector } from './PdfGarbageCollector';
import { RemovalVerifier, type RemovedArea } from './RemovalVerifier';
import { StreamRewriter } from './StreamRewriter';
import { TextPainter, type ZapFontSource } from './TextPainter';

/** A removed glyph box is checked at its centre, shrunk so a neighbour never touches it. */
const SHRINK = 0.3;

function shrink(rect: Rect): Rect {
  const dx = ((rect.x1 - rect.x0) * SHRINK) / 2;
  const dy = ((rect.y1 - rect.y0) * SHRINK) / 2;
  return { x0: rect.x0 + dx, y0: rect.y0 + dy, x1: rect.x1 - dx, y1: rect.y1 - dy };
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

function textStyles(edits: readonly Edit[]): TextStyle[] {
  return edits.flatMap((edit) => {
    if (edit.kind === 'replace' || edit.kind === 'text') {
      return [edit.style];
    }
    return edit.kind === 'whiteout' && edit.text !== undefined ? [edit.text.style] : [];
  });
}

/**
 * Applies an edit plan to the original file with pdf-lib, the only writer (spec § 4.1):
 * - removed text leaves the content streams (never only covered), images under a whiteout
 *   zone are repainted, shared XObjects are copied first;
 * - additions go into a new content stream; annotations are standard ones;
 * - form values are written, and flattened on demand;
 * - unreachable objects are swept, the file is written whole (one revision), read again and
 *   checked; a failed check fails the save (spec E9): no partial file comes out.
 */
export class PdfEditWriter {
  constructor(
    private readonly fonts: ZapFontSource,
    private readonly jpeg?: JpegCodec,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async write(input: Uint8Array, plan: EditPlan): Promise<Uint8Array> {
    let output: Uint8Array;
    let removed: RemovedArea[];
    try {
      ({ output, removed } = await this.build(input, plan));
    } catch (error) {
      if (error instanceof PdfEditError) {
        throw error;
      }
      if (error instanceof ImageEraseError) {
        throw new PdfEditError('image-not-erasable', error.message, { cause: error });
      }
      throw new PdfEditError('write-failed', 'The edited file could not be written', {
        cause: error,
      });
    }
    const problems = await RemovalVerifier.problems(output, removed);
    if (problems.length > 0) {
      throw new PdfEditError('verification-failed', `Check failed: ${problems.join(', ')}`);
    }
    return output;
  }

  private async build(
    input: Uint8Array,
    plan: EditPlan,
  ): Promise<{ output: Uint8Array; removed: RemovedArea[] }> {
    const document = await PDFDocument.load(input, { updateMetadata: false });
    const fonts = new Map<string, PdfFont>();
    const painter = new TextPainter(document, fonts, this.fonts);
    await painter.prepare(textStyles(plan.edits));
    const removed: RemovedArea[] = [];
    const pages = new Map<number, Edit[]>();
    for (const edit of plan.edits) {
      pages.set(edit.page, [...(pages.get(edit.page) ?? []), edit]);
    }
    for (const [index, edits] of pages) {
      if (index < 0 || index >= document.getPageCount()) {
        continue;
      }
      const page = document.getPage(index);
      const areas = await this.removeUnder(document, page, edits, fonts);
      const additions = await this.additions(document, page, edits, painter);
      if (additions !== '') {
        this.appendContent(document, page, additions, areas !== undefined);
      }
      removed.push({ page: index, areas: areas ?? [], skipLastStream: additions !== '' });
      for (const edit of edits) {
        if (edit.kind === 'annotation') {
          addAnnotation(document.context, page, edit);
        }
      }
    }
    painter.finish();
    this.writeFields(document, plan.fields, plan.flatten);
    document.setModificationDate(this.now());
    PdfGarbageCollector.collect(document.context);
    const output = await document.save({
      useObjectStreams: true,
      updateFieldAppearances: false,
      addDefaultPage: false,
    });
    return { output, removed };
  }

  /**
   * Takes out the glyphs replaced or under a whiteout zone, and repaints images under the
   * zones. Returns the areas to check, or `undefined` when nothing was removed on the page.
   */
  private async removeUnder(
    document: PDFDocument,
    page: PDFPage,
    edits: readonly Edit[],
    fonts: Map<string, PdfFont>,
  ): Promise<Rect[] | undefined> {
    const replaces = edits.filter((edit): edit is ReplaceEdit => edit.kind === 'replace');
    const whiteouts = edits.filter((edit): edit is WhiteoutEdit => edit.kind === 'whiteout');
    if (replaces.length === 0 && whiteouts.length === 0) {
      return undefined;
    }
    const { operations, scan } = scanPage(document.context, page, fonts);
    const wanted = new Set(replaces.flatMap((edit) => edit.glyphIds));
    const zones = whiteouts.map((edit) => edit.rect);
    const gone = scan.glyphs.filter(
      (glyph) => wanted.has(glyph.id) || zones.some((zone) => intersects(zone, glyph.box)),
    );
    const byStream = new Map<string, PlacedGlyph[]>();
    for (const glyph of gone) {
      byStream.set(glyph.stream, [...(byStream.get(glyph.stream) ?? []), glyph]);
    }
    const contents = new Map<string, readonly ContentOperation[]>();
    for (const [stream, glyphs] of byStream) {
      contents.set(stream, removeGlyphs(scan.streams.get(stream) ?? [], glyphs));
    }
    const images = await this.eraseImages(
      document,
      page,
      scan.images,
      whiteouts,
      contents,
      scan.streams,
    );
    new StreamRewriter(document.context).apply(page, { contents, images }, operations);
    return [...gone.map((glyph) => shrink(glyph.box)), ...zones];
  }

  private async eraseImages(
    document: PDFDocument,
    page: PDFPage,
    placed: ReturnType<typeof scanPage>['scan']['images'],
    whiteouts: readonly WhiteoutEdit[],
    contents: Map<string, readonly ContentOperation[]>,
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
        const operations = [...(contents.get(image.stream) ?? streams.get(image.stream) ?? [])];
        operations[image.op] = { operator: 'n', operands: [] };
        contents.set(image.stream, operations);
        continue;
      }
      const resources = xObjectsAt(document, page, image.stream);
      const stream =
        resources === undefined
          ? undefined
          : resolve(document.context, resources.get(PDFName.of(image.name)));
      if (!(stream instanceof PDFStream)) {
        continue;
      }
      const key = `${image.stream}|${image.name}`;
      const source = images.get(key) ?? stream;
      images.set(
        key,
        await eraser.erase(
          source,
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
        case 'replace':
          parts.push(painter.draw(page, edit.text, edit.origin, edit.angle, edit.style));
          break;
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

  /** Adds a content stream; untouched page content is wrapped in `q … Q` first. */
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
    const wrapped = rewritten
      ? list
      : [
          context.register(context.stream('q\n')),
          ...list,
          context.register(context.stream('\nQ\n')),
        ];
    page.node.set(PDFName.of('Contents'), context.obj([...wrapped, added]));
  }

  private writeFields(document: PDFDocument, fields: EditPlan['fields'], flatten: boolean): void {
    const names = Object.keys(fields);
    if (names.length === 0 && !flatten) {
      return;
    }
    const form = document.getForm();
    try {
      for (const name of names) {
        const value = fields[name];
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
    if (flatten) {
      form.flatten();
      document.catalog.delete(PDFName.of('AcroForm'));
    } else {
      form.acroForm.dict.delete(PDFName.of('NeedAppearances'));
    }
  }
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

/** The XObject dictionary of the resources of a stream path (page or nested XObject). */
function xObjectsAt(document: PDFDocument, page: PDFPage, path: string): PDFDict | undefined {
  const context = document.context;
  let resources = pageResources(context, page);
  for (const name of path === '' ? [] : path.split('/')) {
    const xObjects = resources === undefined ? undefined : dictAt(context, resources, 'XObject');
    const stream = resolve(context, xObjects?.get(PDFName.of(name)));
    if (!(stream instanceof PDFStream)) {
      return undefined;
    }
    resources = dictAt(context, stream.dict, 'Resources') ?? resources;
  }
  return resources === undefined ? undefined : dictAt(context, resources, 'XObject');
}
