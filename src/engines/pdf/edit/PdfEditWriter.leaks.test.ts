import { zlibSync } from 'fflate';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFStream,
  PDFString,
  type PDFPage,
  type PDFRef,
} from '@cantoo/pdf-lib';

import { ContentBudget } from '../content/ContentBudget';
import { pageContentBytes, scanPage } from '../content/PageContent';
import { testFontSource } from '../fonts/testing';
import { decodedBytes } from '../pdfObjects';
import type { Edit, EditPlan, WhiteoutEdit } from './EditPlan';
import { addCidFont, addSubsetTrueType, SUBSET_ALPHABET, formPdf } from './fixtures';
import { PdfEditError } from './PdfEditError';
import { PdfEditWriter } from './PdfEditWriter';
import { RemovalVerifier } from './RemovalVerifier';
import type { PageTextReader } from './TextCheck';

const NOW = new Date('2026-12-06T10:00:00Z');
const writer = new PdfEditWriter(testFontSource(), undefined, () => NOW);
const encoder = new TextEncoder();

function plan(edits: Edit[], extra: Partial<EditPlan> = {}): EditPlan {
  return { edits, fields: {}, flatten: false, ...extra };
}

function whiteout(x0: number, y0: number, x1: number, y1: number, page = 0): WhiteoutEdit {
  return { kind: 'whiteout', id: 'w', page, rect: { x0, y0, x1, y1 }, colour: [1, 1, 1] };
}

/** Times a text is found in the file, raw and in every decoded stream, ASCII and UTF-16BE. */
async function found(file: Uint8Array, text: string): Promise<number> {
  const utf16 = new Uint8Array(text.length * 2);
  for (let index = 0; index < text.length; index += 1) {
    utf16[index * 2 + 1] = text.charCodeAt(index);
  }
  const hex = [...utf16].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  let total = 0;
  for (const needle of [
    encoder.encode(text),
    utf16,
    encoder.encode(hex),
    encoder.encode(hex.toUpperCase()),
  ]) {
    total += await RemovalVerifier.occurrences(file, needle);
  }
  return total;
}

function helvetica(document: PDFDocument): PDFRef {
  return document.context.register(
    document.context.obj({
      Type: 'Font',
      Subtype: 'Type1',
      BaseFont: 'Helvetica',
      Encoding: 'WinAnsiEncoding',
    }),
  );
}

/** One page in Helvetica with the given content; `extra` adds what a case needs. */
async function helveticaPage(
  content: string,
  extra?: (document: PDFDocument, page: PDFPage) => void,
): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const font = helvetica(document);
  const page = document.addPage([400, 400]);
  page.node.set(PDFName.of('Resources'), document.context.obj({ Font: { F1: font } }));
  page.node.set(
    PDFName.of('Contents'),
    document.context.register(document.context.flateStream(content)),
  );
  extra?.(document, page);
  return document.save({ updateFieldAppearances: false });
}

async function textOf(bytes: Uint8Array, page = 0): Promise<string> {
  const document = await PDFDocument.load(bytes);
  return scanPage(document.context, document.getPage(page))
    .scan.glyphs.map((glyph) => glyph.text)
    .join('');
}

describe('PdfEditWriter: nothing removed is left in the file (spec § 6, review A–I)', () => {
  it('A. drops the ActualText and Alt of the marked content around a removed word', async () => {
    const input = await helveticaPage(
      '/Span <</ActualText (SECRETWORD) /Alt (SECRETALT)>> BDC BT /F1 12 Tf 20 100 Td (SECRETWORD) Tj ET EMC ' +
        '/Span <</ActualText (KEPTWORD)>> BDC BT /F1 12 Tf 20 300 Td (KEPTWORD) Tj ET EMC',
    );
    const output = await writer.write(input, plan([whiteout(10, 90, 200, 120)]));
    expect(await found(output, 'SECRETWORD')).toBe(0);
    expect(await found(output, 'SECRETALT')).toBe(0);
    // A span the zone does not touch keeps its text for screen readers.
    expect(await found(output, 'KEPTWORD')).toBeGreaterThan(1);
  });

  it('B. erases one call of a form drawn twice, and keeps the other call whole', async () => {
    const document = await PDFDocument.create();
    const font = helvetica(document);
    const form = document.context.register(
      document.context.stream('BT /F1 12 Tf 0 0 Td (STAMPTEXT) Tj ET', {
        Type: 'XObject',
        Subtype: 'Form',
        BBox: [0, -20, 200, 20],
        Resources: { Font: { F1: font } },
      }),
    );
    const page = document.addPage([400, 400]);
    page.node.set(
      PDFName.of('Resources'),
      document.context.obj({ Font: { F1: font }, XObject: { Fx: form } }),
    );
    page.node.set(
      PDFName.of('Contents'),
      document.context.register(
        document.context.stream('q 1 0 0 1 20 100 cm /Fx Do Q q 1 0 0 1 20 300 cm /Fx Do Q'),
      ),
    );
    const input = await document.save();
    const output = await writer.write(input, plan([whiteout(10, 90, 200, 120)]));
    const loaded = await PDFDocument.load(output);
    const glyphs = scanPage(loaded.context, loaded.getPage(0)).scan.glyphs;
    expect(glyphs.map((glyph) => glyph.text).join('')).toBe('STAMPTEXT');
    expect(glyphs.every((glyph) => glyph.origin.y > 250)).toBe(true);
  });

  it('B. keeps the pixels of the other call of an image drawn twice', async () => {
    const document = await PDFDocument.create();
    const image = document.context.register(
      document.context.flateStream(new Uint8Array(4 * 4 * 3).fill(200), {
        Type: 'XObject',
        Subtype: 'Image',
        Width: 4,
        Height: 4,
        ColorSpace: 'DeviceRGB',
        BitsPerComponent: 8,
      }),
    );
    const page = document.addPage([400, 400]);
    page.node.set(PDFName.of('Resources'), document.context.obj({ XObject: { Im0: image } }));
    page.node.set(
      PDFName.of('Contents'),
      document.context.register(
        document.context.stream(
          'q 100 0 0 100 0 0 cm /Im0 Do Q q 100 0 0 100 200 200 cm /Im0 Do Q',
        ),
      ),
    );
    const output = await writer.write(await document.save(), plan([whiteout(0, 0, 100, 100)]));
    const loaded = await PDFDocument.load(output);
    const images = loaded.context
      .enumerateIndirectObjects()
      .map(([, object]) => object)
      .filter(
        (object): object is PDFStream =>
          object instanceof PDFStream &&
          String(object.dict.get(PDFName.of('Subtype'))) === '/Image',
      )
      .map((stream) => [...decodedBytes(stream)]);
    expect(images).toHaveLength(2);
    expect(images.some((pixels) => pixels.every((value) => value === 200))).toBe(true);
    expect(images.some((pixels) => pixels.every((value) => value === 255))).toBe(true);
  });

  it('C. takes out an annotation under the zone, with its text', async () => {
    const input = await helveticaPage(
      'BT /F1 12 Tf 20 100 Td (visible) Tj ET',
      (document, page) => {
        const note = document.context.register(
          document.context.obj({
            Type: 'Annot',
            Subtype: 'FreeText',
            Rect: [20, 90, 200, 120],
            Contents: PDFString.of('ANNOTSECRET'),
            DA: PDFString.of('/Helv 12 Tf 0 g'),
          }),
        );
        const away = document.context.register(
          document.context.obj({
            Type: 'Annot',
            Subtype: 'Text',
            Rect: [300, 300, 320, 320],
            Contents: PDFString.of('ANNOTKEPT'),
          }),
        );
        page.node.set(PDFName.of('Annots'), document.context.obj([note, away]));
      },
    );
    const output = await writer.write(input, plan([whiteout(10, 80, 250, 130)]));
    expect(await found(output, 'ANNOTSECRET')).toBe(0);
    expect(await found(output, 'ANNOTKEPT')).toBeGreaterThan(0);
    const loaded = await PDFDocument.load(output);
    expect(loaded.getPage(0).node.Annots()?.size()).toBe(1);
  });

  it('B1. empties a form field whose widget is under the zone, raw and decompressed', async () => {
    const document = await PDFDocument.load(await formPdf());
    document.getForm().getTextField('name').setText('WIDGETSECRET');
    const input = await document.save();
    expect(await found(input, 'WIDGETSECRET')).toBeGreaterThan(0);
    const output = await writer.write(
      input,
      plan([whiteout(40, 290, 260, 330)], { fields: { name: 'WIDGETSECRET' } }),
    );
    expect(await found(output, 'WIDGETSECRET')).toBe(0);
    const form = (await PDFDocument.load(output)).getForm();
    expect(form.getFieldMaybe('name')).toBeUndefined();
    // The other fields stay.
    expect(form.getFieldMaybe('agree')).toBeDefined();
  });

  it('D. erases a whole run of vertical writing the zone touches', async () => {
    const document = await PDFDocument.create();
    const cid = addCidFont(document, 'VERTICALSECRET');
    const codes = cid.font.encode('VERTICALSECRET');
    const hex = [...codes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    const page = document.addPage([400, 400]);
    page.node.set(PDFName.of('Resources'), document.context.obj({ Font: { F3: cid.ref } }));
    page.node.set(
      PDFName.of('Contents'),
      document.context.register(document.context.stream(`BT /F3 12 Tf 100 350 Td <${hex}> Tj ET`)),
    );
    cid.font.embed(document.context, cid.ref);
    const font = document.context.lookup(cid.ref);
    if (!(font instanceof PDFDict)) {
      throw new Error('No font');
    }
    font.set(PDFName.of('Encoding'), PDFName.of('Identity-V'));
    const input = await document.save();
    const output = await writer.write(input, plan([whiteout(90, 150, 115, 345)]));
    expect(await textOf(output)).toBe('');
  });

  it('D. refuses to replace a word in vertical writing', async () => {
    const document = await PDFDocument.create();
    const cid = addCidFont(document, 'TATE');
    const codes = cid.font.encode('TATE');
    const hex = [...codes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    const page = document.addPage([400, 400]);
    page.node.set(PDFName.of('Resources'), document.context.obj({ Font: { F3: cid.ref } }));
    page.node.set(
      PDFName.of('Contents'),
      document.context.register(document.context.stream(`BT /F3 12 Tf 100 350 Td <${hex}> Tj ET`)),
    );
    cid.font.embed(document.context, cid.ref);
    const font = document.context.lookup(cid.ref);
    if (font instanceof PDFDict) {
      font.set(PDFName.of('Encoding'), PDFName.of('Identity-V'));
    }
    const input = await document.save();
    const loaded = await PDFDocument.load(input);
    const glyphs = scanPage(loaded.context, loaded.getPage(0)).scan.glyphs;
    const attempt = writer.write(
      input,
      plan([
        {
          kind: 'replace',
          id: 'r',
          page: 0,
          glyphIds: glyphs.map((glyph) => glyph.id),
          text: 'YOKO',
          origin: { x: 100, y: 350 },
          angle: 0,
          style: {
            font: { kind: 'zap', family: 'sans', bold: false, italic: false },
            size: 12,
            colour: [0, 0, 0],
          },
        },
      ]),
    );
    await expect(attempt).rejects.toMatchObject({ code: 'not-replaceable' });
    await expect(attempt).rejects.toBeInstanceOf(PdfEditError);
  });

  it('E. measures a simple font without Widths by its program, and removes the text', async () => {
    const document = await PDFDocument.create();
    const subset = addSubsetTrueType(document, SUBSET_ALPHABET);
    const dict = document.context.lookup(subset);
    if (dict instanceof PDFDict) {
      dict.delete(PDFName.of('Widths'));
    }
    const page = document.addPage([400, 400]);
    page.node.set(PDFName.of('Resources'), document.context.obj({ Font: { F2: subset } }));
    page.node.set(
      PDFName.of('Contents'),
      document.context.register(
        document.context.stream('BT /F2 20 Tf 20 100 Td (Bonjour Lyon Total) Tj ET'),
      ),
    );
    const output = await writer.write(await document.save(), plan([whiteout(100, 90, 400, 125)]));
    const left = await textOf(output);
    expect(left).not.toContain('Total');
    expect(left).toContain('Bonj');
  });

  it('F. makes the soft mask opaque under the zone and drops the alternates', async () => {
    const document = await PDFDocument.create();
    const alpha = new Uint8Array(16).map((_, index) => (index % 2 === 0 ? 0 : 255));
    const softMask = document.context.register(
      document.context.flateStream(alpha, {
        Type: 'XObject',
        Subtype: 'Image',
        Width: 4,
        Height: 4,
        ColorSpace: 'DeviceGray',
        BitsPerComponent: 8,
      }),
    );
    const alternate = document.context.register(
      document.context.flateStream(new Uint8Array(48).fill(9), {
        Type: 'XObject',
        Subtype: 'Image',
        Width: 4,
        Height: 4,
        ColorSpace: 'DeviceRGB',
        BitsPerComponent: 8,
      }),
    );
    const image = document.context.register(
      document.context.flateStream(new Uint8Array(48), {
        Type: 'XObject',
        Subtype: 'Image',
        Width: 4,
        Height: 4,
        ColorSpace: 'DeviceRGB',
        BitsPerComponent: 8,
        SMask: softMask,
        Alternates: [{ Image: alternate }],
      }),
    );
    const page = document.addPage([200, 200]);
    page.node.set(PDFName.of('Resources'), document.context.obj({ XObject: { Im0: image } }));
    page.node.set(
      PDFName.of('Contents'),
      document.context.register(document.context.stream('q 200 0 0 200 0 0 cm /Im0 Do Q')),
    );
    const output = await writer.write(await document.save(), plan([whiteout(0, 0, 200, 200)]));
    const loaded = await PDFDocument.load(output);
    const streams = loaded.context
      .enumerateIndirectObjects()
      .map(([, object]) => object)
      .filter((object): object is PDFStream => object instanceof PDFStream);
    const masks = streams.filter(
      (stream) => String(stream.dict.get(PDFName.of('ColorSpace'))) === '/DeviceGray',
    );
    expect(masks).toHaveLength(1);
    expect([...decodedBytes(masks[0] as PDFStream)].every((value) => value === 255)).toBe(true);
    expect(streams.some((stream) => stream.dict.has(PDFName.of('Alternates')))).toBe(false);
    // The alternate image (all 9) left the file with its last reference.
    expect(streams.some((stream) => [...decodedBytes(stream)].every((value) => value === 9))).toBe(
      false,
    );
  });

  it('F. paints the zone into a stencil mask', async () => {
    const document = await PDFDocument.create();
    const stencil = document.context.register(
      document.context.flateStream(new Uint8Array(8).fill(0xff), {
        Type: 'XObject',
        Subtype: 'Image',
        Width: 8,
        Height: 8,
        ImageMask: true,
        BitsPerComponent: 1,
      }),
    );
    const image = document.context.register(
      document.context.flateStream(new Uint8Array(8 * 8 * 3).fill(50), {
        Type: 'XObject',
        Subtype: 'Image',
        Width: 8,
        Height: 8,
        ColorSpace: 'DeviceRGB',
        BitsPerComponent: 8,
        Mask: stencil,
      }),
    );
    const page = document.addPage([200, 200]);
    page.node.set(PDFName.of('Resources'), document.context.obj({ XObject: { Im0: image } }));
    page.node.set(
      PDFName.of('Contents'),
      document.context.register(document.context.stream('q 200 0 0 200 0 0 cm /Im0 Do Q')),
    );
    const output = await writer.write(await document.save(), plan([whiteout(0, 100, 100, 200)]));
    const loaded = await PDFDocument.load(output);
    const mask = loaded.context
      .enumerateIndirectObjects()
      .map(([, object]) => object)
      .find(
        (object): object is PDFStream =>
          object instanceof PDFStream && object.dict.has(PDFName.of('ImageMask')),
      );
    expect(mask).toBeDefined();
    const bits = [...decodedBytes(mask as PDFStream)];
    // Top four rows, left four columns: painted (0); the rest stays masked (1).
    expect(bits.slice(0, 4)).toEqual([0x0f, 0x0f, 0x0f, 0x0f]);
    expect(bits.slice(4)).toEqual([0xff, 0xff, 0xff, 0xff]);
  });

  it('G, I. says where a removed word is left outside the pages', async () => {
    const input = await helveticaPage('BT /F1 12 Tf 20 100 Td (CLIENTNAME) Tj ET', (document) => {
      document.setTitle('Devis');
      const info = document.context.lookup(document.context.trailerInfo.Info);
      if (info instanceof PDFDict) {
        info.set(PDFName.of('Keywords'), PDFString.of('Devis CLIENTNAME'));
        info.set(PDFName.of('Subject'), PDFHexString.fromText('CLIENTNAME'));
      }
      document.catalog.set(
        PDFName.of('Metadata'),
        document.context.register(
          document.context.stream('<x:xmpmeta><dc:title>CLIENTNAME</dc:title></x:xmpmeta>', {
            Type: 'Metadata',
            Subtype: 'XML',
          }),
        ),
      );
      const outline = document.context.register(
        document.context.obj({ Title: PDFHexString.fromText('Pour CLIENTNAME') }),
      );
      document.catalog.set(
        PDFName.of('Outlines'),
        document.context.obj({ Type: 'Outlines', First: outline, Last: outline, Count: 1 }),
      );
      document.catalog.set(
        PDFName.of('StructTreeRoot'),
        document.context.obj({
          Type: 'StructTreeRoot',
          K: [{ S: 'P', Alt: PDFString.of('CLIENTNAME') }],
        }),
      );
      const attached = document.context.register(
        document.context.flateStream(
          new Uint8Array([
            0, 0x43, 0, 0x4c, 0, 0x49, 0, 0x45, 0, 0x4e, 0, 0x54, 0, 0x4e, 0, 0x41, 0, 0x4d, 0,
            0x45,
          ]),
          {
            Type: 'EmbeddedFile',
          },
        ),
      );
      document.catalog.set(
        PDFName.of('Names'),
        document.context.obj({
          EmbeddedFiles: {
            Names: [PDFString.of('a.txt'), { Type: 'Filespec', EF: { F: attached } }],
          },
        }),
      );
    });
    const outcome = await writer.writeWithReport(input, plan([whiteout(10, 90, 200, 120)]));
    expect(outcome.remnants).toEqual([
      'properties',
      'metadata',
      'bookmarks',
      'structure',
      'attachments',
    ]);
    expect(await textOf(outcome.bytes)).toBe('');
  });

  it('reports nothing when the removed word is only on the page', async () => {
    const input = await helveticaPage('BT /F1 12 Tf 20 100 Td (CLIENTNAME) Tj ET', (document) => {
      document.setTitle('Devis');
    });
    const outcome = await writer.writeWithReport(input, plan([whiteout(10, 90, 200, 120)]));
    expect(outcome.remnants).toEqual([]);
  });

  it('takes the thumbnail and the private application data off a changed page', async () => {
    const input = await helveticaPage(
      'BT /F1 12 Tf 20 100 Td (CLIENTNAME) Tj ET',
      (document, page) => {
        page.node.set(
          PDFName.of('Thumb'),
          document.context.register(
            document.context.flateStream(new Uint8Array(12).fill(7), {
              Width: 2,
              Height: 2,
              ColorSpace: 'DeviceRGB',
              BitsPerComponent: 8,
            }),
          ),
        );
        page.node.set(
          PDFName.of('PieceInfo'),
          document.context.obj({ App: { Private: PDFString.of('CLIENTNAME') } }),
        );
      },
    );
    const output = await writer.write(input, plan([whiteout(10, 90, 200, 120)]));
    const page = (await PDFDocument.load(output)).getPage(0);
    expect(page.node.has(PDFName.of('Thumb'))).toBe(false);
    expect(page.node.has(PDFName.of('PieceInfo'))).toBe(false);
    expect(await found(output, 'CLIENTNAME')).toBe(0);
  });

  it('dates the XMP metadata and names the producer in it', async () => {
    const input = await helveticaPage('BT /F1 12 Tf 20 100 Td (Bonjour) Tj ET', (document) => {
      document.catalog.set(
        PDFName.of('Metadata'),
        document.context.register(
          document.context.stream(
            '<x:xmpmeta><xmp:ModifyDate>2020-01-01T00:00:00Z</xmp:ModifyDate>' +
              '<rdf:Description xmp:MetadataDate="2020-01-01T00:00:00Z"/>' +
              '<pdf:Producer>Old Writer</pdf:Producer></x:xmpmeta>',
            { Type: 'Metadata', Subtype: 'XML' },
          ),
        ),
      );
    });
    const output = await writer.write(input, plan([whiteout(10, 90, 200, 120)]));
    const document = await PDFDocument.load(output, { updateMetadata: false });
    const metadata = document.context.lookup(document.catalog.get(PDFName.of('Metadata')));
    const xmp = new TextDecoder().decode(decodedBytes(metadata as PDFStream));
    expect(xmp).toContain('<xmp:ModifyDate>2026-12-06T10:00:00Z</xmp:ModifyDate>');
    expect(xmp).toContain('xmp:MetadataDate="2026-12-06T10:00:00Z"');
    expect(xmp).not.toContain('Old Writer');
    expect(document.getModificationDate()?.toISOString()).toBe(NOW.toISOString());
    expect(document.getProducer()).not.toBe('Old Writer');
  });

  it('dates a new annotation with the injected clock', async () => {
    const input = await helveticaPage('BT /F1 12 Tf 20 100 Td (Bonjour) Tj ET');
    const output = await writer.write(
      input,
      plan([
        {
          kind: 'annotation',
          id: 'a',
          page: 0,
          type: 'highlight',
          rect: { x0: 20, y0: 98, x1: 80, y1: 112 },
          quads: [{ x0: 20, y0: 98, x1: 80, y1: 112 }],
          colour: [1, 0.85, 0],
          opacity: 1,
          width: 1,
        },
      ]),
    );
    const page = (await PDFDocument.load(output)).getPage(0);
    const annots = page.node.Annots();
    const annotation = annots === undefined ? undefined : page.node.context.lookup(annots.get(0));
    const date = annotation instanceof PDFDict ? annotation.get(PDFName.of('M')) : undefined;
    expect(
      date instanceof PDFString || date instanceof PDFHexString ? date.decodeText() : '',
    ).toContain('D:20261206100000');
  });
});

describe('PdfEditWriter: the independent check (spec § 6.2)', () => {
  const input = helveticaPage('BT /F1 12 Tf 20 100 Td (SECRETWORD) Tj ET');

  it('refuses the save when another reader still finds the removed text', async () => {
    const stubborn: PageTextReader = { read: () => Promise.resolve(['SECRETWORD']) };
    const checked = new PdfEditWriter(testFontSource(), undefined, () => NOW, stubborn);
    await expect(
      checked.write(await input, plan([whiteout(10, 90, 200, 120)])),
    ).rejects.toMatchObject({
      code: 'verification-failed',
    });
  });

  it('accepts the save when the other reader agrees, and reads the changed pages only', async () => {
    const asked: (readonly number[])[] = [];
    let call = 0;
    const agreeing: PageTextReader = {
      read: (_file, pages) => {
        asked.push(pages);
        call += 1;
        return Promise.resolve([call === 1 ? 'SECRETWORD' : '']);
      },
    };
    const checked = new PdfEditWriter(testFontSource(), undefined, () => NOW, agreeing);
    const output = await checked.write(await input, plan([whiteout(10, 90, 200, 120)]));
    expect(await found(output, 'SECRETWORD')).toBe(0);
    expect(asked).toEqual([[0], [0]]);
  });

  it('does not ask the other reader when nothing was removed', async () => {
    const read = vi.fn<PageTextReader['read']>(() => Promise.resolve(['']));
    const checked = new PdfEditWriter(testFontSource(), undefined, () => NOW, { read });
    await checked.write(
      await input,
      plan([
        {
          kind: 'text',
          id: 't',
          page: 0,
          origin: { x: 20, y: 300 },
          text: 'Ajout',
          style: {
            font: { kind: 'zap', family: 'sans', bold: false, italic: false },
            size: 12,
            colour: [0, 0, 0],
          },
        },
      ]),
    );
    expect(read).not.toHaveBeenCalled();
  });
});

describe('PdfEditWriter: hostile files (spec § 7, review H)', () => {
  it('survives a form that draws itself, and still removes the text around it', async () => {
    const document = await PDFDocument.create();
    const font = helvetica(document);
    const formRef = document.context.nextRef();
    const form = document.context.stream('BT /F1 12 Tf 0 0 Td (LOOP) Tj ET /Self Do', {
      Type: 'XObject',
      Subtype: 'Form',
      BBox: [0, 0, 400, 400],
      Resources: { Font: { F1: font }, XObject: { Self: formRef } },
    });
    document.context.assign(formRef, form);
    const page = document.addPage([400, 400]);
    page.node.set(
      PDFName.of('Resources'),
      document.context.obj({ Font: { F1: font }, XObject: { Fx: formRef } }),
    );
    page.node.set(
      PDFName.of('Contents'),
      document.context.register(
        document.context.stream(
          'BT /F1 12 Tf 20 100 Td (OUTSIDE) Tj ET q 1 0 0 1 20 300 cm /Fx Do Q',
        ),
      ),
    );
    const output = await writer.write(await document.save(), plan([whiteout(10, 90, 200, 120)]));
    const left = await textOf(output);
    expect(left).not.toContain('OUTSIDE');
    expect(left).toContain('LOOP');
  });

  it('edits a file with JavaScript and leaves its scripts unrun', async () => {
    const ran = vi.fn();
    vi.stubGlobal('app', { alert: ran });
    const input = await helveticaPage('BT /F1 12 Tf 20 100 Td (SECRETWORD) Tj ET', (document) => {
      document.catalog.set(
        PDFName.of('OpenAction'),
        document.context.obj({ S: 'JavaScript', JS: PDFString.of('app.alert(1)') }),
      );
    });
    const output = await writer.write(input, plan([whiteout(10, 90, 200, 120)]));
    expect(ran).not.toHaveBeenCalled();
    expect(await found(output, 'SECRETWORD')).toBe(0);
    vi.unstubAllGlobals();
  });

  it('refuses, as too complex, a page whose content inflates past the limit', async () => {
    const document = await PDFDocument.create();
    const page = document.addPage([200, 200]);
    // 70 MB of spaces packs into a few dozen kilobytes.
    const packed = zlibSync(new Uint8Array(70 * 1024 * 1024).fill(0x20), { level: 9 });
    page.node.set(
      PDFName.of('Contents'),
      document.context.register(
        document.context.stream(Uint8Array.from(packed), {
          Filter: 'FlateDecode',
          Length: packed.length,
        }),
      ),
    );
    const input = await document.save();
    expect(input.length).toBeLessThan(1024 * 1024);
    await expect(writer.write(input, plan([whiteout(0, 0, 50, 50)]))).rejects.toMatchObject({
      code: 'too-complex',
    });
  }, 30_000);

  it('refuses a page whose streams together inflate past the page limit', async () => {
    const document = await PDFDocument.create();
    const page = document.addPage([200, 200]);
    const packed = zlibSync(new Uint8Array(60 * 1024 * 1024).fill(0x20), { level: 9 });
    const parts = Array.from({ length: 5 }, () =>
      document.context.register(
        document.context.stream(Uint8Array.from(packed), {
          Filter: 'FlateDecode',
          Length: packed.length,
        }),
      ),
    );
    page.node.set(PDFName.of('Contents'), PDFArray.withContext(document.context));
    const contents = page.node.get(PDFName.of('Contents'));
    for (const part of parts) {
      (contents as PDFArray).push(part);
    }
    await expect(
      writer.write(await document.save(), plan([whiteout(0, 0, 50, 50)])),
    ).rejects.toMatchObject({ code: 'too-complex' });
  }, 30_000);
});

describe('PdfEditWriter: Zap fonts loaded only when used (spec § 3)', () => {
  const style = (family: 'sans' | 'serif' | 'mono') =>
    ({
      font: { kind: 'zap', family, bold: false, italic: false },
      size: 12,
      colour: [0, 0, 0],
    }) as const;

  it('loads no Zap font for a whiteout', async () => {
    const fonts = testFontSource();
    const lazy = new PdfEditWriter(fonts, undefined, () => NOW);
    await lazy.write(
      await helveticaPage('BT /F1 12 Tf 20 100 Td (Bonjour) Tj ET'),
      plan([whiteout(10, 90, 200, 120)]),
    );
    expect(fonts.requests).toEqual([]);
  });

  it('loads the family asked for, and Sans only for a character the family lacks', async () => {
    const fonts = testFontSource();
    const lazy = new PdfEditWriter(fonts, undefined, () => NOW);
    const input = await helveticaPage('BT /F1 12 Tf 20 100 Td (Bonjour) Tj ET');
    await lazy.write(
      input,
      plan([
        {
          kind: 'text',
          id: 't',
          page: 0,
          origin: { x: 20, y: 300 },
          text: 'Été',
          style: style('mono'),
        },
      ]),
    );
    expect(fonts.requests).toEqual(['mono/false/false']);
  });
});

describe('PdfEditWriter: annotations under a whiteout (spec A9)', () => {
  it('keeps a field that still has a widget, without its value or its drawn state', async () => {
    const document = await PDFDocument.load(await formPdf());
    document.getForm().getRadioGroup('kind').select('unpaid');
    const output = await writer.write(await document.save(), plan([whiteout(45, 215, 70, 240)]));
    const loaded = await PDFDocument.load(output);
    const field = loaded.getForm().getFieldMaybe('kind');
    expect(field).toBeDefined();
    expect(field?.acroField.dict.has(PDFName.of('V'))).toBe(false);
    const widgets = field?.acroField.getWidgets() ?? [];
    expect(widgets).toHaveLength(1);
    expect(widgets[0]?.dict.has(PDFName.of('AS'))).toBe(false);
    expect(widgets[0]?.dict.has(PDFName.of('AP'))).toBe(false);
  });

  it('takes a popup out with its parent, and leaves an annotation without a box', async () => {
    const input = await helveticaPage(
      'BT /F1 12 Tf 20 100 Td (Bonjour) Tj ET',
      (document, page) => {
        const context = document.context;
        const parentRef = context.nextRef();
        const popup = context.register(
          context.obj({
            Type: 'Annot',
            Subtype: 'Popup',
            Rect: [300, 300, 380, 380],
            Parent: parentRef,
          }),
        );
        context.assign(
          parentRef,
          context.obj({
            Type: 'Annot',
            Subtype: 'Text',
            Rect: [20, 95, 40, 115],
            Contents: PDFString.of('NOTESECRET'),
            Popup: popup,
          }),
        );
        const orphanPopup = context.register(
          context.obj({
            Type: 'Annot',
            Subtype: 'Popup',
            Rect: [300, 10, 380, 60],
            Parent: parentRef,
          }),
        );
        const boxless = context.register(context.obj({ Type: 'Annot', Subtype: 'Link' }));
        page.node.set(PDFName.of('Annots'), context.obj([parentRef, popup, orphanPopup, boxless]));
      },
    );
    const output = await writer.write(input, plan([whiteout(10, 90, 200, 120)]));
    expect(await found(output, 'NOTESECRET')).toBe(0);
    const annots = (await PDFDocument.load(output)).getPage(0).node.Annots();
    expect(annots?.size()).toBe(1);
  });
});

describe('PdfEditWriter: marked content and inline images under a whiteout', () => {
  it('takes the text out of named properties, and keeps their MCID', async () => {
    const input = await helveticaPage(
      '/Span /P1 BDC BT /F1 12 Tf 20 100 Td (NAMEDSECRET) Tj ET EMC ' +
        '/OC /L1 BDC BT /F1 12 Tf 20 105 Td (LAYER) Tj ET EMC',
      (document, page) => {
        const resources = page.node.Resources();
        resources?.set(
          PDFName.of('Properties'),
          document.context.obj({
            P1: { MCID: 4, ActualText: PDFString.of('NAMEDSECRET') },
            L1: document.context.register(
              document.context.obj({ Type: 'OCG', Name: PDFString.of('L') }),
            ),
          }),
        );
      },
    );
    const output = await writer.write(input, plan([whiteout(10, 90, 200, 120)]));
    expect(await found(output, 'NAMEDSECRET')).toBe(0);
    const document = await PDFDocument.load(output);
    const text = new TextDecoder().decode(
      pageContentBytes(document.context, document.getPage(0), new ContentBudget()),
    );
    expect(text).toContain('/Span /P1 BDC');
    const properties = document.getPage(0).node.Resources()?.lookup(PDFName.of('Properties'));
    expect(properties instanceof PDFDict ? String(properties.get(PDFName.of('P1'))) : '').toContain(
      '/MCID 4',
    );
    expect(text).toContain('/OC /L1 BDC');
  });

  it('drops an inline image a zone hides whole, and refuses one it cuts', async () => {
    const inline =
      'q 50 0 0 50 20 20 cm BI /W 2 /H 2 /CS /G /BPC 8 ID \u0001\u0002\u0003\u0004 EI Q';
    const input = await helveticaPage(inline);
    const output = await writer.write(input, plan([whiteout(10, 10, 100, 100)]));
    const document = await PDFDocument.load(output);
    expect(scanPage(document.context, document.getPage(0)).scan.images).toHaveLength(0);
    await expect(writer.write(input, plan([whiteout(10, 10, 40, 40)]))).rejects.toMatchObject({
      code: 'image-not-erasable',
    });
  });

  it('repaints an image drawn inside a form', async () => {
    const document = await PDFDocument.create();
    const image = document.context.register(
      document.context.flateStream(new Uint8Array(12).fill(200), {
        Type: 'XObject',
        Subtype: 'Image',
        Width: 2,
        Height: 2,
        ColorSpace: 'DeviceRGB',
        BitsPerComponent: 8,
      }),
    );
    const form = document.context.register(
      document.context.stream('q 100 0 0 100 0 0 cm /Im Do Q', {
        Type: 'XObject',
        Subtype: 'Form',
        BBox: [0, 0, 100, 100],
        Resources: { XObject: { Im: image } },
      }),
    );
    const page = document.addPage([200, 200]);
    page.node.set(PDFName.of('Resources'), document.context.obj({ XObject: { Fx: form } }));
    page.node.set(
      PDFName.of('Contents'),
      document.context.register(document.context.stream('/Fx Do')),
    );
    const output = await writer.write(await document.save(), plan([whiteout(0, 0, 100, 100)]));
    const loaded = await PDFDocument.load(output);
    const pixels = loaded.context
      .enumerateIndirectObjects()
      .map(([, object]) => object)
      .filter(
        (object): object is PDFStream =>
          object instanceof PDFStream &&
          String(object.dict.get(PDFName.of('Subtype'))) === '/Image',
      )
      .map((stream) => [...decodedBytes(stream)]);
    expect(pixels).toEqual([new Array<number>(12).fill(255)]);
  });
});
