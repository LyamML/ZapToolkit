import { zlibSync } from 'fflate';
import { PDFDocument, PDFName, PDFString } from '@cantoo/pdf-lib';

import type { JpegCodec } from '../edit/ImageAreaEraser';
import type { PageTextReader } from '../edit/TextCheck';
import type { RedactZone } from './RedactionPlan';
import { imagePlacement, RedactionVerifier, type VerificationInput } from './RedactionVerifier';
import { line, textPdf } from './testing';

const ZONE: RedactZone = { page: 0, rect: { x0: 0, y0: 0, x1: 5, y1: 5 } };

function input(extra: Partial<VerificationInput> = {}): VerificationInput {
  return { zones: [ZONE], queries: [], evidence: { runs: [] }, ...extra };
}

/** One 10 × 10 pt page that is only a 10 × 10 px image, as the writer builds it. */
async function imagePage(
  image: { bytes: Uint8Array; filter: 'FlateDecode' | 'DCTDecode'; colorSpace?: string },
  extra?: (document: PDFDocument) => void,
): Promise<Uint8Array> {
  const document = await PDFDocument.create({ updateMetadata: false });
  const context = document.context;
  const ref = context.register(
    context.stream(image.bytes, {
      Type: 'XObject',
      Subtype: 'Image',
      Width: 10,
      Height: 10,
      ColorSpace: image.colorSpace ?? 'DeviceGray',
      BitsPerComponent: 8,
      Filter: image.filter,
    }),
  );
  const page = document.addPage([10, 10]);
  page.node.set(PDFName.of('Resources'), context.obj({ XObject: { Im0: ref } }));
  page.node.set(
    PDFName.of('Contents'),
    context.register(context.flateStream('q 10 0 0 10 0 0 cm /Im0 Do Q')),
  );
  extra?.(document);
  return document.save();
}

/** A grey image, black in its bottom-left 5 × 5 px when `burnt`. */
function grey(burnt: boolean): Uint8Array {
  const samples = new Uint8Array(100).fill(255);
  if (burnt) {
    for (let row = 5; row < 10; row += 1) {
      samples.fill(0, row * 10, row * 10 + 5);
    }
  }
  return zlibSync(samples);
}

const verifier = new RedactionVerifier();

describe('RedactionVerifier', () => {
  it('passes a page that is only its image, zones black', async () => {
    const report = await verifier.verify(
      await imagePage({ bytes: grey(true), filter: 'FlateDecode' }),
      input(),
    );
    expect(report).toEqual({ problems: [], kept: [] });
  });

  it('fails a zone that is not black (check 5)', async () => {
    const report = await verifier.verify(
      await imagePage({ bytes: grey(false), filter: 'FlateDecode' }),
      input(),
    );
    expect(report.problems).toEqual([{ kind: 'zone-not-black', page: 0 }]);
  });

  it('fails a touched page that still has its text (check 4)', async () => {
    const report = await verifier.verify(await textPdf([line('Moreau')]), input());
    expect(report.problems).toContainEqual({ kind: 'page-not-image', page: 0 });
  });

  it('fails a touched page from which a reader still extracts text (check 3)', async () => {
    const reader: PageTextReader = { read: () => Promise.resolve(['Moreau']) };
    const report = await new RedactionVerifier(reader).verify(
      await imagePage({ bytes: grey(true), filter: 'FlateDecode' }),
      input(),
    );
    expect(report.problems).toEqual([{ kind: 'page-not-image', page: 0 }]);
  });

  it('checks a JPEG page through the codec, and fails safe without one', async () => {
    const file = await imagePage({
      bytes: Uint8Array.of(0xff, 0xd8),
      filter: 'DCTDecode',
      colorSpace: 'DeviceRGB',
    });
    expect((await verifier.verify(file, input())).problems).toEqual([
      { kind: 'zone-not-black', page: 0 },
    ]);
    const black: JpegCodec = {
      encode: () => Promise.reject(new Error('unused')),
      decode: () => Promise.resolve({ width: 10, height: 10, rgba: new Uint8ClampedArray(400) }),
    };
    expect((await new RedactionVerifier(undefined, black).verify(file, input())).problems).toEqual(
      [],
    );
  });

  it('fails a lossless image in a colour space it does not know', async () => {
    const file = await imagePage({
      bytes: grey(true),
      filter: 'FlateDecode',
      colorSpace: 'DeviceCMYK',
    });
    expect((await verifier.verify(file, input())).problems).toEqual([
      { kind: 'zone-not-black', page: 0 },
    ]);
  });

  it('fails a touched page with a font, an annotation or a second image', async () => {
    const withFont = await imagePage({ bytes: grey(true), filter: 'FlateDecode' }, (document) => {
      const resources = document.getPage(0).node.Resources();
      resources?.set(PDFName.of('Font'), document.context.obj({}));
    });
    expect((await verifier.verify(withFont, input())).problems).toContainEqual({
      kind: 'page-not-image',
      page: 0,
    });
    const withAnnots = await imagePage({ bytes: grey(true), filter: 'FlateDecode' }, (document) => {
      document.getPage(0).node.set(PDFName.of('Annots'), document.context.obj([]));
    });
    expect((await verifier.verify(withAnnots, input())).problems).toContainEqual({
      kind: 'page-not-image',
      page: 0,
    });
  });

  it('names every part of § 4.3 left in the document (check 6)', async () => {
    const file = await textPdf([''], {
      extra: (document) => {
        const context = document.context;
        context.trailerInfo.Info = context.register(context.obj({ Author: PDFString.of('x') }));
        const catalog = document.catalog;
        catalog.set(PDFName.of('Outlines'), context.obj({}));
        catalog.set(PDFName.of('MarkInfo'), context.obj({}));
        catalog.set(PDFName.of('Names'), context.obj({ JavaScript: {}, EmbeddedFiles: {} }));
        context.register(context.obj({ Type: 'Filespec' }));
        context.register(context.stream('x', { Type: 'Metadata' }));
        document
          .getPage(0)
          .node.set(PDFName.of('Annots'), context.obj([context.obj({ S: 'JavaScript' })]));
      },
    });
    const parts = (await verifier.verify(file, input({ zones: [] }))).problems.flatMap((problem) =>
      problem.kind === 'part-left' ? [problem.part] : [],
    );
    expect(new Set(parts)).toEqual(
      new Set([
        'properties',
        'bookmarks',
        'structure',
        'scripts',
        'attachments',
        'metadata',
        'annotations',
      ]),
    );
  });

  it('finds a hidden text by its font codes, and ignores texts too short to search', async () => {
    const file = await textPdf([line('Mo'), '<0102AB03> Tj'], {
      extra: (document) => {
        document.catalog.set(PDFName.of('Zap'), document.context.obj({ T: PDFString.of('xyz') }));
      },
    });
    const report = await verifier.verify(file, {
      zones: [],
      queries: [{ text: 'Mo', matchCase: false, keptPages: [] }],
      evidence: { runs: [{ page: 0, text: 'Ab', codes: Uint8Array.of(0x01, 0x02, 0xab) }] },
    });
    expect(report.kept).toEqual([{ text: 'Ab', pages: [1], deliberate: false }]);
  });

  it('reads the strings of a stream it cannot tokenize as raw bytes', async () => {
    const file = await textPdf(['(Moreau) Tj ) ] >> {'], {});
    const report = await verifier.verify(file, {
      zones: [],
      queries: [{ text: 'Moreau', matchCase: false, keptPages: [0] }],
      evidence: { runs: [] },
    });
    expect(report.kept).toEqual([{ text: 'Moreau', pages: [0], deliberate: true }]);
  });

  describe('imagePlacement', () => {
    const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

    it('reads where the image goes', () => {
      expect(imagePlacement(encode('q 360 0 0 300 20 10 cm /Im0 Do Q'))).toEqual({
        x0: 20,
        y0: 10,
        x1: 380,
        y1: 310,
      });
    });

    it.each([
      ['another operator', 'q 1 0 0 1 0 0 cm /Im0 Do BT ET Q'],
      ['two drawings', 'q 1 0 0 1 0 0 cm /Im0 Do /Im0 Do Q'],
      ['another name', 'q 1 0 0 1 0 0 cm /Im1 Do Q'],
      ['a turned image', 'q 0 1 1 0 0 0 cm /Im0 Do Q'],
      ['a flat image', 'q 0 0 0 1 0 0 cm /Im0 Do Q'],
      ['a short matrix', 'q 1 0 0 cm /Im0 Do Q'],
      ['a name in the matrix', 'q 1 0 0 1 0 /X cm /Im0 Do Q'],
    ])('refuses %s', (_, content) => {
      expect(imagePlacement(encode(content))).toBeUndefined();
    });
  });
});
