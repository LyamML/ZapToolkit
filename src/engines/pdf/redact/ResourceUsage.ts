import {
  PDFArray,
  PDFDict,
  PDFName,
  PDFRef,
  PDFStream,
  type PDFContext,
  type PDFObject,
  type PDFPageLeaf,
} from '@cantoo/pdf-lib';

import type { ContentOperand } from '../content/ContentOperand';
import { ContentTokenizer } from '../content/ContentTokenizer';
import { decodedBytes, resolve } from '../pdfObjects';

/** Resource categories a content stream calls by name (ISO 32000-1, § 7.8.3). */
const NAMED_CATEGORIES = [
  'Font',
  'XObject',
  'ExtGState',
  'ColorSpace',
  'Pattern',
  'Shading',
  'Properties',
] as const;
/** Forms inside Forms deeper than this are not read: all they hold counts as drawn. */
const MAX_DEPTH = 8;
/** Keys that lead out of a resource, to the page tree or a page: never followed. */
const BACK_LINKS = new Set(['Parent', 'P']);

/** Every name a content stream uses as an operand, inline image dictionaries included. */
export function contentNames(bytes: Uint8Array): Set<string> {
  const names = new Set<string>();
  const pending: ContentOperand[] = [];
  for (const operation of ContentTokenizer.parse(bytes)) {
    for (const operand of operation.operands) {
      pending.push(operand);
    }
  }
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    if (next.kind === 'name') {
      names.add(next.value);
    } else if (next.kind === 'array') {
      for (const item of next.items) {
        pending.push(item);
      }
    } else if (next.kind === 'dict') {
      for (const [, value] of next.entries) {
        pending.push(value);
      }
    }
  }
  return names;
}

/** The subtype of a stream that can draw a hidden part of a page: an image or a Form. */
function drawingKind(context: PDFContext, stream: PDFStream): 'Image' | 'Form' | undefined {
  const subtype = resolve(context, stream.dict.get(PDFName.of('Subtype')));
  const name = subtype instanceof PDFName ? subtype.decodeText() : undefined;
  return name === 'Image' || name === 'Form' ? name : undefined;
}

/**
 * A short print of a stream's bytes as stored (two FNV-1a hashes and the length): the same
 * image or Form is found again in the written file, whatever number it gets there.
 */
export function fingerprint(stream: PDFStream): string {
  const bytes = stream.getContents();
  let first = 0x811c9dc5;
  let second = 0x01000193;
  for (const byte of bytes) {
    first = Math.imul(first ^ byte, 0x01000193) >>> 0;
    second = Math.imul(second ^ byte, 0x811c9dc5) >>> 0;
  }
  return `${String(bytes.length)}:${first.toString(16)}:${second.toString(16)}`;
}

/** What the content of a page really uses, and whether all of it could be read. */
export interface PageUsage {
  /** The objects the page draws: images, Forms, fonts and what they lead to. */
  readonly drawn: ReadonlySet<string>;
  /** False when a content stream could not be read: its resources were then kept whole. */
  readonly complete: boolean;
}

/** Adds to `drawn` every object `value` leads to, without leaving through a back link. */
function reach(context: PDFContext, value: PDFObject, drawn: Set<string>): void {
  const pending: PDFObject[] = [value];
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    if (next instanceof PDFRef) {
      const key = next.toString();
      if (drawn.has(key)) {
        continue;
      }
      drawn.add(key);
      const object = context.lookup(next);
      if (object !== undefined) {
        pending.push(object);
      }
    } else if (next instanceof PDFStream) {
      pending.push(next.dict);
    } else if (next instanceof PDFDict) {
      for (const [key, item] of next.entries()) {
        if (!BACK_LINKS.has(key.decodeText())) {
          pending.push(item);
        }
      }
    } else if (next instanceof PDFArray) {
      for (const item of next.asArray()) {
        pending.push(item);
      }
    }
  }
}

/** The decoded streams of a `Contents` entry, a stream or an array of streams. */
function contentStreams(context: PDFContext, contents: PDFObject | undefined): PDFStream[] {
  const value = resolve(context, contents);
  if (value instanceof PDFStream) {
    return [value];
  }
  if (!(value instanceof PDFArray)) {
    return [];
  }
  const streams: PDFStream[] = [];
  for (const item of value.asArray()) {
    const stream = resolve(context, item);
    if (stream instanceof PDFStream) {
      streams.push(stream);
    }
  }
  return streams;
}

/** The names of streams read as content, or `undefined` when one does not read. */
function namesOf(streams: readonly PDFStream[]): Set<string> | undefined {
  const names = new Set<string>();
  try {
    for (const stream of streams) {
      for (const name of contentNames(decodedBytes(stream))) {
        names.add(name);
      }
    }
  } catch {
    return undefined;
  }
  return names;
}

/** A stream that holds content of its own: a Form XObject or a tiling pattern. */
function isContentStream(context: PDFContext, value: PDFObject): value is PDFStream {
  if (!(value instanceof PDFStream)) {
    return false;
  }
  const subtype = resolve(context, value.dict.get(PDFName.of('Subtype')));
  const patternType = resolve(context, value.dict.get(PDFName.of('PatternType')));
  return (
    (subtype instanceof PDFName && subtype.decodeText() === 'Form') ||
    (patternType !== undefined && patternType.toString() === '1')
  );
}

/** A Type 3 font without resources of its own: its glyphs use those of whoever draws it. */
function borrowingType3(context: PDFContext, value: PDFObject): PDFDict | undefined {
  if (!(value instanceof PDFDict)) {
    return undefined;
  }
  const subtype = resolve(context, value.get(PDFName.of('Subtype')));
  const isType3 = subtype instanceof PDFName && subtype.decodeText() === 'Type3';
  const procs = resolve(context, value.get(PDFName.of('CharProcs')));
  return isType3 && !value.has(PDFName.of('Resources')) && procs instanceof PDFDict
    ? procs
    : undefined;
}

/** One resource dictionary being worked out: kept whole when a stream using it does not read. */
interface Frame {
  whole: boolean;
}

/**
 * Works out what one content scope uses: a page, or a Form with its own resources. A Form
 * or a Type 3 font that has no resources draws with those of the scope, so its names join
 * the scope until nothing new appears.
 */
class Scope {
  complete = true;

  constructor(
    private readonly context: PDFContext,
    private readonly drawn: Set<string>,
    private readonly prune: boolean,
  ) {}

  /** The resources pruned to `names`, as a new dictionary (the original is left alone). */
  use(resources: PDFDict | undefined, names: Set<string>, depth: number): PDFDict | undefined {
    if (resources === undefined) {
      return undefined;
    }
    const done = new Set<string>();
    const frame: Frame = { whole: false };
    let grew = true;
    while (grew) {
      grew = false;
      for (const category of NAMED_CATEGORIES) {
        const entries = resolve(this.context, resources.get(PDFName.of(category)));
        if (!(entries instanceof PDFDict)) {
          continue;
        }
        for (const [key, value] of entries.entries()) {
          const id = `${category}/${key.decodeText()}`;
          if (names.has(key.decodeText()) && !done.has(id)) {
            done.add(id);
            grew = this.entry(value, names, depth, frame) || grew;
          }
        }
      }
    }
    if (frame.whole) {
      // A stream drawn with these resources did not read: none of them can be dropped.
      this.complete = false;
      reach(this.context, resources, this.drawn);
      return resources;
    }
    return this.copy(resources, done);
  }

  /** Marks one used entry as drawn; true when it added names to the scope. */
  private entry(value: PDFObject, names: Set<string>, depth: number, frame: Frame): boolean {
    if (value instanceof PDFRef) {
      this.drawn.add(value.toString());
    }
    const object = resolve(this.context, value);
    if (object === undefined) {
      return false;
    }
    if (isContentStream(this.context, object) && depth < MAX_DEPTH) {
      return this.form(object, names, depth, frame);
    }
    const procs = borrowingType3(this.context, object);
    reach(this.context, object, this.drawn);
    return procs === undefined
      ? false
      : this.borrow(contentStreams(this.context, procsArray(procs)), names, frame);
  }

  /** A Form: its own resources make a new scope; without them, it borrows the current one. */
  private form(stream: PDFStream, names: Set<string>, depth: number, frame: Frame): boolean {
    for (const [key, item] of stream.dict.entries()) {
      if (key.decodeText() !== 'Resources' && !BACK_LINKS.has(key.decodeText())) {
        reach(this.context, item, this.drawn);
      }
    }
    const own = resolve(this.context, stream.dict.get(PDFName.of('Resources')));
    if (!(own instanceof PDFDict)) {
      return this.borrow([stream], names, frame);
    }
    const inner = namesOf([stream]);
    if (inner === undefined) {
      this.complete = false;
      reach(this.context, own, this.drawn);
      return false;
    }
    const pruned = this.use(own, inner, depth + 1);
    if (this.prune && pruned !== undefined) {
      // A new dictionary on the Form: another Form sharing the old one keeps it whole.
      stream.dict.set(PDFName.of('Resources'), pruned);
    }
    return false;
  }

  /** Adds the names of streams drawn with the current scope's resources. */
  private borrow(streams: readonly PDFStream[], names: Set<string>, frame: Frame): boolean {
    const found = namesOf(streams);
    if (found === undefined) {
      frame.whole = true;
      return false;
    }
    const before = names.size;
    for (const name of found) {
      names.add(name);
    }
    return names.size > before;
  }

  /** A copy of `resources` whose named categories hold only the entries in `used`. */
  private copy(resources: PDFDict, used: ReadonlySet<string>): PDFDict {
    const result = this.context.obj({});
    for (const [key, value] of resources.entries()) {
      const category = key.decodeText();
      if (!(NAMED_CATEGORIES as readonly string[]).includes(category)) {
        result.set(key, value);
        continue;
      }
      const entries = resolve(this.context, value);
      if (!(entries instanceof PDFDict)) {
        continue;
      }
      const kept = this.context.obj({});
      for (const [name, item] of entries.entries()) {
        if (used.has(`${category}/${name.decodeText()}`)) {
          kept.set(name, item);
        }
      }
      if (kept.keys().length > 0) {
        result.set(key, kept);
      }
    }
    return result;
  }
}

/** The glyph procedures of a Type 3 font, as an array `contentStreams` reads. */
function procsArray(procs: PDFDict): PDFArray {
  const array = PDFArray.withContext(procs.context);
  for (const value of procs.values()) {
    array.push(value);
  }
  return array;
}

/**
 * What a page's content really draws, so that the shared resources of a redacted page do
 * not stay in the file through a kept page (spec § 4.2.3). Each kept page gets its own
 * resource dictionary, holding only the fonts, images, Forms and states its content calls
 * by name (and, inside a Form, what the Form calls); the rest becomes an orphan the sweep
 * removes. When a stream does not read, its resources are kept whole: nothing is guessed.
 */
export const ResourceUsage = {
  usage(
    context: PDFContext,
    node: PDFPageLeaf,
    prune = false,
  ): PageUsage & { resources?: PDFDict } {
    const drawn = new Set<string>();
    const scope = new Scope(context, drawn, prune);
    const contents = node.get(PDFName.of('Contents'));
    for (const stream of contentStreams(context, contents)) {
      reach(context, stream, drawn);
    }
    if (contents instanceof PDFRef) {
      drawn.add(contents.toString());
    }
    const raw = resolve(context, node.Resources());
    const resources = raw instanceof PDFDict ? raw : undefined;
    const names = namesOf(contentStreams(context, contents));
    if (names === undefined) {
      if (resources !== undefined) {
        reach(context, resources, drawn);
      }
      return { drawn, complete: false };
    }
    const pruned = scope.use(resources, names, 0);
    return {
      drawn,
      complete: scope.complete,
      ...(pruned === undefined ? {} : { resources: pruned }),
    };
  },

  /**
   * The images and Forms a page can reach, through its own or inherited resources and its
   * annotations, without leaving for another page or the tree.
   */
  drawings(context: PDFContext, node: PDFPageLeaf): PDFStream[] {
    const found: PDFStream[] = [];
    const seen = new Set<PDFObject>();
    const pending: PDFObject[] = [];
    for (const [key, value] of node.entries()) {
      if (key.decodeText() !== 'Resources' && !BACK_LINKS.has(key.decodeText())) {
        pending.push(value);
      }
    }
    const resources = node.Resources();
    if (resources !== undefined) {
      pending.push(resources);
    }
    for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
      const object = resolve(context, next);
      if (object === undefined || seen.has(object)) {
        continue;
      }
      seen.add(object);
      const dict = object instanceof PDFStream ? object.dict : object;
      if (object instanceof PDFStream && drawingKind(context, object) !== undefined) {
        found.push(object);
      }
      if (dict instanceof PDFDict) {
        const type = resolve(context, dict.get(PDFName.of('Type')));
        if (type instanceof PDFName && ['Page', 'Pages'].includes(type.decodeText())) {
          continue;
        }
        for (const [key, value] of dict.entries()) {
          if (!BACK_LINKS.has(key.decodeText())) {
            pending.push(value);
          }
        }
      } else if (object instanceof PDFArray) {
        for (const item of object.asArray()) {
          pending.push(item);
        }
      }
    }
    return found;
  },

  /** The objects a page draws, without changing anything. */
  drawnBy(context: PDFContext, node: PDFPageLeaf): ReadonlySet<string> {
    return ResourceUsage.usage(context, node).drawn;
  },

  /**
   * Gives the page its own resources, pruned to what it draws. False when part of the
   * content could not be read: the page then keeps its resources whole.
   */
  prunePage(context: PDFContext, node: PDFPageLeaf): boolean {
    const usage = ResourceUsage.usage(context, node, true);
    if (!usage.complete && usage.resources === undefined) {
      return false;
    }
    if (usage.resources !== undefined) {
      node.set(PDFName.of('Resources'), usage.resources);
    }
    return usage.complete;
  },
};
