import type { Locale } from '../i18n/Locale';
import { Catalog } from './Catalog';
import { catalog } from './catalogData';
import { pdfCategory } from './testing';
import { ToolSearch } from './ToolSearch';
import { toolRegistry } from '../../tools';

const text = {
  id: 'text',
  path: '/text',
  name: { en: 'Text', fr: 'Texte' },
  title: { en: 'Text tools', fr: 'Outils Text' },
  summary: { en: 'Tools for the tests.', fr: 'Des outils pour les tests.' },
  icon: 'type',
  tint: 'coral',
  shownOnHome: 1,
  tools: [
    {
      id: 'md',
      name: { en: 'Markdown editor', fr: 'Éditeur Markdown' },
      summary: {
        en: 'Write with a live preview, export to HTML.',
        fr: 'Écrire avec l’aperçu en direct, exporter en HTML.',
      },
      icon: 'markdown',
      aliases: ['markdown-to-html'],
    },
    {
      id: 'lorem',
      name: { en: 'Placeholder text', fr: 'Faux texte' },
      summary: {
        en: 'Lorem ipsum paragraphs to fill a layout.',
        fr: 'Des paragraphes de lorem ipsum pour remplir une maquette.',
      },
      icon: 'type',
      aliases: ['lorem-ipsum'],
    },
  ],
} as const;

function names(search: ToolSearch, query: string, locale: Locale = 'fr'): string[] {
  return search.find(query).map(({ tool }) => tool.name[locale]);
}

describe('ToolSearch', () => {
  const search = new ToolSearch(new Catalog([pdfCategory(), text]));

  it('finds nothing for a blank query', () => {
    expect(search.find('   ')).toEqual([]);
  });

  it('matches tool names without minding case or accents', () => {
    expect(names(search, 'EDITEUR')).toEqual(['Éditeur Markdown']);
    expect(names(search, 'tampon')).toEqual(['Tamponner un PDF']);
  });

  it('matches English names as well as French ones, whatever the language shown (D-042)', () => {
    expect(names(search, 'stamp', 'en')).toEqual(['Stamp a PDF']);
    expect(names(search, 'tamponner', 'en')).toEqual(['Stamp a PDF']);
    expect(names(search, 'EDITOR', 'en')).toEqual(['Markdown editor']);
  });

  it('matches the aliases, with spaces or dashes', () => {
    expect(names(search, 'lorem ipsum')).toEqual(['Faux texte']);
    expect(names(search, 'watermark')).toEqual(['Tamponner un PDF']);
    expect(names(search, 'markdown-to')).toEqual(['Éditeur Markdown']);
  });

  it('needs every word of the query, in any order', () => {
    expect(names(search, 'html markdown')).toEqual(['Éditeur Markdown']);
    expect(names(search, 'markdown pdf')).toEqual([]);
  });

  it('finds every tool of a family through its name, hidden ones included', () => {
    expect(names(search, 'pdf')).toEqual([
      'Réorganiser PDF',
      'Tamponner un PDF',
      'Signer un PDF',
      'PDF en texte',
    ]);
  });

  it('lists the tools whose name matches before those found by alias or family', () => {
    expect(names(search, 'texte')).toEqual(['PDF en texte', 'Faux texte', 'Éditeur Markdown']);
  });

  it('gives each tool with its family', () => {
    expect(search.find('lorem')[0]?.category.id).toBe('text');
  });

  it('finds a tool by the keywords of one of its pages, and opens that page', () => {
    const paged = new ToolSearch(new Catalog([pdfCategory(), text]), (id) =>
      id === 'md'
        ? [
            { slug: 'md', path: '/text/md', title: { en: 'Markdown', fr: 'Markdown' } },
            {
              slug: 'md-table',
              path: '/text/md/table',
              title: { en: 'Markdown table', fr: 'Tableau Markdown' },
              keywords: ['gfm', 'pipe'],
            },
          ]
        : [],
    );
    expect(paged.find('gfm').map(({ path }) => path)).toEqual(['/text/md/table']);
  });

  it('returns nothing when no tool matches', () => {
    expect(search.find('zzz')).toEqual([]);
  });

  describe('on the site catalogue', () => {
    const site = new ToolSearch(catalog);

    it('reaches tools the home page does not show', () => {
      expect(names(site, 'gitignore', 'en')).toEqual(['.gitignore generator']);
    });

    it('reaches a tool from a Jellykit page name', () => {
      expect(names(site, 'jpg to webp', 'en')).toContain('Optimize and convert');
    });

    it('reaches the PDF organiser from what it does, in English', () => {
      expect(names(site, 'merge', 'en')).toContain('Organize PDF');
      expect(names(site, 'split', 'en')).toContain('Organize PDF');
    });

    it('still reaches the PDF organiser from what it does, in French', () => {
      expect(names(site, 'découper')).toContain('Réorganiser PDF');
      expect(names(site, 'fusionner')).toContain('Réorganiser PDF');
    });

    it('still reaches the PDF tool by its former name (D-039)', () => {
      expect(names(site, 'organiseur')).toContain('Réorganiser PDF');
    });

    it('shows the JSON workshop first for the pairs both tools make (D-055 § 3)', () => {
      expect(names(site, 'json to typescript', 'en').slice(0, 2)).toEqual([
        'JSON workshop',
        'Type converter',
      ]);
      expect(names(site, 'json schema', 'en')[0]).toBe('JSON workshop');
      expect(names(site, 'json to json schema', 'en')).toContain('Type converter');
    });

    it('reaches a tool by the title of one of its pages, in both languages', () => {
      const titled = new ToolSearch(catalog, toolRegistry.pagesOf);
      expect(names(titled, 'JSON en Java')).toEqual(['Convertisseur de types']);
      expect(names(titled, 'Java en TypeScript')).toEqual(['Convertisseur de types']);
      expect(names(titled, 'TypeScript to JSON example', 'en')).toContain('Type converter');
    });

    it('opens the page whose title the query names, the main page for the tool name', () => {
      const paged = new ToolSearch(catalog, toolRegistry.pagesOf);
      // The path of the first built tool found.
      const path = (query: string): string | undefined =>
        paged.find(query).find((result) => result.path !== undefined)?.path;
      expect(path('schema to java')).toBe('/developer/convert/json-schema-to-java');
      expect(path('java to kotlin')).toBe('/developer/convert/java-to-kotlin');
      // The JSON workshop comes first (D-055 § 3); the converter's line opens its own page.
      expect(
        paged.find('json-schema-to-typescript').find(({ tool }) => tool.id === 'type-converter')
          ?.path,
      ).toBe('/developer/convert/json-schema-to-typescript');
      expect(path('type converter')).toBe('/developer/convert');
      expect(path('Fusionner des PDF')).toBe('/pdf/merge');
      expect(path('organize pdf')).toBe('/pdf/organize');
      expect(path('jpg to png')).toBe('/images/jpg-to-png');
      expect(path('csv to json')).toBe('/data/convert/csv-to-json');
      // One encoder page, its codings and the image line as aliases (no second tile).
      expect(path('image to base64')).toBe('/developer/encode/image-to-base64');
      expect(path('Image en Base64')).toBe('/developer/encode/image-to-base64');
      expect(path('url decode')).toBe('/developer/encode/url-decode');
      expect(paged.find('base64').filter(({ tool }) => tool.id === 'encoder')).toHaveLength(1);
      // Without its pages, a tool opens on its main page.
      expect(site.find('json to java')[0]?.path).toBe('/developer/convert');
    });

    it('finds the date converter by its date tags (D-072 § 1)', () => {
      const paged = new ToolSearch(catalog, toolRegistry.pagesOf);
      for (const query of ['discord', 'telegram', 'slack', 'html time']) {
        expect(paged.find(query)[0]?.tool.id).toBe('date-converter');
      }
    });

    it('opens the page whose keywords the query names (kelvin → temperatures)', () => {
      const paged = new ToolSearch(catalog, toolRegistry.pagesOf);
      const path = (query: string): string | undefined =>
        paged.find(query).find(({ tool }) => tool.id === 'unit-converter')?.path;
      expect(path('kelvin')).toBe('/math/units/temperature');
      expect(path('fahrenheit')).toBe('/math/units/temperature');
      expect(path('gib')).toBe('/math/units/bytes');
      expect(path('inch')).toBe('/math/units/length');
      expect(path('mpg')).toBe('/math/units/fuel');
      expect(path('psi')).toBe('/math/units/pressure');
      expect(path('unit converter')).toBe('/math/units');
    });

    it('reaches the type converter from a pair read from code', () => {
      expect(names(site, 'java-to-json', 'en')).toEqual(['Type converter']);
      expect(names(site, 'java-to-typescript', 'en')).toEqual(['Type converter']);
      expect(names(site, 'typescript-to-zod', 'en')).toEqual(['Type converter']);
    });

    it('reaches the type converter from a language pair', () => {
      expect(names(site, 'json to java', 'en')).toEqual(['Type converter']);
      expect(names(site, 'pojo', 'en')).toEqual(['Type converter']);
      expect(names(site, 'pydantic')).toEqual(['Convertisseur de types']);
    });

    it('finds the 23 image tools by their family name', () => {
      expect(site.find('images').filter(({ category }) => category.id === 'images')).toHaveLength(
        23,
      );
    });
  });
});
