import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFStream,
  PDFString,
  type PDFContext,
  type PDFDocument,
  type PDFObject,
} from '@cantoo/pdf-lib';

import { decodedBytes, dictAt, resolve } from '../pdfObjects';

/** Parts of a file outside the pages where a removed text can still be written. */
export type RemnantPlace = 'properties' | 'metadata' | 'bookmarks' | 'structure' | 'attachments';

/** Words shorter than this are too common to be worth a warning. */
const MIN_LENGTH = 3;
/** A walk through a tree of the file stops after this many objects. */
const MAX_NODES = 200_000;

/** Info keys Zap writes itself, or that never hold the document's words. */
const SKIPPED_INFO_KEYS = new Set(['Producer', 'Creator', 'CreationDate', 'ModDate', 'Trapped']);

/** The words worth looking for in the removed texts. */
export function wordsOf(texts: readonly string[]): string[] {
  const words = new Set<string>();
  for (const text of texts) {
    for (const word of text.split(/\s+/u)) {
      if (Array.from(word).length >= MIN_LENGTH) {
        words.add(word);
      }
    }
  }
  return [...words];
}

function textOf(value: PDFObject | undefined): string | undefined {
  return value instanceof PDFString || value instanceof PDFHexString
    ? value.decodeText()
    : undefined;
}

function contains(haystack: string, words: readonly string[]): boolean {
  return words.some((word) => haystack.includes(word));
}

/** UTF-8, UTF-16BE and UTF-16LE forms of a word, as an attached file may hold it. */
function byteForms(word: string): Uint8Array[] {
  const utf8 = new TextEncoder().encode(word);
  const big = new Uint8Array(word.length * 2);
  const little = new Uint8Array(word.length * 2);
  for (let index = 0; index < word.length; index += 1) {
    const unit = word.charCodeAt(index);
    big[index * 2] = unit >> 8;
    big[index * 2 + 1] = unit & 0xff;
    little[index * 2] = unit & 0xff;
    little[index * 2 + 1] = unit >> 8;
  }
  return [utf8, big, little];
}

function includesBytes(haystack: Uint8Array, needle: Uint8Array): boolean {
  const first = needle[0] ?? 0;
  for (let at = haystack.indexOf(first); at >= 0; at = haystack.indexOf(first, at + 1)) {
    let index = 1;
    while (index < needle.length && haystack[at + index] === needle[index]) {
      index += 1;
    }
    if (index === needle.length) {
      return true;
    }
  }
  return false;
}

/** Every string reachable from an object, through dictionaries and arrays (not references). */
function stringsUnder(context: PDFContext, root: PDFObject | undefined, follow: boolean): string[] {
  const found: string[] = [];
  const pending: (PDFObject | undefined)[] = [root];
  const seen = new Set<PDFObject>();
  for (
    let next = pending.pop();
    next !== undefined && seen.size < MAX_NODES;
    next = pending.pop()
  ) {
    const value = follow ? resolve(context, next) : next;
    if (value === undefined || seen.has(value)) {
      continue;
    }
    seen.add(value);
    const text = textOf(value);
    if (text !== undefined) {
      found.push(text);
    } else if (value instanceof PDFDict) {
      for (const [key, item] of value.entries()) {
        // The parent link and the pages lead out of the tree.
        if (
          key.decodeText() !== 'P' &&
          key.decodeText() !== 'Pg' &&
          key.decodeText() !== 'Parent'
        ) {
          pending.push(item);
        }
      }
    } else if (value instanceof PDFArray) {
      pending.push(...value.asArray());
    }
  }
  return found;
}

/**
 * Looks for the words of a removed text outside the pages of a written file (spec § 6): in the
 * document properties, the XMP metadata, the bookmarks, the structure tree and the attached
 * files. Zap does not rewrite these parts; the editor tells the user where a word is left.
 */
export const RemnantFinder = {
  find(document: PDFDocument, removedTexts: readonly string[]): RemnantPlace[] {
    const words = wordsOf(removedTexts);
    if (words.length === 0) {
      return [];
    }
    const context = document.context;
    const catalog = document.catalog;
    const places: RemnantPlace[] = [];
    const info = resolve(context, context.trailerInfo.Info);
    if (
      info instanceof PDFDict &&
      info
        .entries()
        .some(
          ([key, value]) =>
            !SKIPPED_INFO_KEYS.has(key.decodeText()) &&
            contains(textOf(resolve(context, value)) ?? '', words),
        )
    ) {
      places.push('properties');
    }
    const metadata = resolve(context, catalog.get(PDFName.of('Metadata')));
    if (metadata instanceof PDFStream) {
      const xmp = new TextDecoder().decode(decodedBytes(metadata));
      if (contains(xmp, words)) {
        places.push('metadata');
      }
    }
    if (
      contains(stringsUnder(context, catalog.get(PDFName.of('Outlines')), true).join('\n'), words)
    ) {
      places.push('bookmarks');
    }
    if (
      contains(
        stringsUnder(context, catalog.get(PDFName.of('StructTreeRoot')), true).join('\n'),
        words,
      )
    ) {
      places.push('structure');
    }
    if (this.inAttachments(context, catalog, words)) {
      places.push('attachments');
    }
    return places;
  },

  inAttachments(context: PDFContext, catalog: PDFDict, words: readonly string[]): boolean {
    const names = dictAt(context, catalog, 'Names');
    const tree = names === undefined ? undefined : names.get(PDFName.of('EmbeddedFiles'));
    if (tree === undefined) {
      return false;
    }
    const forms = words.flatMap(byteForms);
    const pending: (PDFObject | undefined)[] = [tree];
    const seen = new Set<PDFObject>();
    for (
      let next = pending.pop();
      next !== undefined && seen.size < MAX_NODES;
      next = pending.pop()
    ) {
      const value = resolve(context, next);
      if (value === undefined || seen.has(value)) {
        continue;
      }
      seen.add(value);
      if (value instanceof PDFStream) {
        try {
          const bytes = decodedBytes(value);
          if (forms.some((form) => includesBytes(bytes, form))) {
            return true;
          }
        } catch {
          // A file that does not decode cannot be searched; its raw bytes stay unread.
        }
      } else if (value instanceof PDFDict) {
        pending.push(...value.values());
      } else if (value instanceof PDFArray) {
        pending.push(...value.asArray());
      } else if (contains(textOf(value) ?? '', words)) {
        return true;
      }
    }
    return false;
  },
};
