import type { CatalogCategory } from './Catalog';

/** A small PDF family for tests: one built tool, three to come, two shown on the home page. */
export function pdfCategory(overrides: Partial<CatalogCategory> = {}): CatalogCategory {
  return {
    id: 'pdf',
    path: '/pdf',
    name: { en: 'PDF', fr: 'PDF' },
    icon: 'file',
    tint: 'coral',
    shownOnHome: 2,
    tools: [
      {
        id: 'pdf-organizer',
        name: { en: 'Organize PDF', fr: 'Réorganiser PDF' },
        icon: 'organize',
        aliases: ['pdf-merge'],
        path: '/pdf/organize',
      },
      {
        id: 'pdf-stamp',
        name: { en: 'Stamp a PDF', fr: 'Tamponner un PDF' },
        icon: 'stamp',
        aliases: ['pdf-watermark'],
      },
      {
        id: 'pdf-sign',
        name: { en: 'Sign a PDF', fr: 'Signer un PDF' },
        icon: 'file',
        aliases: ['pdf-sign'],
      },
      {
        id: 'pdf-to-text',
        name: { en: 'PDF to text', fr: 'PDF en texte' },
        icon: 'file',
        aliases: ['pdf-to-text'],
      },
    ],
    ...overrides,
  };
}
