import { PDFDict, PDFDocument, PDFHexString, PDFName, PDFString } from '@cantoo/pdf-lib';

import { PdfGarbageCollector } from '../edit/PdfGarbageCollector';
import { DocumentScrubber } from './DocumentScrubber';

/** A document with everything § 4.3 removes, each holding the name "Moreau". */
async function cluttered(): Promise<PDFDocument> {
  const document = await PDFDocument.create();
  document.setAuthor('Jean Moreau');
  const context = document.context;
  const page = document.addPage([200, 200]);
  const catalog = document.catalog;
  const text = (value: string): PDFString => PDFString.of(value);
  catalog.set(
    PDFName.of('Metadata'),
    context.register(context.stream('<x:xmpmeta>Moreau</x:xmpmeta>', { Type: 'Metadata' })),
  );
  catalog.set(PDFName.of('Outlines'), context.register(context.obj({ Title: text('Moreau') })));
  catalog.set(
    PDFName.of('StructTreeRoot'),
    context.register(context.obj({ K: [context.obj({ ActualText: text('Moreau') })] })),
  );
  catalog.set(PDFName.of('MarkInfo'), context.obj({ Marked: true }));
  catalog.set(PDFName.of('AcroForm'), context.obj({ Fields: [] }));
  catalog.set(
    PDFName.of('PageLabels'),
    context.obj({ Nums: [0, context.obj({ P: text('Moreau') })] }),
  );
  catalog.set(PDFName.of('OCProperties'), context.obj({ OCGs: [] }));
  catalog.set(PDFName.of('OpenAction'), context.obj({ S: 'JavaScript', JS: text('app.alert(1)') }));
  catalog.set(PDFName.of('AA'), context.obj({}));
  catalog.set(PDFName.of('Threads'), context.obj([]));
  catalog.set(PDFName.of('SpiderInfo'), context.obj({}));
  catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
  catalog.set(PDFName.of('PageLayout'), PDFName.of('OneColumn'));
  catalog.set(PDFName.of('Lang'), text('fr-FR'));
  catalog.set(
    PDFName.of('Names'),
    context.obj({
      EmbeddedFiles: context.obj({ Names: [text('cv.txt'), context.obj({})] }),
      JavaScript: context.obj({ Names: [] }),
    }),
  );
  const node = page.node;
  node.set(
    PDFName.of('Annots'),
    context.obj([context.obj({ Subtype: 'Text', Contents: text('Moreau') })]),
  );
  node.set(PDFName.of('Thumb'), context.register(context.stream('thumb')));
  node.set(PDFName.of('PieceInfo'), context.obj({ App: context.obj({ Private: text('Moreau') }) }));
  node.set(PDFName.of('StructParents'), context.obj(0));
  node.set(PDFName.of('AA'), context.obj({}));
  node.set(
    PDFName.of('Metadata'),
    context.register(context.stream('Moreau', { Type: 'Metadata' })),
  );
  node.set(PDFName.of('Rotate'), context.obj(90));
  const image = context.register(
    context.stream(new Uint8Array(3), {
      Type: 'XObject',
      Subtype: 'Image',
      Width: 1,
      Height: 1,
      ColorSpace: 'DeviceRGB',
      BitsPerComponent: 8,
      Metadata: context.register(context.stream('Moreau', { Type: 'Metadata' })),
    }),
  );
  node.set(PDFName.of('Resources'), context.obj({ XObject: { Im0: image } }));
  const tree = catalog.lookup(PDFName.of('Pages'), PDFDict);
  tree.set(PDFName.of('PieceInfo'), context.obj({}));
  tree.set(PDFName.of('MediaBox'), context.obj([0, 0, 300, 300]));
  return document;
}

function keys(dict: PDFDict): string[] {
  return dict
    .keys()
    .map((key) => key.decodeText())
    .sort();
}

describe('DocumentScrubber', () => {
  it('reports what the document had', async () => {
    const document = await cluttered();
    const report = DocumentScrubber.scrub(document.context, document.catalog, [
      document.getPage(0).node,
    ]);
    expect(report).toEqual({
      metadata: true,
      annotations: true,
      form: true,
      attachments: true,
      bookmarks: true,
      structure: true,
      scripts: true,
    });
  });

  it('reports nothing for a plain document', async () => {
    const document = await PDFDocument.create({ updateMetadata: false });
    document.addPage();
    delete document.context.trailerInfo.Info;
    expect(
      Object.values(
        DocumentScrubber.scrub(document.context, document.catalog, [document.getPage(0).node]),
      ),
    ).toEqual([false, false, false, false, false, false, false]);
  });

  it('keeps only how the catalogue opens the pages', async () => {
    const document = await cluttered();
    DocumentScrubber.scrub(document.context, document.catalog, [document.getPage(0).node]);
    expect(keys(document.catalog)).toEqual(['Lang', 'PageLayout', 'Pages', 'Type']);
    expect(document.context.trailerInfo.Info).toBeUndefined();
    expect(document.context.trailerInfo.ID).toBeUndefined();
  });

  it('keeps only what draws a page, and the inherited boxes of the tree', async () => {
    const document = await cluttered();
    const page = document.getPage(0).node;
    DocumentScrubber.scrub(document.context, document.catalog, [page]);
    expect(keys(page)).toEqual(
      ['Contents', 'MediaBox', 'Parent', 'Resources', 'Rotate', 'Type'].filter((key) =>
        page.has(PDFName.of(key)),
      ),
    );
    expect(page.has(PDFName.of('Annots'))).toBe(false);
    const tree = document.catalog.lookup(PDFName.of('Pages'), PDFDict);
    expect(keys(tree)).toEqual(['Count', 'Kids', 'MediaBox', 'Type']);
  });

  it('takes metadata off every object, images included', async () => {
    const document = await cluttered();
    DocumentScrubber.scrub(document.context, document.catalog, [document.getPage(0).node]);
    PdfGarbageCollector.collect(document.context);
    const bytes = await document.save({ useObjectStreams: false });
    expect(new TextDecoder('latin1').decode(bytes)).not.toContain('Moreau');
  });

  it('drops an opening mode that points at something removed', async () => {
    const document = await cluttered();
    DocumentScrubber.scrub(document.context, document.catalog, [document.getPage(0).node]);
    expect(document.catalog.has(PDFName.of('PageMode'))).toBe(false);
  });

  it('keeps a plain opening mode', async () => {
    const document = await PDFDocument.create();
    document.addPage();
    document.catalog.set(PDFName.of('PageMode'), PDFName.of('FullScreen'));
    DocumentScrubber.scrub(document.context, document.catalog, [document.getPage(0).node]);
    expect(document.catalog.has(PDFName.of('PageMode'))).toBe(true);
  });

  it.each([['Moreau'], ['x'], ['fr-FR (Jean Moreau)']])(
    'drops a language "%s" that is no tag',
    async (lang) => {
      const document = await PDFDocument.create();
      document.addPage();
      document.catalog.set(PDFName.of('Lang'), PDFHexString.fromText(lang));
      DocumentScrubber.scrub(document.context, document.catalog, [document.getPage(0).node]);
      expect(document.catalog.has(PDFName.of('Lang'))).toBe(false);
    },
  );

  it('keeps a language tag', async () => {
    const document = await PDFDocument.create();
    document.addPage();
    document.catalog.set(PDFName.of('Lang'), PDFHexString.fromText('en-GB'));
    DocumentScrubber.scrub(document.context, document.catalog, [document.getPage(0).node]);
    expect(document.catalog.has(PDFName.of('Lang'))).toBe(true);
  });
});
