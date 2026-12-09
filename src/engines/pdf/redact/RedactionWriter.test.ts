import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString } from '@cantoo/pdf-lib';

import { pageContentBytes } from '../content/PageContent';
import { incrementalPdf, quotePdf } from '../edit/fixtures';
import type { JpegCodec } from '../edit/ImageAreaEraser';
import { RedactError } from './RedactError';
import type { RedactQuery, RedactZone, RedactionPlan } from './RedactionPlan';
import { RedactionVerifier } from './RedactionVerifier';
import { RedactionWriter, type RedactionProgress } from './RedactionWriter';
import {
  blankRasterizer,
  line,
  occurrences,
  TEST_LIMITS,
  textPdf,
  whiteRasterizer,
  zapTextReader,
} from './testing';

/** Around `line('…')` at (50, 300): wide enough for a dozen characters. */
const LINE_ZONE = { x0: 45, y0: 295, x1: 160, y1: 315 };

function zone(page: number, rect = LINE_ZONE): RedactZone {
  return { page, rect };
}

function query(text: string, keptPages: number[] = [], matchCase = false): RedactQuery {
  return { text, matchCase, keptPages };
}

async function writer(
  file: Uint8Array,
  extra: { jpeg?: JpegCodec } = {},
): Promise<RedactionWriter> {
  return new RedactionWriter({
    rasterizer: await whiteRasterizer(file),
    reader: zapTextReader,
    limits: TEST_LIMITS,
    ...extra,
  });
}

async function redact(file: Uint8Array, plan: RedactionPlan): ReturnType<RedactionWriter['write']> {
  return (await writer(file)).write(file, plan);
}

async function failure(promise: Promise<unknown>): Promise<RedactError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof RedactError) {
      return error;
    }
    throw error;
  }
  throw new Error('No error');
}

/** Pixel bytes that spell a marker: a stand-in for a photographed identity card. */
const PIXELS = 'SECRETIMGPIXELS';

/** An image drawn on page 1 only, in a resource dictionary page 2 shares (or not). */
async function sharedImagePdf(shared: boolean): Promise<Uint8Array> {
  return textPdf([line('Hello'), line('Page deux')], {
    extra: (document, font) => {
      const context = document.context;
      const image = context.register(
        context.stream(PIXELS, {
          Type: 'XObject',
          Subtype: 'Image',
          Width: PIXELS.length,
          Height: 1,
          ColorSpace: 'DeviceGray',
          BitsPerComponent: 8,
        }),
      );
      const resources = context.register(
        context.obj({ Font: { F1: font }, XObject: { Im1: image } }),
      );
      const [first, second] = [0, 1].map((index) => document.getPage(index).node);
      first?.set(PDFName.of('Resources'), resources);
      second?.set(
        PDFName.of('Resources'),
        shared ? resources : context.obj({ Font: { F1: font } }),
      );
      first?.set(
        PDFName.of('Contents'),
        context.register(context.flateStream('q 100 0 0 15 50 300 cm /Im1 Do Q')),
      );
    },
  });
}

/** A Form with a name, in resources the page tree hands down to pages without their own. */
async function inheritedFormPdf(pages: readonly string[]): Promise<Uint8Array> {
  return textPdf(pages, {
    extra: (document, font) => {
      const context = document.context;
      const form = context.register(
        context.stream(line('SECRETNAME'), {
          Type: 'XObject',
          Subtype: 'Form',
          BBox: [0, 0, 400, 400],
          Resources: { Font: { F1: font } },
        }),
      );
      const tree = document.catalog.lookup(PDFName.of('Pages'), PDFDict);
      tree.set(
        PDFName.of('Resources'),
        context.obj({ XObject: { Fm1: form }, Font: { F1: font } }),
      );
      for (const page of document.getPages()) {
        page.node.delete(PDFName.of('Resources'));
      }
      document
        .getPage(0)
        .node.set(
          PDFName.of('Contents'),
          context.register(context.flateStream(`${line('Hello', 50, 350)} /Fm1 Do`)),
        );
    },
  });
}

describe('RedactionWriter', () => {
  it('rebuilds a touched page as an image and leaves the others alone (nominal)', async () => {
    const file = await textPdf([line('Jean Moreau'), line('Page deux')]);
    const before = await PDFDocument.load(file);
    const outcome = await redact(file, { zones: [zone(0)], queries: [query('Moreau')] });
    expect(outcome.pages).toEqual([{ page: 0, dpi: 36, filter: 'FlateDecode' }]);
    expect(await occurrences(outcome.bytes, 'Moreau')).toBe(0);
    const after = await PDFDocument.load(outcome.bytes);
    expect(after.getPageCount()).toBe(2);
    expect(after.getPage(0).getSize()).toEqual({ width: 400, height: 400 });
    expect(pageContentBytes(after.context, after.getPage(1))).toEqual(
      pageContentBytes(before.context, before.getPage(1)),
    );
    expect(outcome.kept).toEqual([]);
  });

  it('removes kerned TJ text and CID text, and reports a word kept elsewhere', async () => {
    const file = await quotePdf();
    const outcome = await redact(file, {
      zones: [zone(0, { x0: 45, y0: 650, x1: 300, y1: 695 })],
      queries: [],
    });
    expect(await occurrences(outcome.bytes, 'jour')).toBe(0);
    expect(await occurrences(outcome.bytes, 'Ville')).toBe(0);
    // "Lyon" stays on page 2, which the user did not touch.
    expect(outcome.kept).toContainEqual({ text: 'Lyon', pages: [1], deliberate: false });
  });

  it('drops an older revision that still held the text', async () => {
    const file = await incrementalPdf();
    expect(await occurrences(file, 'SECRET')).toBeGreaterThan(0);
    const outcome = await redact(file, {
      zones: [zone(0, { x0: 10, y0: 90, x1: 120, y1: 120 })],
      queries: [query('Public')],
    });
    expect(await occurrences(outcome.bytes, 'SECRET')).toBe(0);
    expect(await occurrences(outcome.bytes, 'Public')).toBe(0);
  });

  it('removes the text from orphans, properties, XMP, bookmarks, comments, attachments, structure and fields', async () => {
    const file = await textPdf([line('Jean Moreau'), line('Autre page')], {
      extra: (document) => {
        const context = document.context;
        const text = PDFString.of('Jean Moreau');
        document.setAuthor('Jean Moreau');
        context.register(context.flateStream(line('Moreau orphelin')));
        const catalog = document.catalog;
        catalog.set(
          PDFName.of('Metadata'),
          context.register(context.stream('<dc:creator>Moreau</dc:creator>', { Type: 'Metadata' })),
        );
        catalog.set(PDFName.of('Outlines'), context.register(context.obj({ Title: text })));
        catalog.set(
          PDFName.of('StructTreeRoot'),
          context.register(context.obj({ K: [context.obj({ ActualText: text })] })),
        );
        const attached = context.register(context.stream('Moreau', { Type: 'EmbeddedFile' }));
        catalog.set(
          PDFName.of('Names'),
          context.obj({
            EmbeddedFiles: context.obj({
              Names: [
                PDFString.of('a.txt'),
                context.obj({ Type: 'Filespec', EF: { F: attached } }),
              ],
            }),
          }),
        );
        const field = context.register(
          context.obj({ FT: 'Tx', T: PDFString.of('name'), V: text, Subtype: 'Widget' }),
        );
        catalog.set(PDFName.of('AcroForm'), context.obj({ Fields: [field] }));
        document
          .getPage(1)
          .node.set(
            PDFName.of('Annots'),
            context.obj([context.obj({ Subtype: 'Text', Contents: text }), field]),
          );
        document.getPage(1).node.set(PDFName.of('PieceInfo'), context.obj({ A: { P: text } }));
      },
    });
    expect(await occurrences(file, 'Moreau')).toBeGreaterThan(5);
    const outcome = await redact(file, { zones: [zone(0)], queries: [query('Moreau')] });
    expect(await occurrences(outcome.bytes, 'Moreau')).toBe(0);
    expect(outcome.scrubbed).toMatchObject({
      metadata: true,
      annotations: true,
      form: true,
      attachments: true,
      bookmarks: true,
      structure: true,
    });
  });

  it('removes a name hidden under a black box another tool drew over it', async () => {
    const file = await textPdf([`${line('Moreau')}\n0 g 45 295 80 20 re f`]);
    const outcome = await redact(file, { zones: [zone(0)], queries: [query('Moreau')] });
    expect(await occurrences(outcome.bytes, 'Moreau')).toBe(0);
  });

  it('removes the invisible text of an OCR layer under a zone', async () => {
    const file = await textPdf(['BT 3 Tr /F1 12 Tf 50 300 Td (Moreau) Tj ET']);
    const outcome = await redact(file, { zones: [zone(0)], queries: [query('Moreau')] });
    expect(await occurrences(outcome.bytes, 'Moreau')).toBe(0);
  });

  describe('a shared header (Form XObject on a touched and a kept page)', () => {
    const conditions = { x0: 45, y0: 95, x1: 120, y1: 115 };

    it('counts the kept page as left on purpose when the user unticked it (A2)', async () => {
      const file = await quotePdf();
      const outcome = await redact(file, {
        zones: [zone(0, conditions)],
        queries: [query('Conditions', [1])],
      });
      expect(outcome.kept).toContainEqual({ text: 'Conditions', pages: [1], deliberate: true });
    });

    it('fails when the kept page still shows a searched text the user did not untick', async () => {
      const file = await quotePdf();
      const error = await failure(
        redact(file, { zones: [zone(0, conditions)], queries: [query('Conditions')] }),
      );
      expect(error.code).toBe('verification-failed');
      expect(error.problems).toContainEqual({ kind: 'text-left', text: 'Conditions', page: 1 });
      expect(error.message).not.toContain('Conditions');
    });

    it('only reports it when the search respected the case', async () => {
      const file = await quotePdf();
      const outcome = await redact(file, {
        zones: [zone(0, conditions)],
        queries: [query('Conditions', [], true)],
      });
      expect(outcome.kept).toContainEqual({ text: 'Conditions', pages: [1], deliberate: false });
    });
  });

  it('keeps the boxes and the rotation of a page, and places the image on its crop box', async () => {
    const file = await textPdf([line('Moreau')], {
      extra: (document) => {
        const node = document.getPage(0).node;
        node.set(PDFName.of('Rotate'), document.context.obj(90));
        node.set(PDFName.of('CropBox'), document.context.obj([20, 20, 380, 380]));
      },
    });
    const outcome = await redact(file, { zones: [zone(0)], queries: [] });
    const after = await PDFDocument.load(outcome.bytes);
    const page = after.getPage(0);
    expect(page.getRotation().angle).toBe(90);
    expect(page.getCropBox()).toEqual({ x: 20, y: 20, width: 360, height: 360 });
    const content = new TextDecoder().decode(pageContentBytes(after.context, page));
    expect(content).toContain('360 0 0 360 20 20 cm /Im0 Do');
  });

  it('draws a giant page at a lower resolution (E5)', async () => {
    const file = await textPdf([line('Moreau')], { size: [3_000, 3_000] });
    const limited = new RedactionWriter({
      rasterizer: await whiteRasterizer(file),
      limits: { dpi: 200, maxPixels: 4_000_000, maxSide: 16_384 },
    });
    const outcome = await limited.write(file, { zones: [zone(0)], queries: [] });
    expect(outcome.pages[0]?.dpi).toBeCloseTo(48);
  });

  it('can redact its own result again (A7)', async () => {
    const file = await textPdf([line('Jean Moreau'), line('Paul Durand')]);
    const first = await redact(file, { zones: [zone(0)], queries: [query('Moreau')] });
    const second = await redact(first.bytes, { zones: [zone(1)], queries: [query('Durand')] });
    expect(await occurrences(second.bytes, 'Durand')).toBe(0);
    expect(second.pages.map((page) => page.page)).toEqual([1]);
  });

  it('keeps a photo page as JPEG when it is much lighter, and checks it', async () => {
    const file = await textPdf([line('Moreau')]);
    const jpeg: JpegCodec = {
      encode: () => Promise.resolve(Uint8Array.of(0xff, 0xd8, 0xff, 0xd9)),
      decode: () => Promise.reject(new Error('set below')),
    };
    let decoded: { width: number; height: number; rgba: Uint8ClampedArray } | undefined;
    jpeg.encode = (rgba, width, height) => {
      decoded = { width, height, rgba: rgba.slice() };
      return Promise.resolve(Uint8Array.of(0xff, 0xd8, 0xff, 0xd9));
    };
    jpeg.decode = () =>
      decoded === undefined ? Promise.reject(new Error('none')) : Promise.resolve(decoded);
    // A page of noise: the lossless image is much heavier than the 4-byte "JPEG".
    const noisy = await whiteRasterizer(file);
    const rasterizer = {
      async render(page: number, limits: typeof TEST_LIMITS) {
        const raster = await noisy.render(page, limits);
        raster.rgba.forEach((_, index) => {
          if (index % 4 !== 3) {
            raster.rgba[index] = (index * 7919) % 251;
          }
        });
        return raster;
      },
    };
    const outcome = await new RedactionWriter({ rasterizer, jpeg, limits: TEST_LIMITS }).write(
      file,
      {
        zones: [zone(0)],
        queries: [],
      },
    );
    expect(outcome.pages[0]?.filter).toBe('DCTDecode');
  });

  it('tells how far it is', async () => {
    const file = await textPdf([line('A'), line('B')]);
    const steps: RedactionProgress[] = [];
    const tracked = new RedactionWriter({
      rasterizer: await whiteRasterizer(file),
      limits: TEST_LIMITS,
      progress: (step) => steps.push(step),
    });
    await tracked.write(file, { zones: [zone(0), zone(1)], queries: [] });
    expect(steps).toEqual([
      { phase: 'pages', done: 0, total: 2 },
      { phase: 'pages', done: 1, total: 2 },
      { phase: 'pages', done: 2, total: 2 },
      { phase: 'verifying' },
    ]);
  });

  describe('failures', () => {
    it('refuses a plan the page could not have made', async () => {
      const file = await textPdf([line('A')]);
      expect((await failure(redact(file, { zones: [zone(3)], queries: [] }))).code).toBe(
        'invalid-plan',
      );
      expect((await failure(redact(file, { zones: [], queries: [] }))).code).toBe(
        'nothing-to-redact',
      );
    });

    it('refuses more than 100 touched pages (E4)', async () => {
      const file = await textPdf(Array.from({ length: 101 }, () => ''));
      const zones = Array.from({ length: 101 }, (_, page) => zone(page));
      expect((await failure(redact(file, { zones, queries: [] }))).code).toBe('too-many-pages');
    });

    it('fails when a page cannot be drawn, or comes back turned', async () => {
      const file = await textPdf([line('A')]);
      const broken = new RedactionWriter({
        rasterizer: { render: () => Promise.reject(new Error('no canvas')) },
      });
      expect((await failure(broken.write(file, { zones: [zone(0)], queries: [] }))).code).toBe(
        'render-failed',
      );
      const turned = new RedactionWriter({
        rasterizer: {
          render: () =>
            Promise.resolve({
              width: 1,
              height: 1,
              rgba: new Uint8ClampedArray(4),
              transform: [0, 1, 1, 0, 0, 0] as const,
              dpi: 72,
            }),
        },
      });
      expect((await failure(turned.write(file, { zones: [zone(0)], queries: [] }))).code).toBe(
        'render-failed',
      );
    });

    it('fails on a file that does not read', async () => {
      const error = await failure(
        new RedactionWriter({ rasterizer: { render: () => Promise.reject(new Error('x')) } }).write(
          new TextEncoder().encode('not a pdf'),
          { zones: [zone(0)], queries: [] },
        ),
      );
      expect(error.code).toBe('write-failed');
    });

    it('fails when a kept page has a stream Zap cannot decode (STRIDE: Tampering)', async () => {
      const file = await textPdf([line('Moreau'), ''], {
        extra: (document) => {
          const context = document.context;
          const odd = context.register(context.stream('Moreau', { Filter: 'ZapUnknownDecode' }));
          document.getPage(1).node.set(PDFName.of('Contents'), odd);
        },
      });
      const error = await failure(redact(file, { zones: [zone(0)], queries: [query('Moreau')] }));
      expect(error.problems).toContainEqual({ kind: 'undecodable-stream' });
    });
  });

  describe('what a redacted page shared with a kept one (spec § 4.2.3)', () => {
    const IMAGE_ZONE = { x0: 45, y0: 295, x1: 155, y1: 320 };

    it('removes an image drawn only under a zone, even in resources a kept page shares', async () => {
      for (const shared of [true, false]) {
        const file = await sharedImagePdf(shared);
        const outcome = await redact(file, { zones: [zone(0, IMAGE_ZONE)], queries: [] });
        expect(await occurrences(outcome.bytes, PIXELS)).toBe(0);
        const after = await PDFDocument.load(outcome.bytes);
        expect(after.getPage(1).node.Resources()?.toString()).not.toContain('Im1');
      }
    });

    it('removes a Form the page tree handed down, whether or not a kept page inherits it', async () => {
      for (const pages of [[line('Hello'), line('Page deux')], [line('Hello')]]) {
        const file = await inheritedFormPdf(pages);
        for (const queries of [[], [query('SECRETNAME')]]) {
          const outcome = await redact(file, { zones: [zone(0)], queries });
          expect(await occurrences(outcome.bytes, 'SECRETNAME')).toBe(0);
        }
      }
    });

    it('keeps what a kept page really draws from the shared resources', async () => {
      const file = await sharedImagePdf(true);
      const document = await PDFDocument.load(file);
      document
        .getPage(1)
        .node.set(
          PDFName.of('Contents'),
          document.context.register(document.context.flateStream('q 10 0 0 10 0 0 cm /Im1 Do Q')),
        );
      const both = await document.save();
      const outcome = await redact(both, { zones: [zone(0, IMAGE_ZONE)], queries: [] });
      expect(await occurrences(outcome.bytes, PIXELS)).toBeGreaterThan(0);
    });
  });

  it('fails rather than give a blank page where the original had text outside the zones', async () => {
    const file = await textPdf([`${line('Jean Moreau')} ${line('Article 2', 50, 200)}`]);
    const blank = new RedactionWriter({
      rasterizer: await blankRasterizer(file),
      reader: zapTextReader,
      limits: TEST_LIMITS,
    });
    const error = await failure(blank.write(file, { zones: [zone(0)], queries: [] }));
    expect(error.code).toBe('render-failed');
    const onlyHidden = await textPdf([line('Jean Moreau')]);
    const fine = new RedactionWriter({
      rasterizer: await blankRasterizer(onlyHidden),
      reader: zapTextReader,
      limits: TEST_LIMITS,
    });
    await expect(fine.write(onlyHidden, { zones: [zone(0)], queries: [] })).resolves.toBeDefined();
  });

  describe('witness tests: a verification that sees nothing would pass these', () => {
    it('fails when the kept pages keep the shared resources of a redacted page', async () => {
      class NoPrune extends RedactionWriter {
        protected override prune(): boolean {
          return true;
        }
      }
      const file = await sharedImagePdf(true);
      const noPrune = new NoPrune({
        rasterizer: await whiteRasterizer(file),
        reader: zapTextReader,
        limits: TEST_LIMITS,
      });
      const error = await failure(
        noPrune.write(file, {
          zones: [zone(0, { x0: 45, y0: 295, x1: 155, y1: 320 })],
          queries: [],
        }),
      );
      expect(error.problems).toContainEqual({ kind: 'part-left', part: 'drawings' });
    });

    it('fails when the orphans are not swept', async () => {
      class NoSweep extends RedactionWriter {
        // Writes every object pdf-lib holds, as `save()` alone does.
        protected override sweep(): void {
          return undefined;
        }
      }
      const file = await textPdf([line('Jean Moreau')]);
      const lazy = new NoSweep({ rasterizer: await whiteRasterizer(file), limits: TEST_LIMITS });
      const error = await failure(
        lazy.write(file, { zones: [zone(0)], queries: [query('Moreau')] }),
      );
      expect(error.code).toBe('verification-failed');
      expect(error.problems).toContainEqual({ kind: 'orphan-objects' });
      expect(error.problems).toContainEqual({ kind: 'text-left', text: 'Moreau', page: undefined });
    });

    it('fails on a result saved as an incremental update, as pdf.js saveDocument() does', async () => {
      const file = await textPdf([line('Jean Moreau')]);
      const outcome = await redact(file, { zones: [zone(0)], queries: [query('Moreau')] });
      const old = new TextEncoder().encode(
        `\n99 0 obj\n(Jean Moreau)\nendobj\nxref\n0 1\n0000000000 65535 f \ntrailer\n<< /Size 100 >>\nstartxref\n0\n%%EOF\n`,
      );
      const appended = new Uint8Array(outcome.bytes.length + old.length);
      appended.set(outcome.bytes);
      appended.set(old, outcome.bytes.length);
      const report = await new RedactionVerifier().verify(appended, {
        zones: [zone(0)],
        queries: [query('Moreau')],
        evidence: { runs: [] },
      });
      expect(report.problems).toContainEqual({ kind: 'several-revisions' });
      expect(report.problems).toContainEqual({
        kind: 'text-left',
        text: 'Moreau',
        page: undefined,
      });
    });
  });

  it('keeps nothing of the old page in the page tree', async () => {
    const file = await textPdf([line('Moreau')]);
    const outcome = await redact(file, { zones: [zone(0)], queries: [] });
    const after = await PDFDocument.load(outcome.bytes);
    const node = after.getPage(0).node;
    const resources = node.Resources();
    expect(resources?.lookup(PDFName.of('Font'))).toBeUndefined();
    expect(node.lookup(PDFName.of('Annots'))).toBeUndefined();
    expect(node.get(PDFName.of('Contents'))).not.toBeInstanceOf(PDFArray);
    expect(after.catalog.lookup(PDFName.of('Pages'))).toBeInstanceOf(PDFDict);
  });
});
