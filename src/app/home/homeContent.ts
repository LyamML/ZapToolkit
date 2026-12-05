import type { LocalText } from '../i18n/Locale';

/*
 * What the home page lists (new track, page « Accueil, nouvelle piste » of the canvas).
 * Tools are named by their catalogue id; the tests check that every id exists.
 * Texts come in English and French (D-042).
 */

/** "Quick access": the tools colleagues reach for most (D-010). */
export const QUICK_ACCESS: readonly string[] = [
  'pdf-organizer',
  'image-optimizer',
  'qr-codes',
  'json-workshop',
  'csv-workshop',
  'date-converter',
  'pdf-to-images',
  'image-cutout',
  'passwords',
  'vat',
  'data-formats',
  'zip-archives',
];

export interface MostUsedEntry {
  /** What people search for: an alias name when the tool covers several (D-025). */
  readonly label: LocalText;
  readonly tool: string;
  /** The alias address, when the tool has one for this label (D-042). */
  readonly path?: string;
}

/**
 * "Most used": Jellykit's 16 most used pages, mapped to Zap tools, until Zap has its own
 * figures (D-035).
 */
export const MOST_USED: readonly MostUsedEntry[] = [
  { label: { en: 'Edit a photo', fr: 'Retoucher une photo' }, tool: 'image-effects' },
  { label: { en: 'Compress an image', fr: 'Compresser une image' }, tool: 'image-optimizer' },
  { label: { en: 'Convert an image', fr: 'Convertir une image' }, tool: 'image-optimizer' },
  {
    label: { en: 'Merge PDF files', fr: 'Fusionner des PDF' },
    tool: 'pdf-organizer',
    path: '/pdf/merge',
  },
  {
    label: { en: 'Split a PDF', fr: 'Découper un PDF' },
    tool: 'pdf-organizer',
    path: '/pdf/split',
  },
  { label: { en: 'PDF to images', fr: 'PDF en images' }, tool: 'pdf-to-images' },
  { label: { en: 'Format JSON', fr: 'Formater un JSON' }, tool: 'json-workshop' },
  { label: { en: 'Compare two texts', fr: 'Comparer deux textes' }, tool: 'diff' },
  { label: { en: 'QR codes', fr: 'QR codes' }, tool: 'qr-codes' },
  { label: { en: 'Passwords', fr: 'Mots de passe' }, tool: 'passwords' },
  { label: { en: 'Generate a UUID', fr: 'Générer un UUID' }, tool: 'unique-ids' },
  { label: { en: 'Encode to Base64', fr: 'Encoder en Base64' }, tool: 'encoder' },
  { label: { en: 'Regex tester', fr: 'Testeur regex' }, tool: 'regex-tester' },
  { label: { en: 'Timestamp to date', fr: 'Timestamp en date' }, tool: 'date-converter' },
  { label: { en: 'Open a CSV file', fr: 'Ouvrir un CSV' }, tool: 'csv-workshop' },
  {
    label: { en: 'Number the pages of a PDF', fr: 'Numéroter les pages d’un PDF' },
    tool: 'pdf-stamp',
  },
];

/**
 * Small showcase cards that show their name alone: the home page did so before the
 * catalogue had a sentence for every tool (D-048), and keeps doing so.
 */
export const SMALL_CARDS_WITHOUT_LINE: readonly string[] = ['pdf-flatten'];

/** "Tools for your privacy", next to "How it works". */
export const PRIVACY_TOOLS: readonly string[] = [
  'passwords',
  'text-redactor',
  'image-metadata',
  'image-redact',
  'random-secrets',
  'totp-generator',
  'jwt',
  'hashes',
];

export interface Showcase {
  readonly family: string;
  readonly title: LocalText;
  readonly line: LocalText;
  /** Three large cards. */
  readonly featured: readonly string[];
  /** Small cards, followed by a link to every tool of the family. */
  readonly others: readonly string[];
  /** A tinted block, or the page background (they alternate). */
  readonly filled: boolean;
}

/** One showcase per family, in this order; the others are still to write. */
export const SHOWCASES: readonly Showcase[] = [
  {
    family: 'pdf',
    title: { en: 'PDF tools', fr: 'Outils PDF' },
    line: {
      en: 'Combine, split, stamp, convert. The pages never leave your computer.',
      fr: 'Assembler, découper, tamponner, convertir. Les pages ne quittent jamais ton ordinateur.',
    },
    featured: ['pdf-organizer', 'pdf-stamp', 'pdf-to-images'],
    others: [
      'images-to-pdf',
      'pdf-inspector',
      'pdf-page-format',
      'pdf-smart-print',
      'pdf-viewer',
      'printable-document',
      'pdf-flatten',
    ],
    filled: true,
  },
  {
    family: 'images',
    title: { en: 'Image tools', fr: 'Outils images' },
    line: {
      en: 'Compress, convert, crop, cut out. One photo or a hundred at a time.',
      fr: 'Alléger, convertir, recadrer, détourer. Une photo ou cent à la fois.',
    },
    featured: ['image-optimizer', 'image-cutout', 'image-crop'],
    others: [
      'image-effects',
      'image-text',
      'gif-workshop',
      'image-colors',
      'image-dimensions',
      'images-to-pdf',
      'pdf-to-images',
    ],
    filled: false,
  },
];
