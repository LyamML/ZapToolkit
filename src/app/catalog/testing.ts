import type { CatalogCategory } from './Catalog';

/** A small PDF family for tests: one built tool, three to come, two shown on the home page. */
export function pdfCategory(overrides: Partial<CatalogCategory> = {}): CatalogCategory {
  return {
    id: 'pdf',
    path: '/pdf',
    name: { en: 'PDF', fr: 'PDF' },
    title: { en: 'PDF tools', fr: 'Outils PDF' },
    summary: {
      en: 'Combine, split, stamp, convert.',
      fr: 'Assembler, découper, tamponner, convertir.',
    },
    icon: 'file',
    tint: 'coral',
    shownOnHome: 2,
    tools: [
      {
        id: 'pdf-organizer',
        name: { en: 'Organize PDF', fr: 'Réorganiser PDF' },
        summary: {
          en: 'Merge, split, reorder and rotate pages.',
          fr: 'Fusionner, découper, réordonner, pivoter des pages.',
        },
        icon: 'organize',
        aliases: ['pdf-merge'],
        path: '/pdf/organize',
      },
      {
        id: 'pdf-stamp',
        name: { en: 'Stamp a PDF', fr: 'Tamponner un PDF' },
        summary: {
          en: 'Watermark, page numbers, header, date.',
          fr: 'Filigrane, numéros de page, en-tête, date.',
        },
        icon: 'stamp',
        aliases: ['pdf-watermark', 'pdf-bates'],
      },
      {
        id: 'pdf-sign',
        name: { en: 'Sign a PDF', fr: 'Signer un PDF' },
        summary: {
          en: 'Draw or type a signature, then place it.',
          fr: 'Dessiner ou taper une signature, puis la placer.',
        },
        icon: 'file',
        aliases: ['pdf-sign'],
      },
      {
        id: 'pdf-to-text',
        name: { en: 'PDF to text', fr: 'PDF en texte' },
        summary: { en: 'Get the text of every page.', fr: 'Récupérer le texte de chaque page.' },
        icon: 'file',
        aliases: ['pdf-to-text'],
      },
    ],
    ...overrides,
  };
}
