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

/** One sentence per tool, for the privacy panel and the family showcases. */
export const DESCRIPTIONS: Readonly<Partial<Record<string, LocalText>>> = {
  'pdf-organizer': {
    en: 'Merge, split, reorder and rotate pages.',
    fr: 'Fusionner, découper, réordonner, pivoter des pages.',
  },
  'pdf-stamp': {
    en: 'Watermark, page numbers, header, date.',
    fr: 'Filigrane, numéros de page, en-tête, date.',
  },
  'pdf-to-images': {
    en: 'Every page as JPG, PNG or WebP.',
    fr: 'Chaque page en JPG, PNG ou WebP.',
  },
  'images-to-pdf': {
    en: 'Several images put together in one PDF.',
    fr: 'Plusieurs images assemblées en un PDF.',
  },
  'pdf-inspector': {
    en: 'See and remove the metadata.',
    fr: 'Voir et retirer les métadonnées.',
  },
  'printable-document': {
    en: 'A text or some Markdown laid out as a PDF.',
    fr: 'Un texte ou du Markdown mis en page en PDF.',
  },
  'pdf-page-format': {
    en: 'Crop, resize, add margins.',
    fr: 'Rogner, redimensionner, ajouter des marges.',
  },
  'pdf-smart-print': {
    en: 'Several pages per sheet, booklets.',
    fr: 'Plusieurs pages par feuille, livret.',
  },
  'pdf-viewer': {
    en: 'Read a PDF, full screen or as slides.',
    fr: 'Lire un PDF, plein écran ou présentation.',
  },
  'image-optimizer': {
    en: 'Make an image lighter, change its format or size.',
    fr: 'Alléger une image, changer son format, sa taille.',
  },
  'image-crop': { en: 'Crop, rotate, flip.', fr: 'Recadrer, pivoter, retourner.' },
  'image-cutout': {
    en: 'Remove the background of a photo.',
    fr: 'Retirer le fond d’une photo.',
  },
  'image-effects': {
    en: 'Blur, black and white, brightness.',
    fr: 'Flou, noir et blanc, luminosité.',
  },
  'image-text': { en: 'Write a caption on a photo.', fr: 'Écrire une légende sur une photo.' },
  'gif-workshop': { en: 'Make, cut, speed up a GIF.', fr: 'Créer, découper, accélérer un GIF.' },
  'image-colors': {
    en: 'The palette of a photo, as color codes.',
    fr: 'La palette d’une photo, en codes couleur.',
  },
  'image-dimensions': {
    en: 'Size, weight and format of an image.',
    fr: 'Taille, poids et format d’une image.',
  },
  passwords: {
    en: 'Generate a strong password and measure its strength.',
    fr: 'Générer un mot de passe solide et mesurer sa force.',
  },
  'text-redactor': {
    en: 'Hide emails, phone numbers and names.',
    fr: 'Masquer e-mails, numéros de téléphone et noms.',
  },
  'image-metadata': {
    en: 'Remove the place and the camera from a photo.',
    fr: 'Retirer le lieu et l’appareil d’une photo.',
  },
  'image-redact': {
    en: 'Blur a face or a number plate on an image.',
    fr: 'Flouter un visage ou une plaque sur une image.',
  },
  'random-secrets': {
    en: 'Random keys and tokens, in hexadecimal or Base64.',
    fr: 'Clés et jetons aléatoires, en hexadécimal ou Base64.',
  },
  'totp-generator': {
    en: 'Read or test a two-factor authentication code.',
    fr: 'Lire ou tester un code de double authentification.',
  },
  jwt: {
    en: 'Read the content and expiry of a token.',
    fr: 'Lire le contenu et l’expiration d’un jeton.',
  },
  hashes: {
    en: 'SHA-256 and other hashes of a text or a file.',
    fr: 'SHA-256 et autres empreintes d’un texte ou d’un fichier.',
  },
};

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
