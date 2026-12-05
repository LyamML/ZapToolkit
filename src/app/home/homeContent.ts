/*
 * What the home page lists (new track, page « Accueil, nouvelle piste » of the canvas).
 * Tools are named by their catalogue id; the tests check that every id exists.
 */

/** "Accès rapide": the tools colleagues reach for most (D-010). */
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
  readonly label: string;
  readonly tool: string;
  /** The alias address, when the tool has one for this label (D-030). */
  readonly path?: string;
}

/**
 * "Les plus utilisés": Jellykit's 16 most used pages, mapped to Zap tools, until Zap has
 * its own figures (D-035).
 */
export const MOST_USED: readonly MostUsedEntry[] = [
  { label: 'Retoucher une photo', tool: 'image-effects' },
  { label: 'Compresser une image', tool: 'image-optimizer' },
  { label: 'Convertir une image', tool: 'image-optimizer' },
  { label: 'Fusionner des PDF', tool: 'pdf-organizer', path: '/pdf/fusionner' },
  { label: 'Découper un PDF', tool: 'pdf-organizer', path: '/pdf/decouper' },
  { label: 'PDF en images', tool: 'pdf-to-images' },
  { label: 'Formater un JSON', tool: 'json-workshop' },
  { label: 'Comparer deux textes', tool: 'diff' },
  { label: 'QR codes', tool: 'qr-codes' },
  { label: 'Mots de passe', tool: 'passwords' },
  { label: 'Générer un UUID', tool: 'unique-ids' },
  { label: 'Encoder en Base64', tool: 'encoder' },
  { label: 'Testeur regex', tool: 'regex-tester' },
  { label: 'Timestamp en date', tool: 'date-converter' },
  { label: 'Ouvrir un CSV', tool: 'csv-workshop' },
  { label: 'Numéroter les pages d’un PDF', tool: 'pdf-stamp' },
];

/** One sentence per tool, for the privacy panel and the family showcases. */
export const DESCRIPTIONS: Readonly<Record<string, string>> = {
  'pdf-organizer': 'Fusionner, découper, réordonner, pivoter des pages.',
  'pdf-stamp': 'Filigrane, numéros de page, en-tête, date.',
  'pdf-to-images': 'Chaque page en JPG, PNG ou WebP.',
  'images-to-pdf': 'Plusieurs images assemblées en un PDF.',
  'pdf-inspector': 'Voir et retirer les métadonnées.',
  'printable-document': 'Un texte ou du Markdown mis en page en PDF.',
  'pdf-page-format': 'Rogner, redimensionner, ajouter des marges.',
  'pdf-smart-print': 'Plusieurs pages par feuille, livret.',
  'pdf-viewer': 'Lire un PDF, plein écran ou présentation.',
  'image-optimizer': 'Alléger une image, changer son format, sa taille.',
  'image-crop': 'Recadrer, pivoter, retourner.',
  'image-cutout': 'Retirer le fond d’une photo.',
  'image-effects': 'Flou, noir et blanc, luminosité.',
  'image-text': 'Écrire une légende sur une photo.',
  'gif-workshop': 'Créer, découper, accélérer un GIF.',
  'image-colors': 'La palette d’une photo, en codes couleur.',
  'image-dimensions': 'Taille, poids et format d’une image.',
  passwords: 'Générer un mot de passe solide et mesurer sa force.',
  'text-redactor': 'Masquer e-mails, numéros de téléphone et noms.',
  'image-metadata': 'Retirer le lieu et l’appareil d’une photo.',
  'image-redact': 'Flouter un visage ou une plaque sur une image.',
  'random-secrets': 'Clés et jetons aléatoires, en hexadécimal ou Base64.',
  'totp-generator': 'Lire ou tester un code de double authentification.',
  jwt: 'Lire le contenu et l’expiration d’un jeton.',
  hashes: 'SHA-256 et autres empreintes d’un texte ou d’un fichier.',
};

/** "Outils pour ta vie privée", next to "Comment ça marche". */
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
  readonly title: string;
  readonly line: string;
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
    title: 'Outils PDF',
    line: 'Assembler, découper, tamponner, convertir. Les pages ne quittent jamais ton ordinateur.',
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
    title: 'Outils images',
    line: 'Alléger, convertir, recadrer, détourer. Une photo ou cent à la fois.',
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
