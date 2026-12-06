import type { ToolAlias } from '../../app/registry/ToolRegistry';

/** Id of the editor in the registry and the catalogue: one favourite for every alias. */
export const PDF_EDITOR_ID = 'pdf-editor';

/** The tool chosen when the page opens, from its address (spec § 1.1). */
export type EditorToolName =
  'select' | 'replace' | 'addText' | 'image' | 'signature' | 'whiteout' | 'fill' | 'annotate';

export type EditorPreset = EditorToolName | 'flatten';

export type EditorAlias = ToolAlias & { readonly preset: EditorPreset };

/** The addresses of the editor (spec § 1.1, D-059): all lead to the same screen. */
export const EDITOR_ALIASES = [
  {
    slug: 'pdf-editor',
    path: '/pdf/edit',
    title: { en: 'Edit a PDF', fr: 'Éditer un PDF' },
    description: {
      en: 'Replace a text, sign, fill in, annotate.',
      fr: 'Remplace un texte, signe, remplis, annote.',
    },
    preset: 'select',
  },
  {
    slug: 'pdf-edit-text',
    path: '/pdf/edit-text',
    title: { en: 'Edit PDF text', fr: 'Modifier le texte d’un PDF' },
    description: {
      en: 'Click a word, type the right one: the old one leaves the file.',
      fr: 'Clique sur un mot, tape le bon\u00a0: l’ancien disparaît du fichier.',
    },
    preset: 'replace',
  },
  {
    slug: 'pdf-sign',
    path: '/pdf/sign',
    title: { en: 'Sign a PDF', fr: 'Signer un PDF' },
    description: {
      en: 'Draw, type or import your signature, then place it.',
      fr: 'Dessine, tape ou importe ta signature, puis place-la.',
    },
    preset: 'signature',
  },
  {
    slug: 'pdf-fill-form',
    path: '/pdf/fill',
    title: { en: 'Fill in a PDF form', fr: 'Remplir un formulaire PDF' },
    description: {
      en: 'Fill in the fields of a PDF with the keyboard.',
      fr: 'Remplis les champs d’un PDF au clavier.',
    },
    preset: 'fill',
  },
  {
    slug: 'pdf-flatten',
    path: '/pdf/flatten',
    title: { en: 'Flatten a PDF form', fr: 'Aplatir un formulaire PDF' },
    description: {
      en: 'Lock the filled-in fields into the page.',
      fr: 'Fige les champs remplis dans la page.',
    },
    preset: 'flatten',
  },
  {
    slug: 'pdf-annotate',
    path: '/pdf/annotate',
    title: { en: 'Annotate a PDF', fr: 'Annoter un PDF' },
    description: {
      en: 'Highlight, underline, draw, comment.',
      fr: 'Surligne, souligne, dessine, commente.',
    },
    preset: 'annotate',
  },
  {
    slug: 'pdf-add-text',
    path: '/pdf/add-text',
    title: { en: 'Add text to a PDF', fr: 'Ajouter du texte à un PDF' },
    description: {
      en: 'Write anywhere on a page, in the fonts of the document.',
      fr: 'Écris n’importe où sur une page, dans les polices du document.',
    },
    preset: 'addText',
  },
  {
    slug: 'pdf-add-image',
    path: '/pdf/add-image',
    title: { en: 'Add an image to a PDF', fr: 'Ajouter une image à un PDF' },
    description: {
      en: 'Place a logo, a stamp or a photo on a page.',
      fr: 'Pose un logo, un cachet ou une photo sur une page.',
    },
    preset: 'image',
  },
  {
    slug: 'pdf-whiteout',
    path: '/pdf/whiteout',
    title: { en: 'PDF whiteout', fr: 'Blanc correcteur PDF' },
    description: {
      en: 'Cover an area: what is under it leaves the file.',
      fr: 'Couvre une zone\u00a0: ce qu’elle cache quitte le fichier.',
    },
    preset: 'whiteout',
  },
] as const satisfies readonly EditorAlias[];

/** The preset of an alias of the editor; the main page when the alias is not one of them. */
export function presetOf(slug: string): EditorPreset {
  return EDITOR_ALIASES.find((alias) => alias.slug === slug)?.preset ?? 'select';
}
