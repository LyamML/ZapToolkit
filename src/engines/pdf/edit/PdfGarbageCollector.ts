import {
  PDFArray,
  PDFDict,
  PDFRef,
  PDFStream,
  type PDFContext,
  type PDFObject,
} from '@cantoo/pdf-lib';

/** The references an object points to, directly or through nested arrays and dictionaries. */
function referencesOf(object: PDFObject, found: PDFRef[]): void {
  const pending: PDFObject[] = [object];
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    if (next instanceof PDFRef) {
      found.push(next);
    } else if (next instanceof PDFDict) {
      for (const value of next.values()) {
        pending.push(value);
      }
    } else if (next instanceof PDFStream) {
      pending.push(next.dict);
    } else if (next instanceof PDFArray) {
      // A loop, not a spread: an array of 100 000 items would overflow the call stack.
      for (const item of next.asArray()) {
        pending.push(item);
      }
    }
  }
}

/**
 * Removes every indirect object that nothing reachable from the trailer points to (spec
 * § 4.3): replaced content streams, objects of older revisions, orphans of the input file.
 * pdf-lib writes every object of its context, so an old stream left there would keep the
 * removed text in the file. A mark-and-sweep, iterative: no deep recursion on long chains.
 */
export const PdfGarbageCollector = {
  /** The objects reachable from the trailer (`Root`, `Info`). */
  reachable(context: PDFContext): Set<string> {
    const seen = new Set<string>();
    const pending: PDFRef[] = [];
    const roots = [context.trailerInfo.Root, context.trailerInfo.Info];
    for (const root of roots) {
      if (root !== undefined) {
        referencesOf(root, pending);
      }
    }
    for (let ref = pending.pop(); ref !== undefined; ref = pending.pop()) {
      const key = ref.toString();
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      const object = context.lookup(ref);
      if (object !== undefined) {
        referencesOf(object, pending);
      }
    }
    return seen;
  },

  /** The references of the objects nothing reaches. */
  unreachable(context: PDFContext): PDFRef[] {
    const reachable = PdfGarbageCollector.reachable(context);
    return context
      .enumerateIndirectObjects()
      .map(([ref]) => ref)
      .filter((ref) => !reachable.has(ref.toString()));
  },

  /** Deletes the unreachable objects; returns how many were removed. */
  collect(context: PDFContext): number {
    const orphans = PdfGarbageCollector.unreachable(context);
    for (const ref of orphans) {
      context.delete(ref);
    }
    return orphans.length;
  },
};
