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
/**
 * The values each opening key may hold (ISO 32000-2, § 7.7.2): a name is free text, so any
 * other value could carry a hidden word. Opening modes that point at something removed
 * (bookmarks, attachments, layers) fall back to the plain one.
 */
const CATALOG_VALUES: Readonly<Record<string, ReadonlySet<string>>> = {
  PageLayout: new Set([
    'SinglePage',
    'OneColumn',
    'TwoColumnLeft',
    'TwoColumnRight',
    'TwoPageLeft',
    'TwoPageRight',
  ]),
  PageMode: new Set(['UseNone', 'FullScreen']),
  Version: new Set(['1.0', '1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '1.7', '2.0']),
};
/**
 * A language tag (BCP 47 shape: a primary language of 2 or 3 letters, then short subtags).
 * Anything else in `Lang` could be free text, such as a name: it is dropped.
 */
const LANGUAGE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8}){0,3}$/;

/** Keys a page inherits from the tree (ISO 32000-2, § 7.7.3.4): moved down onto the pages. */
const INHERITED_KEYS = ['Resources', 'MediaBox', 'CropBox', 'Rotate'];
/** The only keys a node of the page tree keeps: its children. */
const TREE_KEYS = new Set(['Type', 'Kids', 'Count', 'Parent']);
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

    keepOnly(catalog, CATALOG_KEYS);
    for (const [key, allowed] of Object.entries(CATALOG_VALUES)) {
      const value = catalog.get(PDFName.of(key));
      const name = nameOf(context, value);
      if (value !== undefined && !(name !== undefined && allowed.has(name))) {
        catalog.delete(PDFName.of(key));
      }
    }
    const lang = resolve(context, catalog.get(PDFName.of('Lang')));
    const langText =
      lang instanceof PDFString || lang instanceof PDFHexString ? lang.decodeText() : undefined;
    if (lang !== undefined && !(langText !== undefined && LANGUAGE.test(langText))) {
      catalog.delete(PDFName.of('Lang'));
    }

    const leaves = new Set(pages);
    for (const page of pages) {
      this.inherit(context, page);
    }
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

  /**
   * Writes on a page what it inherits from the tree, so that the tree can let go of it: a
   * resource left on a node would stay reachable, and so in the file, after the pages that
   * drew it are redacted (spec § 4.2.3).
   */
  inherit(context: PDFContext, page: PDFDict): void {
    for (const key of INHERITED_KEYS) {
      const name = PDFName.of(key);
      if (page.has(name)) {
        continue;
      }
      const seen = new Set<PDFDict>([page]);
      let node = resolve(context, page.get(PDFName.of('Parent')));
      while (node instanceof PDFDict && !seen.has(node)) {
        seen.add(node);
        const value = node.get(name);
        if (value !== undefined) {
          page.set(name, value);
          break;
        }
        node = resolve(context, node.get(PDFName.of('Parent')));
      }
    }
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
