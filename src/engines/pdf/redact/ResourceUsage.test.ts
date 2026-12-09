import {
  PDFDict,
  PDFDocument,
  PDFName,
  PDFStream,
  type PDFContext,
  type PDFRef,
} from '@cantoo/pdf-lib';

import { contentNames, fingerprint, ResourceUsage } from './ResourceUsage';

/** A dictionary as pdf-lib's `obj` and `stream` take it. */
type LiteralDict = NonNullable<Parameters<PDFContext['stream']>[1]>;

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

function image(context: PDFContext, extra: LiteralDict = {}): PDFRef {
  return context.register(
    context.stream(new Uint8Array(3), {
      Type: 'XObject',
      Subtype: 'Image',
      Width: 1,
      Height: 1,
      ColorSpace: 'DeviceRGB',
      BitsPerComponent: 8,
      ...extra,
    }),
  );
}

function form(context: PDFContext, content: string, resources?: LiteralDict): PDFRef {
  return context.register(
    context.stream(content, {
      Type: 'XObject',
      Subtype: 'Form',
      BBox: [0, 0, 10, 10],
      ...(resources === undefined ? {} : { Resources: resources }),
    }),
  );
}

async function onePage(
  content: string,
  build: (context: PDFContext) => LiteralDict,
): Promise<{ document: PDFDocument; context: PDFContext }> {
  const document = await PDFDocument.create();
  const context = document.context;
  const page = document.addPage([10, 10]);
  page.node.set(PDFName.of('Resources'), context.obj(build(context)));
  page.node.set(PDFName.of('Contents'), context.register(context.stream(content)));
  return { document, context };
}

function subKeys(resources: PDFDict | undefined, category: string): string[] {
  const sub = resources?.lookup(PDFName.of(category));
  return sub instanceof PDFDict ? sub.keys().map((key) => key.decodeText()) : [];
}

describe('contentNames', () => {
  it('gives every name a content stream uses, inline image dictionaries included', () => {
    const names = contentNames(encode('/GS1 gs /F1 12 Tf BI /CS /CS0 /W 1 ID x EI /Im1 Do'));
    expect([...names].sort()).toEqual(['CS', 'CS0', 'F1', 'GS1', 'Im1', 'W'].sort());
  });
});

describe('ResourceUsage', () => {
  it('keeps only the entries a page calls by name', async () => {
    const { document, context } = await onePage('/F1 12 Tf /Im1 Do', (ctx) => ({
      Font: { F1: ctx.obj({ Type: 'Font' }), F2: ctx.obj({ Type: 'Font' }) },
      XObject: { Im1: image(ctx), Im2: image(ctx) },
      ExtGState: { GS9: ctx.obj({}) },
      ProcSet: ['PDF'],
    }));
    const node = document.getPage(0).node;
    expect(ResourceUsage.prunePage(context, node)).toBe(true);
    const resources = node.Resources();
    expect(subKeys(resources, 'Font')).toEqual(['F1']);
    expect(subKeys(resources, 'XObject')).toEqual(['Im1']);
    expect(resources?.has(PDFName.of('ExtGState'))).toBe(false);
    expect(resources?.has(PDFName.of('ProcSet'))).toBe(true);
  });

  it('gives a page its own copy: another page sharing the dictionary keeps it whole', async () => {
    const document = await PDFDocument.create();
    const context = document.context;
    const shared = context.register(context.obj({ XObject: { Im1: image(context) } }));
    for (const content of ['', '/Im1 Do']) {
      const page = document.addPage([10, 10]);
      page.node.set(PDFName.of('Resources'), shared);
      page.node.set(PDFName.of('Contents'), context.register(context.stream(content)));
    }
    ResourceUsage.prunePage(context, document.getPage(0).node);
    expect(subKeys(document.getPage(0).node.Resources(), 'XObject')).toEqual([]);
    expect(subKeys(document.getPage(1).node.Resources(), 'XObject')).toEqual(['Im1']);
  });

  it('prunes the own resources of a Form, and lets a Form without them use the page’s', async () => {
    let unused: PDFRef | undefined;
    const { document, context } = await onePage('/Fm1 Do /Fm2 Do', (ctx) => {
      unused = image(ctx);
      return {
        XObject: {
          Fm1: form(ctx, '/Im1 Do', { XObject: { Im1: image(ctx), Im2: unused } }),
          Fm2: form(ctx, '/Im3 Do'),
          Im3: image(ctx),
          Im4: image(ctx),
        },
      };
    });
    const node = document.getPage(0).node;
    ResourceUsage.prunePage(context, node);
    expect(subKeys(node.Resources(), 'XObject').sort()).toEqual(['Fm1', 'Fm2', 'Im3']);
    const fm1 = node.Resources()?.lookup(PDFName.of('XObject'), PDFDict).lookup(PDFName.of('Fm1'));
    const own = fm1 instanceof PDFStream ? fm1.dict.lookup(PDFName.of('Resources')) : undefined;
    expect(subKeys(own instanceof PDFDict ? own : undefined, 'XObject')).toEqual(['Im1']);
    expect(ResourceUsage.drawnBy(context, node).has(String(unused))).toBe(false);
  });

  it('counts as drawn what a used object leads to: masks, soft-mask groups, fonts', async () => {
    let mask: PDFRef | undefined;
    let group: PDFRef | undefined;
    let toUnicode: PDFRef | undefined;
    const { document, context } = await onePage('/GS1 gs /F1 9 Tf /Im1 Do', (ctx) => {
      mask = image(ctx);
      group = form(ctx, '0 g 0 0 1 1 re f');
      toUnicode = ctx.register(ctx.stream('cmap'));
      return {
        XObject: { Im1: image(ctx, { SMask: mask }) },
        ExtGState: { GS1: ctx.obj({ SMask: ctx.obj({ S: 'Luminosity', G: group }) }) },
        Font: { F1: ctx.obj({ Type: 'Font', ToUnicode: toUnicode }) },
      };
    });
    const drawn = ResourceUsage.drawnBy(context, document.getPage(0).node);
    expect([String(mask), String(group), String(toUnicode)].every((ref) => drawn.has(ref))).toBe(
      true,
    );
  });

  it('leaves the resources whole and says so when the content does not read', async () => {
    const { document, context } = await onePage('', (ctx) => ({ XObject: { Im1: image(ctx) } }));
    const node = document.getPage(0).node;
    node.set(PDFName.of('Contents'), context.register(context.stream('x', { Filter: 'Nope' })));
    expect(ResourceUsage.prunePage(context, node)).toBe(false);
    expect(subKeys(node.Resources(), 'XObject')).toEqual(['Im1']);
    expect(ResourceUsage.usage(context, node).complete).toBe(false);
  });

  it('stops at Forms nested too deep, counting what they hold as drawn', async () => {
    const document = await PDFDocument.create();
    const context = document.context;
    const deepest = image(context);
    let inner = form(context, '/Im1 Do', { XObject: { Im1: deepest } });
    for (let level = 0; level < 10; level += 1) {
      inner = form(context, '/Fm Do', { XObject: { Fm: inner } });
    }
    const page = document.addPage([10, 10]);
    page.node.set(PDFName.of('Resources'), context.obj({ XObject: { Fm: inner } }));
    page.node.set(PDFName.of('Contents'), context.register(context.stream('/Fm Do')));
    expect(ResourceUsage.drawnBy(context, page.node).has(String(deepest))).toBe(true);
  });

  it('handles a page without resources or content', async () => {
    const document = await PDFDocument.create();
    const page = document.addPage([10, 10]);
    page.node.delete(PDFName.of('Resources'));
    expect(ResourceUsage.prunePage(document.context, page.node)).toBe(true);
    expect(ResourceUsage.drawnBy(document.context, page.node).size).toBe(0);
  });

  it('keeps a scope whole when a Form drawn with it does not read', async () => {
    const { document, context } = await onePage('/Fm1 Do', (ctx) => ({
      XObject: {
        Fm1: ctx.register(
          ctx.stream('x', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 1, 1], Filter: 'Nope' }),
        ),
        Im9: image(ctx),
      },
    }));
    const node = document.getPage(0).node;
    expect(ResourceUsage.prunePage(context, node)).toBe(false);
    expect(subKeys(node.Resources(), 'XObject').sort()).toEqual(['Fm1', 'Im9']);
  });

  it('keeps whole the resources of a Form whose content does not read', async () => {
    let kept: PDFRef | undefined;
    const { document, context } = await onePage('/Fm1 Do', (ctx) => {
      kept = image(ctx);
      return {
        XObject: {
          Fm1: ctx.register(
            ctx.stream('x', {
              Type: 'XObject',
              Subtype: 'Form',
              Filter: 'Nope',
              Resources: { XObject: { Im1: kept } },
            }),
          ),
        },
      };
    });
    expect(ResourceUsage.drawnBy(context, document.getPage(0).node).has(String(kept))).toBe(true);
  });

  it('reads the glyphs of a Type 3 font and the cells of a tiling pattern', async () => {
    let glyphImage: PDFRef | undefined;
    let cellImage: PDFRef | undefined;
    const { document, context } = await onePage('/T3 9 Tf /P1 scn', (ctx) => {
      glyphImage = image(ctx);
      cellImage = image(ctx);
      return {
        Font: {
          T3: ctx.obj({
            Type: 'Font',
            Subtype: 'Type3',
            CharProcs: { a: ctx.register(ctx.stream('/ImG Do')) },
          }),
        },
        Pattern: {
          P1: ctx.register(
            ctx.stream('/ImC Do', { PatternType: 1, Resources: { XObject: { ImC: cellImage } } }),
          ),
        },
        XObject: { ImG: glyphImage, Unused: image(ctx) },
      };
    });
    const node = document.getPage(0).node;
    ResourceUsage.prunePage(context, node);
    expect(subKeys(node.Resources(), 'XObject')).toEqual(['ImG']);
    const drawn = ResourceUsage.drawnBy(context, node);
    expect(drawn.has(String(glyphImage)) && drawn.has(String(cellImage))).toBe(true);
  });

  it('finds the images and Forms a page reaches, inherited ones included, not other pages', async () => {
    const document = await PDFDocument.create();
    const context = document.context;
    const inherited = image(context);
    const tree = document.catalog.lookup(PDFName.of('Pages'), PDFDict);
    tree.set(PDFName.of('Resources'), context.obj({ XObject: { Im1: inherited } }));
    const other = document.addPage([10, 10]);
    other.node.set(PDFName.of('Resources'), context.obj({ XObject: { Im2: image(context) } }));
    const page = document.addPage([10, 10]);
    page.node.delete(PDFName.of('Resources'));
    page.node.set(
      PDFName.of('Annots'),
      context.obj([context.obj({ Subtype: 'Link', Dest: [other.ref, 'Fit'] })]),
    );
    const found = ResourceUsage.drawings(context, page.node).map((stream) =>
      context.getObjectRef(stream),
    );
    expect(found.map(String)).toEqual([String(inherited)]);
  });
});

describe('fingerprint', () => {
  it('tells streams apart by their stored bytes', async () => {
    const document = await PDFDocument.create();
    const context = document.context;
    const print = (text: string): string =>
      fingerprint(context.lookup(context.register(context.stream(text)), PDFStream));
    expect(print('abc')).toBe(print('abc'));
    expect(print('abc')).not.toBe(print('abd'));
  });
});
