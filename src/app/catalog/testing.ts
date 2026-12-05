import type { CatalogCategory } from './Catalog';

/** A small PDF family for tests: one built tool, three to come, two shown on the home page. */
export function pdfCategory(overrides: Partial<CatalogCategory> = {}): CatalogCategory {
  return {
    id: 'pdf',
    path: '/pdf',
    name: 'PDF',
    icon: 'file',
    tint: 'coral',
    shownOnHome: 2,
    tools: [
      {
        id: 'pdf-organizer',
        name: 'Réorganiser PDF',
        icon: 'organize',
        aliases: ['pdf-merge'],
        path: '/pdf/organiser',
      },
      { id: 'pdf-stamp', name: 'Tamponner un PDF', icon: 'stamp', aliases: ['pdf-watermark'] },
      { id: 'pdf-sign', name: 'Signer un PDF', icon: 'file', aliases: ['pdf-sign'] },
      { id: 'pdf-to-text', name: 'PDF en texte', icon: 'file', aliases: ['pdf-to-text'] },
    ],
    ...overrides,
  };
}
