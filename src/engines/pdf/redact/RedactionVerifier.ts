import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
  type PDFContext,
  type PDFObject,
} from '@cantoo/pdf-lib';

import { compactFold, foldQuery } from '../../shared/TextFold';
import type { ContentOperand } from '../content/ContentOperand';
import { ContentTokenizer } from '../content/ContentTokenizer';
import type { Rect } from '../content/Geometry';
import type { JpegCodec } from '../edit/ImageAreaEraser';
import { RemovalVerifier } from '../edit/RemovalVerifier';
import { wordsOf } from '../edit/RemnantFinder';
import type { PageTextReader } from '../edit/TextCheck';
import { decodedBytes, dictAt, nameAt, numberAt, resolve, streamAt } from '../pdfObjects';
import { containsBytes, findNeedles, needleOf, syntaxStrings, type Needle } from './ByteSearch';
import { zonesAreBlack, type PageRaster } from './PageRaster';
import type { RedactQuery, RedactZone } from './RedactionPlan';
import { fingerprint, ResourceUsage } from './ResourceUsage';

/** A run of glyphs the zones covered in the original, as the writer read it before. */
export interface HiddenRun {
  readonly page: number;
  readonly text: string;
  /** The character codes of the run, in its font's encoding (spec § 6, point 2). */
  readonly codes: Uint8Array;
}

/** What the original said under the zones, gathered before anything changes. */
export interface RedactionEvidence {
  readonly runs: readonly HiddenRun[];
  /**
   * Prints (`fingerprint`) of the images and Forms the touched pages could reach: none may
   * stay in the file unless a kept page draws it (spec § 4.2.3).
   */
  readonly drawings?: readonly string[];
}

/** A part of a document that § 4.3 removes. */
export type DocumentPart =
  | 'properties'
  | 'metadata'
  | 'form'
  | 'annotations'
  | 'attachments'
  | 'bookmarks'
  | 'structure'
  | 'scripts'
  /** An image or a Form of a redacted page, still in the file and drawn by no kept page. */
  | 'drawings';

/** A failed check of spec § 6: any of them means no file is offered (E6). */
export type VerificationProblem =
  | { readonly kind: 'several-revisions' }
  | { readonly kind: 'orphan-objects' }
  /** A stream whose filter Zap cannot decode, so it cannot be searched (STRIDE "Tampering"). */
  | { readonly kind: 'undecodable-stream' }
  /** A hidden text is still in the file: on a page, or outside the pages (`page` undefined). */
  | { readonly kind: 'text-left'; readonly text: string; readonly page: number | undefined }
  /** A touched page holds more than its image (text, a font, another drawing). */
  | { readonly kind: 'page-not-image'; readonly page: number }
  | { readonly kind: 'zone-not-black'; readonly page: number }
  | { readonly kind: 'part-left'; readonly part: DocumentPart };

/** A hidden text still on pages the user did not redact. */
export interface KeptText {
  readonly text: string;
  readonly pages: readonly number[];
  /** An occurrence the user unticked (A2): "left on purpose". Otherwise, simply elsewhere. */
  readonly deliberate: boolean;
}

export interface VerificationReport {
  readonly problems: readonly VerificationProblem[];
  readonly kept: readonly KeptText[];
}

/** What the verification checks a written file against. */
export interface VerificationInput {
  readonly zones: readonly RedactZone[];
  readonly queries: readonly RedactQuery[];
  readonly evidence: RedactionEvidence;
}

/** Texts shorter than this (without spaces) are too common to be searched in bytes. */
const MIN_NEEDLE = 3;
/** Runs of fewer glyphs than this are too common to be searched as font codes. */
export const MIN_CODE_GLYPHS = 3;
/** Operators a rebuilt page may use: `q W 0 0 H X Y cm /Im0 Do Q` (spec § 3). */
const IMAGE_PAGE_OPERATORS = new Set(['q', 'Q', 'cm', 'Do']);
/** Keys of a catalogue that § 4.3 removes, and the part each one is. */
const CATALOG_PARTS: readonly (readonly [string, DocumentPart])[] = [
  ['Metadata', 'metadata'],
  ['AcroForm', 'form'],
  ['Outlines', 'bookmarks'],
  ['StructTreeRoot', 'structure'],
  ['MarkInfo', 'structure'],
  ['OpenAction', 'scripts'],
  ['AA', 'scripts'],
];

/** What one needle stands for, and how a hit on a kept page is read. */
interface Target {
  readonly label: string;
  /** A query searched without case (spec A2): a hit off its unticked pages is a failure. */
  readonly strictPages: ReadonlySet<number> | undefined;
  readonly needles: readonly Needle[];
  readonly codes: readonly Uint8Array[];
  /** Compact folded forms, for the text a reader extracts. */
  readonly compact: readonly string[];
}

/** Where the hits of each target were found. */
class Hits {
  readonly onPages = new Map<Target, Set<number>>();
  readonly outside = new Set<Target>();

  add(target: Target, pages: ReadonlySet<number> | undefined): void {
    if (pages === undefined || pages.size === 0) {
      this.outside.add(target);
      return;
    }
    const known = this.onPages.get(target) ?? new Set<number>();
    for (const page of pages) {
      known.add(page);
    }
    this.onPages.set(target, known);
  }
}

function targetsOf(input: VerificationInput): Target[] {
  const targets: Target[] = [];
  const seen = new Set<string>();
  for (const query of input.queries) {
    const folded = foldQuery(query.text);
    const compact = compactFold(query.text);
    if (compact.length < MIN_NEEDLE || seen.has(folded)) {
      continue;
    }
    seen.add(folded);
    const needles = [needleOf(folded), ...(compact === folded ? [] : [needleOf(compact)])];
    targets.push({
      label: query.text.trim(),
      strictPages: query.matchCase ? undefined : new Set(query.keptPages),
      needles,
      codes: [],
      compact: [compact],
    });
  }
  for (const word of wordsOf(input.evidence.runs.map((run) => run.text))) {
    const folded = foldQuery(word);
    if (compactFold(word).length < MIN_NEEDLE || seen.has(folded)) {
      continue;
    }
    seen.add(folded);
    targets.push({
      label: word,
      strictPages: undefined,
      needles: [needleOf(folded)],
      codes: [],
      compact: [compactFold(word)],
    });
  }
  for (const run of input.evidence.runs) {
    if (run.codes.length >= MIN_CODE_GLYPHS) {
      targets.push({
        label: run.text.trim(),
        strictPages: undefined,
        needles: [],
        codes: [run.codes],
        compact: [],
      });
    }
  }
  return targets;
}

/** Pushes the references an object holds, not crossing back up the tree (`Parent`, `P`). */
function pushReferences(object: PDFObject, pending: PDFRef[]): void {
  const stack: PDFObject[] = [object];
  for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
    if (next instanceof PDFRef) {
      pending.push(next);
    } else if (next instanceof PDFStream) {
      stack.push(next.dict);
    } else if (next instanceof PDFDict) {
      for (const [key, value] of next.entries()) {
        if (key.decodeText() !== 'Parent' && key.decodeText() !== 'P') {
          stack.push(value);
        }
      }
    } else if (next instanceof PDFArray) {
      for (const item of next.asArray()) {
        stack.push(item);
      }
    }
  }
}

/** The strings an object holds directly (through dictionaries and arrays, not references). */
function stringsOf(object: PDFObject): Uint8Array[] {
  const found: Uint8Array[] = [];
  const stack: PDFObject[] = [object];
  for (let next = stack.pop(); next !== undefined; next = stack.pop()) {
    if (next instanceof PDFString || next instanceof PDFHexString) {
      found.push(next.asBytes());
    } else if (next instanceof PDFStream) {
      stack.push(next.dict);
    } else if (next instanceof PDFDict) {
      for (const value of next.values()) {
        stack.push(value);
      }
    } else if (next instanceof PDFArray) {
      // A loop, not a spread: an array of 100 000 items would overflow the call stack.
      for (const item of next.asArray()) {
        stack.push(item);
      }
    }
  }
  return found;
}

/** The string operands of a content stream, inline image data left out. */
function contentStrings(bytes: Uint8Array): Uint8Array[] {
  const found: Uint8Array[] = [];
  const visit = (operand: ContentOperand): void => {
    if (operand.kind === 'string') {
      found.push(operand.bytes);
    } else if (operand.kind === 'array') {
      operand.items.forEach(visit);
    } else if (operand.kind === 'dict') {
      operand.entries.forEach(([, value]) => {
        visit(value);
      });
    }
  };
  for (const operation of ContentTokenizer.parse(bytes)) {
    operation.operands.forEach(visit);
  }
  return found;
}

/** Image samples and font programs: binary data that never holds the document's words. */
function isBinary(context: PDFContext, stream: PDFStream): boolean {
  const dict = stream.dict;
  const subtype = nameAt(context, dict, 'Subtype');
  return (
    subtype === 'Image' ||
    subtype === 'Type1C' ||
    subtype === 'CIDFontType0C' ||
    subtype === 'OpenType' ||
    dict.get(PDFName.of('Length1')) !== undefined
  );
}

/**
 * Checks a redacted file from its bytes (spec § 6), on every real redaction and in tests:
 * 1. one revision, no object that nothing reaches;
 * 2. every hidden text (the searches, the words and the font codes under the zones) looked
 *    for in the strings of the file syntax and in every decoded stream, in the encodings of
 *    `ByteSearch`; a stream that cannot be decoded fails the check;
 * 3. the text of every page as an independent reader (pdf.js) extracts it;
 * 4. each touched page holds its image only;
 * 5. the pixels of each zone are black in that image;
 * 6. the parts of § 4.3 are gone from the document;
 * 7. no image or Form of a touched page is left but what a kept page draws (§ 4.2.3).
 * A hidden text found on a page the user did not redact is reported as kept, not as a failure,
 * unless it is a searched text the user did not untick there (A2).
 */
export class RedactionVerifier {
  constructor(
    private readonly reader?: PageTextReader,
    private readonly jpeg?: JpegCodec,
  ) {}

  async verify(bytes: Uint8Array, input: VerificationInput): Promise<VerificationReport> {
    const problems: VerificationProblem[] = (await RemovalVerifier.problems(bytes, [])).map(
      (kind) => ({ kind }) as VerificationProblem,
    );
    const document = await PDFDocument.load(bytes, { updateMetadata: false });
    const context = document.context;
    const pageCount = document.getPageCount();
    const touched = new Set(input.zones.map((zone) => zone.page));
    const imageObjects = new Set<string>();
    for (const page of touched) {
      if (page < pageCount) {
        problems.push(...(await this.checkImagePage(document, page, input.zones, imageObjects)));
      }
    }
    problems.push(...this.checkParts(document));
    problems.push(...this.checkDrawings(document, touched, input.evidence.drawings ?? []));

    const targets = targetsOf(input);
    const hits = new Hits();
    const owners = this.keptOwners(document, touched);
    if (this.searchObjects(context, targets, hits, owners, imageObjects)) {
      problems.push({ kind: 'undecodable-stream' });
    }
    this.searchSyntax(bytes, targets, hits);
    if (this.reader !== undefined) {
      const pages = Array.from({ length: pageCount }, (_, index) => index);
      const texts = await this.reader.read(bytes, pages);
      texts.forEach((text, page) => {
        const compact = compactFold(text);
        if (touched.has(page)) {
          if (compact !== '') {
            problems.push({ kind: 'page-not-image', page });
          }
          return;
        }
        for (const target of targets) {
          if (target.compact.some((form) => compact.includes(form))) {
            hits.add(target, new Set([page]));
          }
        }
      });
    }
    const kept = this.judge(targets, hits, problems);
    return { problems: dedupe(problems), kept };
  }

  /** Turns the hits into failures and kept texts (A2). */
  private judge(
    targets: readonly Target[],
    hits: Hits,
    problems: VerificationProblem[],
  ): KeptText[] {
    const kept: KeptText[] = [];
    for (const target of targets) {
      if (hits.outside.has(target)) {
        problems.push({ kind: 'text-left', text: target.label, page: undefined });
      }
      const pages = [...(hits.onPages.get(target) ?? [])].sort((first, second) => first - second);
      if (pages.length === 0) {
        continue;
      }
      const strict = target.strictPages;
      if (strict !== undefined) {
        const stray = pages.filter((page) => !strict.has(page));
        for (const page of stray) {
          problems.push({ kind: 'text-left', text: target.label, page });
        }
        const deliberate = pages.filter((page) => strict.has(page));
        if (deliberate.length > 0) {
          kept.push({ text: target.label, pages: deliberate, deliberate: true });
        }
      } else {
        kept.push({ text: target.label, pages, deliberate: false });
      }
    }
    return kept;
  }

  /** For each object an untouched page reaches, the untouched pages that reach it. */
  private keptOwners(
    document: PDFDocument,
    touched: ReadonlySet<number>,
  ): Map<string, Set<number>> {
    const owners = new Map<string, Set<number>>();
    document.getPages().forEach((page, index) => {
      if (touched.has(index)) {
        return;
      }
      const pending: PDFRef[] = [page.ref];
      const inherited = page.node.Resources();
      if (inherited !== undefined) {
        pushReferences(inherited, pending);
      }
      const seen = new Set<string>();
      for (let ref = pending.pop(); ref !== undefined; ref = pending.pop()) {
        const key = ref.toString();
        if (seen.has(key)) {
          continue;
        }
        seen.add(key);
        const set = owners.get(key) ?? new Set<number>();
        set.add(index);
        owners.set(key, set);
        const object = document.context.lookup(ref);
        if (object !== undefined) {
          pushReferences(object, pending);
        }
      }
    });
    return owners;
  }

  /**
   * Looks for the targets in every object of the file: its strings, and the decoded data of
   * its streams (content streams through their string operands only). Returns whether a
   * stream could not be decoded.
   */
  private searchObjects(
    context: PDFContext,
    targets: readonly Target[],
    hits: Hits,
    owners: ReadonlyMap<string, ReadonlySet<number>>,
    imageObjects: ReadonlySet<string>,
  ): boolean {
    const needles = targets.flatMap((target) => target.needles);
    const byNeedle = new Map<Needle, Target>();
    targets.forEach((target) => {
      target.needles.forEach((needle) => byNeedle.set(needle, target));
    });
    let undecodable = false;
    for (const [ref, object] of context.enumerateIndirectObjects()) {
      const key = ref.toString();
      const type = object instanceof PDFStream ? nameAt(context, object.dict, 'Type') : undefined;
      if (imageObjects.has(key) || type === 'XRef' || type === 'ObjStm') {
        continue;
      }
      const pieces = stringsOf(object);
      if (object instanceof PDFStream && !isBinary(context, object)) {
        try {
          const data = decodedBytes(object);
          const form = nameAt(context, object.dict, 'Subtype') === 'Form';
          for (const piece of form || owners.has(key) ? this.safeContentStrings(data) : [data]) {
            pieces.push(piece);
          }
        } catch {
          undecodable = true;
        }
      }
      const pages = owners.get(key);
      for (const piece of pieces) {
        for (const needle of findNeedles(piece, needles)) {
          const target = byNeedle.get(needle);
          if (target !== undefined) {
            hits.add(target, pages);
          }
        }
        for (const target of targets) {
          if (target.codes.some((codes) => containsBytes(piece, codes))) {
            hits.add(target, pages);
          }
        }
      }
    }
    return undecodable;
  }

  /** The string operands of a content stream, or its whole data when it does not parse. */
  private safeContentStrings(data: Uint8Array): Uint8Array[] {
    try {
      return contentStrings(data);
    } catch {
      return [data];
    }
  }

  /**
   * The strings and comments of the raw file, outside its streams: what was not parsed as an
   * object (a trailing revision, garbage). A target found there and on no kept page fails.
   */
  private searchSyntax(bytes: Uint8Array, targets: readonly Target[], hits: Hits): void {
    const pieces = syntaxStrings(bytes);
    for (const target of targets) {
      if (hits.onPages.has(target) || hits.outside.has(target)) {
        continue;
      }
      const found = pieces.some(
        (piece) =>
          findNeedles(piece, target.needles).size > 0 ||
          target.codes.some((codes) => containsBytes(piece, codes)),
      );
      if (found) {
        hits.add(target, undefined);
      }
    }
  }

  /** Checks 4 and 5 for one touched page; notes its objects so the search skips them. */
  private async checkImagePage(
    document: PDFDocument,
    index: number,
    zones: readonly RedactZone[],
    imageObjects: Set<string>,
  ): Promise<VerificationProblem[]> {
    const context = document.context;
    const node = document.getPage(index).node;
    const notImage: VerificationProblem[] = [{ kind: 'page-not-image', page: index }];
    const resources = resolve(context, node.get(PDFName.of('Resources')));
    const rawContents = node.get(PDFName.of('Contents'));
    const contents = resolve(context, rawContents);
    if (
      !(resources instanceof PDFDict) ||
      !(contents instanceof PDFStream) ||
      !(rawContents instanceof PDFRef) ||
      node.get(PDFName.of('Annots')) !== undefined ||
      resources.keys().some((key) => key.decodeText() !== 'XObject')
    ) {
      return notImage;
    }
    const xObjects = dictAt(context, resources, 'XObject');
    const rawImage = xObjects?.get(PDFName.of('Im0'));
    const image = xObjects === undefined ? undefined : streamAt(context, xObjects, 'Im0');
    if (
      xObjects?.keys().length !== 1 ||
      !(rawImage instanceof PDFRef) ||
      image === undefined ||
      nameAt(context, image.dict, 'Subtype') !== 'Image'
    ) {
      return notImage;
    }
    imageObjects.add(rawContents.toString());
    imageObjects.add(rawImage.toString());
    let placement: Rect | undefined;
    try {
      placement = imagePlacement(decodedBytes(contents));
    } catch {
      placement = undefined;
    }
    if (placement === undefined) {
      return notImage;
    }
    const pageZones = zones.filter((zone) => zone.page === index).map((zone) => zone.rect);
    const black = await this.zonesBlack(context, image, placement, pageZones);
    return black ? [] : [{ kind: 'zone-not-black', page: index }];
  }

  private async zonesBlack(
    context: PDFContext,
    image: PDFStream,
    placement: Rect,
    zones: readonly Rect[],
  ): Promise<boolean> {
    const width = numberAt(context, image.dict, 'Width') ?? 0;
    const height = numberAt(context, image.dict, 'Height') ?? 0;
    const filter = nameAt(context, image.dict, 'Filter');
    const colours = nameAt(context, image.dict, 'ColorSpace');
    const raster: Pick<PageRaster, 'width' | 'height' | 'transform'> = {
      width,
      height,
      transform: [
        width / (placement.x1 - placement.x0),
        0,
        0,
        -height / (placement.y1 - placement.y0),
        (-placement.x0 * width) / (placement.x1 - placement.x0),
        (placement.y1 * height) / (placement.y1 - placement.y0),
      ],
    };
    try {
      if (filter === 'DCTDecode' && image instanceof PDFRawStream) {
        if (this.jpeg === undefined) {
          return false;
        }
        const decoded = await this.jpeg.decode(image.contents);
        return (
          decoded.width === width &&
          decoded.height === height &&
          zonesAreBlack(raster, decoded.rgba, 4, zones)
        );
      }
      const channels = colours === 'DeviceGray' ? 1 : 3;
      if (filter !== 'FlateDecode' || (colours !== 'DeviceGray' && colours !== 'DeviceRGB')) {
        return false;
      }
      // The page image may be larger than an ordinary stream: its exact size is the limit.
      const samples = decodedBytes(image, width * height * channels);
      return zonesAreBlack(raster, samples, channels, zones);
    } catch {
      return false;
    }
  }

  /** Check 6: the parts of § 4.3 left anywhere in the document. */
  /**
   * Point 7 (spec § 4.2.3): an image or a Form a touched page could reach in the original may
   * stay only if a kept page of the written file draws it. A Form's strings are searched with
   * the other objects, but an image holds no text: this is what proves it is gone.
   */
  private checkDrawings(
    document: PDFDocument,
    touched: ReadonlySet<number>,
    prints: readonly string[],
  ): VerificationProblem[] {
    if (prints.length === 0) {
      return [];
    }
    const context = document.context;
    const wanted = new Set(prints);
    const drawn = new Set<string>();
    document.getPages().forEach((page, index) => {
      if (!touched.has(index)) {
        for (const ref of ResourceUsage.drawnBy(context, page.node)) {
          drawn.add(ref);
        }
      }
    });
    for (const [ref, object] of context.enumerateIndirectObjects()) {
      if (
        object instanceof PDFStream &&
        !drawn.has(ref.toString()) &&
        wanted.has(fingerprint(object))
      ) {
        return [{ kind: 'part-left', part: 'drawings' }];
      }
    }
    return [];
  }

  private checkParts(document: PDFDocument): VerificationProblem[] {
    const context = document.context;
    const parts = new Set<DocumentPart>();
    if (context.trailerInfo.Info !== undefined) {
      parts.add('properties');
    }
    const catalog = document.catalog;
    for (const [key, part] of CATALOG_PARTS) {
      if (catalog.get(PDFName.of(key)) !== undefined) {
        parts.add(part);
      }
    }
    const names = dictAt(context, catalog, 'Names');
    if (names?.get(PDFName.of('EmbeddedFiles')) !== undefined) {
      parts.add('attachments');
    }
    if (names?.get(PDFName.of('JavaScript')) !== undefined) {
      parts.add('scripts');
    }
    if (document.getPages().some((page) => page.node.get(PDFName.of('Annots')) !== undefined)) {
      parts.add('annotations');
    }
    for (const [, object] of context.enumerateIndirectObjects()) {
      const dict = object instanceof PDFStream ? object.dict : object;
      if (!(dict instanceof PDFDict)) {
        continue;
      }
      const type = nameAt(context, dict, 'Type');
      if (type === 'Metadata') {
        parts.add('metadata');
      } else if (type === 'EmbeddedFile' || type === 'Filespec') {
        parts.add('attachments');
      }
      if (dict.get(PDFName.of('JS')) !== undefined || nameAt(context, dict, 'S') === 'JavaScript') {
        parts.add('scripts');
      }
    }
    return [...parts].map((part) => ({ kind: 'part-left', part }));
  }
}

/**
 * Where `q W 0 0 H X Y cm /Im0 Do Q` puts the image on the page; `undefined` for any other
 * content (another operator, a turned image, a second drawing).
 */
export function imagePlacement(content: Uint8Array): Rect | undefined {
  const operations = ContentTokenizer.parse(content);
  if (operations.some((operation) => !IMAGE_PAGE_OPERATORS.has(operation.operator))) {
    return undefined;
  }
  const draws = operations.filter((operation) => operation.operator === 'Do');
  const matrices = operations.filter((operation) => operation.operator === 'cm');
  const [draw] = draws;
  const [matrix] = matrices;
  const name = draw?.operands[0];
  if (
    draws.length !== 1 ||
    matrices.length !== 1 ||
    name?.kind !== 'name' ||
    name.value !== 'Im0'
  ) {
    return undefined;
  }
  const values = (matrix?.operands ?? []).map((operand) =>
    operand.kind === 'number' ? operand.value : Number.NaN,
  );
  const [a = 0, b = 1, c = 1, d = 0, e = 0, f = 0] = values;
  if (
    values.length !== 6 ||
    !values.every(Number.isFinite) ||
    b !== 0 ||
    c !== 0 ||
    !(a > 0) ||
    !(d > 0)
  ) {
    return undefined;
  }
  return { x0: e, y0: f, x1: e + a, y1: f + d };
}

function dedupe(problems: readonly VerificationProblem[]): VerificationProblem[] {
  const seen = new Set<string>();
  return problems.filter((problem) => {
    const key = JSON.stringify(problem);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}
