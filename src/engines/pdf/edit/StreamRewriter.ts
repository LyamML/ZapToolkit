import {
  PDFName,
  PDFStream,
  type PDFContext,
  type PDFDict,
  type PDFPage,
  type PDFRawStream,
} from '@cantoo/pdf-lib';

import type { ContentOperation } from '../content/ContentOperand';
import { ContentWriter } from '../content/ContentWriter';
import { pageResources } from '../content/PageContent';
import { decodedBytes, dictAt, resolve } from '../pdfObjects';

/** New operations for content streams and new images, by the path the scan gave them. */
export interface StreamChanges {
  /** Stream path (`''` for the page, `Fx/Fy` for nested XObjects) to its new operations. */
  readonly contents: ReadonlyMap<string, readonly ContentOperation[]>;
  /** `path|name` of an image XObject to the stream that replaces it. */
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

/**
 * Writes the changes of a page back with copy-on-write (spec E7): a Form XObject or an image
 * used by other pages too is copied for this page only, and the resource dictionaries on the
 * way are copied, so nothing shared changes. The page content becomes one new stream; the old
 * streams lose their last reference and leave the file with the garbage collector.
 */
export class StreamRewriter {
  constructor(private readonly context: PDFContext) {}

  apply(page: PDFPage, changes: StreamChanges, pageOperations: readonly ContentOperation[]): void {
    const resources = copyDict(this.context, pageResources(this.context, page));
    this.rewriteLevel(resources, '', changes);
    page.node.set(PDFName.of('Resources'), resources);
    const operations = changes.contents.get('') ?? pageOperations;
    const body = ContentWriter.write(operations);
    const wrapped = new Uint8Array(body.length + 4);
    wrapped.set([0x71, 0x0a]); // "q\n": what the page leaves changed does not leak into additions.
    wrapped.set(body, 2);
    wrapped.set([0x51, 0x0a], body.length + 2); // "Q\n"
    page.node.set(PDFName.of('Contents'), this.context.register(this.context.flateStream(wrapped)));
  }

  /** Copies the XObjects of one resource level that change, and goes down into them. */
  private rewriteLevel(resources: PDFDict, prefix: string, changes: StreamChanges): void {
    const names = new Set<string>();
    const pathOf = (name: string): string => (prefix === '' ? name : `${prefix}/${name}`);
    for (const path of [
      ...changes.contents.keys(),
      ...[...changes.images.keys()].map((key) => key.split('|')[0] ?? ''),
    ]) {
      if (path !== '' && (prefix === '' || path.startsWith(`${prefix}/`))) {
        const rest = prefix === '' ? path : path.slice(prefix.length + 1);
        const head = rest.split('/')[0];
        if (head !== undefined && head !== '') {
          names.add(head);
        }
      }
    }
    const imageNames = [...changes.images.keys()]
      .filter((key) => (key.split('|')[0] ?? '') === prefix)
      .map((key) => key.split('|')[1] ?? '');
    if (names.size === 0 && imageNames.length === 0) {
      return;
    }
    const xObjects = copyDict(this.context, dictAt(this.context, resources, 'XObject'));
    resources.set(PDFName.of('XObject'), xObjects);
    for (const name of imageNames) {
      const replacement = changes.images.get(`${prefix}|${name}`);
      if (replacement !== undefined) {
        xObjects.set(PDFName.of(name), this.context.register(replacement));
      }
    }
    for (const name of names) {
      const original = resolve(this.context, xObjects.get(PDFName.of(name)));
      if (!(original instanceof PDFStream)) {
        continue;
      }
      const path = pathOf(name);
      const operations = changes.contents.get(path);
      const bytes =
        operations === undefined ? decodedBytes(original) : ContentWriter.write(operations);
      const copy = this.context.flateStream(bytes);
      for (const [key, value] of original.dict.entries()) {
        if (!SKIPPED_STREAM_KEYS.has(key.decodeText())) {
          copy.dict.set(key, value);
        }
      }
      const ownResources = copyDict(
        this.context,
        dictAt(this.context, original.dict, 'Resources') ?? resources,
      );
      this.rewriteLevel(ownResources, path, changes);
      copy.dict.set(PDFName.of('Resources'), ownResources);
      xObjects.set(PDFName.of(name), this.context.register(copy));
    }
  }
}
