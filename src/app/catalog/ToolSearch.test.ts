import { Catalog } from './Catalog';
import { catalog } from './catalogData';
import { pdfCategory } from './testing';
import { ToolSearch } from './ToolSearch';

const text = {
  id: 'text',
  name: 'Texte',
  icon: 'type',
  tint: 'coral',
  shownOnHome: 1,
  tools: [
    { id: 'md', name: 'Éditeur Markdown', icon: 'markdown', aliases: ['markdown-to-html'] },
    { id: 'lorem', name: 'Faux texte', icon: 'type', aliases: ['lorem-ipsum'] },
  ],
} as const;

function names(search: ToolSearch, query: string): string[][] {
  return search.search(query).map((group) => group.tools.map((tool) => tool.name));
}

describe('ToolSearch', () => {
  const search = new ToolSearch(new Catalog([pdfCategory(), text]));

  it('finds nothing for a blank query', () => {
    expect(search.search('   ')).toEqual([]);
  });

  it('matches tool names without minding case or accents', () => {
    expect(names(search, 'EDITEUR')).toEqual([['Éditeur Markdown']]);
    expect(names(search, 'tampon')).toEqual([['Tamponner un PDF']]);
  });

  it('matches the aliases, with spaces or dashes', () => {
    expect(names(search, 'lorem ipsum')).toEqual([['Faux texte']]);
    expect(names(search, 'watermark')).toEqual([['Tamponner un PDF']]);
    expect(names(search, 'markdown-to')).toEqual([['Éditeur Markdown']]);
  });

  it('needs every word of the query, in any order', () => {
    expect(names(search, 'html markdown')).toEqual([['Éditeur Markdown']]);
    expect(names(search, 'markdown pdf')).toEqual([]);
  });

  it('finds every tool of a family through its name, hidden ones included', () => {
    expect(names(search, 'pdf')).toEqual([
      ['Organiseur PDF', 'Tamponner un PDF', 'Signer un PDF', 'PDF en texte'],
    ]);
  });

  it('groups the results by family, in catalogue order', () => {
    const groups = search.search('e');

    expect(groups.map((group) => group.category.id)).toEqual(['pdf', 'text']);
  });

  it('returns nothing when no tool matches', () => {
    expect(search.search('zzz')).toEqual([]);
  });

  describe('on the site catalogue', () => {
    const site = new ToolSearch(catalog);

    it('reaches tools the home page does not show', () => {
      expect(names(site, 'gitignore').flat()).toEqual(['Générateur de .gitignore']);
    });

    it('reaches a tool from a Jellykit page name', () => {
      expect(names(site, 'jpg to webp').flat()).toContain('Optimiser et convertir');
    });

    it('finds the 22 image tools by their family name', () => {
      expect(
        site.search('images').find((group) => group.category.id === 'images')?.tools,
      ).toHaveLength(22);
    });
  });
});
