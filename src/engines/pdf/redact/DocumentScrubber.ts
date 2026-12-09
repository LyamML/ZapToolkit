import {
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFRef,
  PDFStream,
  PDFString,
  type PDFContext,
  type PDFObject,
} from '@cantoo/pdf-lib';

import { resolve } from '../pdfObjects';

/** What the document had and lost, for the verification panel and the tests. */
export interface ScrubReport {
  readonly metadata: boolean;
  readonly annotations: boolean;
  readonly form: boolean;
  readonly attachments: boolean;
  readonly bookmarks: boolean;
  readonly structure: boolean;
  readonly scripts: boolean;
}

/** The only keys a catalogue keeps: the page tree and how a viewer opens the file. */
const CATALOG_KEYS = new Set(['Type', 'Pages', 'PageLayout', 'PageMode', 'Version', 'Lang']);
/** Opening modes that point at something removed fall back to the plain one. */
const PAGE_MODES = new Set(['UseNone', 'FullScreen']);
/**
 * A language tag (BCP 47 shape: a primary language of 2 or 3 letters, then short subtags).
 * Anything else in `Lang` could be free text, such as a name: it is dropped.
 */
const LANGUAGE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8}){0,3}$/;

/** The only keys a node of the page tree keeps (its children and what pages inherit). */
const TREE_KEYS = new Set([
  'Type',
  'Kids',
  'Count',
  'Parent',
  'Resources',
  'MediaBox',
  'CropBox',
  'Rotate',
]);
/** The only keys a page keeps: what draws it. No annotation, thumbnail, private data, action. */
const PAGE_KEYS = new Set([
  'Type',
  'Parent',
  'Resources',
  'Contents',
  'MediaBox',
  'CropBox',
  'BleedBox',
  'TrimBox',
  'ArtBox',
  'Rotate',
  'Group',
  'UserUnit',
]);
/** Keys removed from every object of the file: metadata and private copies may repeat text. */
const EVERYWHERE = ['Metadata', 'PieceInfo', 'StructParent', 'StructParents'];

function keepOnly(dict: PDFDict, keys: ReadonlySet<string>): boolean {
  let removed = false;
  for (const key of dict.keys()) {
    if (!keys.has(key.decodeText())) {
      dict.delete(key);
      removed = true;
    }
  }
  return removed;
}

function has(dict: PDFDict, key: string): boolean {
  return dict.get(PDFName.of(key)) !== undefined;
}

function nameOf(context: PDFContext, value: PDFObject | undefined): string | undefined {
  const resolved = resolve(context, value);
  return resolved instanceof PDFName ? resolved.decodeText() : undefined;
}

/**
 * Takes out of the whole document what can repeat a hidden text (spec § 4.3, D-059): the
 * document information and XMP metadata, every annotation and the form, attached files,
 * bookmarks, page labels, the structure tree (its `ActualText` and `Alt`), layers, embedded
 * thumbnails, applications' private data, scripts and actions. The catalogue, the page tree
 * and the pages keep only the keys they need to be drawn: a key nobody knows is dropped
 * rather than kept. What becomes unreachable is swept afterwards.
 */
export const DocumentScrubber = {
  scrub(context: PDFContext, catalog: PDFDict, pages: readonly PDFDict[]): ScrubReport {
    const report = {
      metadata: context.trailerInfo.Info !== undefined || has(catalog, 'Metadata'),
      annotations: pages.some((page) => has(page, 'Annots')),
      form: has(catalog, 'AcroForm'),
      attachments: false,
      bookmarks: has(catalog, 'Outlines'),
      structure: has(catalog, 'StructTreeRoot') || has(catalog, 'MarkInfo'),
      scripts: has(catalog, 'OpenAction') || has(catalog, 'AA'),
    };
    const names = resolve(context, catalog.get(PDFName.of('Names')));
    if (names instanceof PDFDict) {
      report.attachments = has(names, 'EmbeddedFiles');
      report.scripts ||= has(names, 'JavaScript');
    }
    delete context.trailerInfo.Info;
    delete context.trailerInfo.ID;

    const mode = nameOf(context, catalog.get(PDFName.of('PageMode')));
    keepOnly(catalog, CATALOG_KEYS);
    if (mode !== undefined && !PAGE_MODES.has(mode)) {
      catalog.delete(PDFName.of('PageMode'));
    }
    const lang = resolve(context, catalog.get(PDFName.of('Lang')));
    const langText =
      lang instanceof PDFString || lang instanceof PDFHexString ? lang.decodeText() : undefined;
    if (lang !== undefined && !(langText !== undefined && LANGUAGE.test(langText))) {
      catalog.delete(PDFName.of('Lang'));
    }

    const leaves = new Set(pages);
    this.scrubTree(context, catalog, leaves);
    for (const page of pages) {
      keepOnly(page, PAGE_KEYS);
    }
    for (const [, object] of context.enumerateIndirectObjects()) {
      const dict = object instanceof PDFStream ? object.dict : object;
      if (dict instanceof PDFDict) {
        for (const key of EVERYWHERE) {
          dict.delete(PDFName.of(key));
        }
      }
    }
    return report;
  },

  /** Keeps only the structural keys of the intermediate nodes of the page tree. */
  scrubTree(context: PDFContext, catalog: PDFDict, leaves: ReadonlySet<PDFDict>): void {
    const root = resolve(context, catalog.get(PDFName.of('Pages')));
    const pending: PDFObject[] = root === undefined ? [] : [root];
    const seen = new Set<PDFDict>();
    for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
      const node = next instanceof PDFRef ? context.lookup(next) : next;
      if (!(node instanceof PDFDict) || seen.has(node) || leaves.has(node)) {
        continue;
      }
      seen.add(node);
      keepOnly(node, TREE_KEYS);
      const kids = resolve(context, node.get(PDFName.of('Kids')));
      if (kids instanceof PDFArray) {
        for (const kid of kids.asArray()) {
          pending.push(kid);
        }
      }
    }
  },
};
