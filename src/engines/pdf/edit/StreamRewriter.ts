import {
  PDFName,
  PDFStream,
  type PDFContext,
  type PDFDict,
  type PDFPage,
  type PDFRawStream,
  type PDFRef,
} from '@cantoo/pdf-lib';

import { balancedWrap } from '../content/ContentBalance';
import { name, op, type ContentOperation } from '../content/ContentOperand';
import { ContentWriter } from '../content/ContentWriter';
import { pageResources } from '../content/PageContent';
import { parentPath, segmentsOf } from '../content/StreamPath';
import { dictAt, resolve } from '../pdfObjects';

/** New operations for content streams and new images, by the path the scan gave them. */
export interface StreamChanges {
  /** Stream path (`''` for the page, see `StreamPath`) to its new operations. */
  readonly contents: ReadonlyMap<string, readonly ContentOperation[]>;
  /** `path|operation` of the `Do` that draws an image, to the image that replaces it there. */
  readonly images: ReadonlyMap<string, PDFRawStream>;
}

/** A shallow copy of a dictionary: the copy can change without touching the original. */
function copyDict(context: PDFContext, dict: PDFDict | undefined): PDFDict {
  const copy = context.obj({});
  for (const [key, value] of dict?.entries() ?? []) {
    copy.set(key, value);
  }
  return copy;
}

const SKIPPED_STREAM_KEYS = new Set(['Length', 'Filter', 'DecodeParms']);

/** A name not yet used in the dictionary, made from `base`. */
function freeName(dict: PDFDict, base: string): string {
  let candidate = base;
  for (let index = 2; dict.has(PDFName.of(candidate)); index += 1) {
    candidate = `${base}_${String(index)}`;
  }
  return candidate;
}

/** The stream path of a change key (`path` or `path|operation`). */
function pathOfKey(key: string): string {
  const at = key.lastIndexOf('|');
  return at < 0 ? key : key.slice(0, at);
}

/** Wraps a body between the text of `prefix` and `suffix`. */
function framed(prefix: string, body: Uint8Array, suffix: string): Uint8Array {
  const encoder = new TextEncoder();
  const head = encoder.encode(prefix);
  const tail = encoder.encode(suffix);
  const out = new Uint8Array(head.length + body.length + tail.length);
  out.set(head);
  out.set(body, head.length);
  out.set(tail, head.length + body.length);
  return out;
}

/**
 * Writes the changes of a page back with copy-on-write (spec E7): each call (`Do`) of a Form
 * XObject or of an image that changes gets its own copy under a new name, so another page, or
 * another call on the same page, keeps the original. Resource dictionaries on the way are
 * copied too. The page content becomes one new stream; the old streams lose their last
 * reference and leave the file with the garbage collector.
 */
export class StreamRewriter {
  constructor(private readonly context: PDFContext) {}

  apply(
    page: PDFPage,
    changes: StreamChanges,
    streams: ReadonlyMap<string, readonly ContentOperation[]>,
  ): void {
    const resources = copyDict(this.context, pageResources(this.context, page));
    const operations = this.rewrite('', resources, changes, streams);
    page.node.set(PDFName.of('Resources'), resources);
    // What the page leaves changed (graphics state, an open text block) never leaks into
    // what Zap adds after it.
    const { prefix, suffix } = balancedWrap(operations);
    const body = framed(prefix, ContentWriter.write(operations), suffix);
    page.node.set(PDFName.of('Contents'), this.context.register(this.context.flateStream(body)));
  }

  /** The new operations of one stream; the XObjects it calls that change are copied. */
  private rewrite(
    path: string,
    resources: PDFDict,
    changes: StreamChanges,
    streams: ReadonlyMap<string, readonly ContentOperation[]>,
  ): ContentOperation[] {
    const operations = [...(changes.contents.get(path) ?? streams.get(path) ?? [])];
    const images = [...changes.images].flatMap(([key, image]) =>
      pathOfKey(key) === path
        ? [{ index: Number(key.slice(key.lastIndexOf('|') + 1)), image }]
        : [],
    );
    const children = new Map<number, string>();
    for (const key of [...changes.contents.keys(), ...changes.images.keys()]) {
      for (let child = pathOfKey(key); child !== '' && child !== path; child = parentPath(child)) {
        const segment = segmentsOf(child).at(-1);
        if (parentPath(child) === path && segment !== undefined) {
          children.set(segment.op, child);
        }
      }
    }
    if (images.length === 0 && children.size === 0) {
      return operations;
    }
    const xObjects = copyDict(this.context, dictAt(this.context, resources, 'XObject'));
    resources.set(PDFName.of('XObject'), xObjects);
    const replaced = new Set<string>();
    const redirect = (index: number, ref: PDFRef): void => {
      const original = operations[index]?.operands[0];
      if (operations[index]?.operator !== 'Do' || original?.kind !== 'name') {
        return;
      }
      const fresh = freeName(xObjects, `${original.value}_z${String(index)}`);
      xObjects.set(PDFName.of(fresh), ref);
      operations[index] = op('Do', name(fresh));
      replaced.add(original.value);
    };
    for (const { index, image } of images) {
      redirect(index, this.context.register(image));
    }
    for (const [index, child] of children) {
      const segment = segmentsOf(child).at(-1);
      const original =
        segment === undefined
          ? undefined
          : resolve(this.context, xObjects.get(PDFName.of(segment.name)));
      if (!(original instanceof PDFStream)) {
        continue;
      }
      const ownResources = copyDict(
        this.context,
        dictAt(this.context, original.dict, 'Resources') ?? resources,
      );
      const childOperations = this.rewrite(child, ownResources, changes, streams);
      const copy = this.context.flateStream(ContentWriter.write(childOperations));
      for (const [key, value] of original.dict.entries()) {
        if (!SKIPPED_STREAM_KEYS.has(key.decodeText())) {
          copy.dict.set(key, value);
        }
      }
      copy.dict.set(PDFName.of('Resources'), ownResources);
      redirect(index, this.context.register(copy));
    }
    this.dropUnused(xObjects, replaced, operations);
    return operations;
  }

  /**
   * Takes the replaced names no `Do` of the stream calls any more out of its own copy of the
   * XObject dictionary, so the original (with the removed text or pixels) leaves the file.
   * A form that inherits these resources (no `Resources` of its own) may still call them:
   * then nothing is dropped.
   */
  private dropUnused(
    xObjects: PDFDict,
    replaced: ReadonlySet<string>,
    operations: readonly ContentOperation[],
  ): void {
    const called = new Set<string>();
    for (const operation of operations) {
      const operand = operation.operands[0];
      if (operation.operator === 'Do' && operand?.kind === 'name') {
        called.add(operand.value);
      }
    }
    for (const key of called) {
      const target = resolve(this.context, xObjects.get(PDFName.of(key)));
      if (
        target instanceof PDFStream &&
        String(target.dict.get(PDFName.of('Subtype'))) === '/Form' &&
        dictAt(this.context, target.dict, 'Resources') === undefined
      ) {
        return;
      }
    }
    for (const key of replaced) {
      if (!called.has(key)) {
        xObjects.delete(PDFName.of(key));
      }
    }
  }
}
