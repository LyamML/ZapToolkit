import { Catalog } from './Catalog';
import { catalog } from './catalogData';
import { pdfCategory } from './testing';
import { ToolSearch } from './ToolSearch';

const text = {
  id: 'text',
  path: '/texte',
  name: 'Texte',
  icon: 'type',
  tint: 'coral',
  shownOnHome: 1,
  tools: [
    { id: 'md', name: 'Éditeur Markdown', icon: 'markdown', aliases: ['markdown-to-html'] },
    { id: 'lorem', name: 'Faux texte', icon: 'type', aliases: ['lorem-ipsum'] },
  ],
} as const;

function names(search: ToolSearch, query: string): string[] {
  return search.find(query).map(({ tool }) => tool.name);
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

  it('returns nothing when no tool matches', () => {
    expect(search.find('zzz')).toEqual([]);
  });

  describe('on the site catalogue', () => {
    const site = new ToolSearch(catalog);

    it('reaches tools the home page does not show', () => {
      expect(names(site, 'gitignore')).toEqual(['Générateur de .gitignore']);
    });

    it('reaches a tool from a Jellykit page name', () => {
      expect(names(site, 'jpg to webp')).toContain('Optimiser et convertir');
    });

    it('reaches the PDF organiser from what it does, in French', () => {
      expect(names(site, 'découper')).toContain('Réorganiser PDF');
      expect(names(site, 'fusionner')).toContain('Réorganiser PDF');
    });

    it('still reaches the PDF tool by its former name (D-039)', () => {
      expect(names(site, 'organiseur')).toContain('Réorganiser PDF');
    });

    it('finds the 22 image tools by their family name', () => {
      expect(site.find('images').filter(({ category }) => category.id === 'images')).toHaveLength(
        22,
      );
    });
  });
});
