import type { ToolAlias } from '../../app/registry/ToolRegistry';

/** The entry point of the tool: one page, a text colour over a background (D-025). */
export const COLOR_CONTRAST_ALIASES = [
  {
    slug: 'contrast-checker',
    path: '/design/color-contrast',
    title: { en: 'Color contrast checker', fr: 'Vérificateur de contraste des couleurs' },
    description: {
      en: 'The WCAG contrast ratio of a text and background color, with the closest colors that pass.',
      fr: 'Le rapport de contraste WCAG d’un texte et de son fond, avec les couleurs les plus proches qui passent.',
    },
    preset: 'check',
    keywords: [
      'wcag',
      'contrast ratio',
      'accessibility',
      'a11y',
      'aa',
      'aaa',
      'apca',
      'readability',
      'accessibilité',
      'contraste',
      'lisibilité',
      'couleur',
    ],
  },
] as const satisfies readonly ToolAlias[];
