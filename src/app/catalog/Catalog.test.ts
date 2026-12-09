import { toolRegistry } from '../../tools';
import { LOCALES } from '../i18n/Locale';
import { SHORTCUTS_PATH } from '../shell/paths';
import { Catalog } from './Catalog';
import { catalog } from './catalogData';
import { pdfCategory } from './testing';

describe('Catalog', () => {
  const pdf = pdfCategory();
  const small = new Catalog([pdf]);

  it('knows which tools the home page shows and how many it hides', () => {
    expect(Catalog.shown(pdf).map((tool) => tool.id)).toEqual(['pdf-organizer', 'pdf-stamp']);
    expect(Catalog.hiddenCount(pdf)).toBe(2);
  });

  it('tells a built tool, which has an address, from a coming one', () => {
    expect(pdf.tools.map((tool) => Catalog.isAvailable(tool))).toEqual([true, false, false, false]);
  });

  it('finds a tool by its id, with its family', () => {
    const found = small.findTool('pdf-stamp');

    expect(found?.tool.name).toEqual({ en: 'Stamp a PDF', fr: 'Tamponner un PDF' });
    expect(found?.category.id).toBe('pdf');
    expect(small.findTool('nope')).toBeUndefined();
  });

  it('finds several tools in the order asked, skipping the ids it does not know', () => {
    const found = small.findTools(['pdf-sign', 'nope', 'pdf-organizer']);

    expect(found.map((entry) => entry.tool.id)).toEqual(['pdf-sign', 'pdf-organizer']);
  });

  it('finds a family by its id', () => {
    expect(small.findCategory('pdf')).toBe(pdf);
    expect(small.findCategory('nope')).toBeUndefined();
  });

  it('finds a family by the address of its page', () => {
    expect(small.findCategoryByPath('/pdf')).toBe(pdf);
    expect(small.findCategoryByPath('/pdf/organize')).toBeUndefined();
    expect(small.findCategoryByPath('/')).toBeUndefined();
  });

  it('refuses two families at the same address', () => {
    const same = pdfCategory({
      id: 'other',
      name: { en: 'Other', fr: 'Autre' },
      tools: [],
      shownOnHome: 0,
    });

    expect(() => new Catalog([pdf, same])).toThrow(/\/pdf/);
  });

  it('counts every tool', () => {
    expect(small.toolCount).toBe(4);
  });

  it('refuses a family that would show more tools than it has', () => {
    expect(() => new Catalog([pdfCategory({ shownOnHome: 5 })])).toThrow(/pdf/);
  });

  it('refuses two tools with the same id', () => {
    const twice = pdfCategory({ id: 'other', path: '/other', name: { en: 'Other', fr: 'Autre' } });

    expect(() => new Catalog([pdf, twice])).toThrow(/pdf-organizer/);
  });
});

describe('the site catalogue', () => {
  const totals = Object.fromEntries(
    catalog.categories.map((category) => [category.id, category.tools.length]),
  );

  it('holds the 146 tools of phase 1 (D-025, D-054, D-058)', () => {
    expect(catalog.toolCount).toBe(146);
  });

  it('keeps the family totals of the backlog', () => {
    expect(totals).toEqual({
      pdf: 13,
      images: 22,
      data: 6,
      text: 8,
      dev: 32,
      design: 11,
      calc: 9,
      dates: 6,
      money: 9,
      business: 9,
      daily: 6,
      social: 3,
      media: 6,
      files: 6,
    });
  });

  it('shows the tiles of the mock-up on the home page (D-031)', () => {
    const shown = Object.fromEntries(
      catalog.categories.map((category) => [
        category.id,
        Catalog.shown(category).map((tool) => tool.name.en),
      ]),
    );

    // Edit a PDF, built, comes right after Organize PDF.
    expect(shown['pdf']).toEqual([
      'Organize PDF',
      'Edit a PDF',
      'Stamp a PDF',
      'PDF to images',
      'Images to PDF',
    ]);
    expect(shown['data']).toEqual([
      'JSON workshop',
      'CSV workshop',
      'Data formats',
      'Statistics',
      'SQL generator',
      'Fake data',
    ]);
    expect(shown['business']).toEqual([
      'Business documents',
      'VAT',
      'Margin and price',
      'Expense report',
    ]);
  });

  it('shows at most six tiles per family, the "see all" tile included', () => {
    for (const category of catalog.categories) {
      const tiles = category.shownOnHome + (Catalog.hiddenCount(category) > 0 ? 1 : 0);
      expect(tiles, category.id).toBeLessThanOrEqual(6);
    }
  });

  it('gives every tool at least one alias, all of them lower-case slugs', () => {
    for (const category of catalog.categories) {
      for (const tool of category.tools) {
        expect(tool.aliases.length, tool.id).toBeGreaterThan(0);
        for (const alias of tool.aliases) {
          expect(alias).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
        }
      }
    }
  });

  it('names every tool and family in every language, with the typographic apostrophe', () => {
    const names = catalog.categories.flatMap((category) => [
      category.name,
      ...category.tools.map((tool) => tool.name),
    ]);

    for (const locale of LOCALES) {
      const inLocale = names.map((name) => name[locale]);
      expect(inLocale.filter((name) => name.trim() === '')).toEqual([]);
      expect(inLocale.filter((name) => name.includes("'"))).toEqual([]);
    }
  });

  it('describes every tool in one short sentence per language, without its name (D-048)', () => {
    // Sentences the home page showed before D-048, kept as the owner saw them.
    const seenOnHome = new Set(['hashes']);
    for (const category of catalog.categories) {
      for (const tool of category.tools) {
        for (const locale of LOCALES) {
          const summary = tool.summary[locale];
          expect(summary.length, `${tool.id} ${locale}`).toBeGreaterThanOrEqual(12);
          expect(summary.length, `${tool.id} ${locale}`).toBeLessThanOrEqual(70);
          expect(summary, `${tool.id} ${locale}`).toMatch(/\.$/);
          expect(summary, `${tool.id} ${locale}`).not.toContain("'");
          if (!seenOnHome.has(tool.id)) {
            expect(summary.toLowerCase(), `${tool.id} ${locale}`).not.toContain(
              tool.name[locale].toLowerCase(),
            );
          }
        }
      }
    }
  });

  it('gives every family a page title and a short line for its band (D-048)', () => {
    for (const category of catalog.categories) {
      for (const locale of LOCALES) {
        expect(category.title[locale].trim(), category.id).not.toBe('');
        expect(category.title[locale], category.id).not.toContain("'");
        expect(category.summary[locale], category.id).toMatch(/^\S.{10,60}\.$/);
        expect(category.summary[locale], category.id).not.toContain("'");
      }
    }
    expect(catalog.findCategory('pdf')?.title).toEqual({ en: 'PDF tools', fr: 'Outils PDF' });
  });

  it('gives every family a page with a short English address (D-042)', () => {
    const paths = catalog.categories.map((category) => category.path);

    expect(paths).toEqual([
      '/pdf',
      '/images',
      '/data',
      '/text',
      '/developer',
      '/design',
      '/math',
      '/dates-and-times',
      '/finance',
      '/business',
      '/everyday',
      '/social-media',
      '/audio-and-video',
      '/files-and-security',
    ]);
  });

  it('keeps family pages apart from tool pages and the other pages of the site', () => {
    for (const category of catalog.categories) {
      expect(toolRegistry.resolve(category.path), category.path).toBeUndefined();
      expect(category.path).not.toBe(SHORTCUTS_PATH);
    }
  });

  it('points every built tool to its real page, and lists every tool of the registry', () => {
    const built = catalog.categories.flatMap((category) =>
      category.tools.filter((tool) => Catalog.isAvailable(tool)),
    );

    expect(built.map((tool) => tool.id).sort()).toEqual(
      toolRegistry.tools.map((tool) => tool.id).sort(),
    );
    for (const tool of built) {
      expect(toolRegistry.resolve(tool.path)?.tool.id).toBe(tool.id);
    }
  });
});
