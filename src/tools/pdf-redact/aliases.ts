import type { ToolAlias } from '../../app/registry/ToolRegistry';

/** Id of the tool in the registry and the catalogue. */
export const PDF_REDACT_ID = 'pdf-redact';

/** The one address of the tool (spec § 1.1); it opens on "Find a text". */
export const REDACT_ALIASES = [
  {
    slug: 'pdf-redact',
    path: '/pdf/redact',
    title: { en: 'Redact a PDF', fr: 'Caviarder un PDF' },
    description: {
      en: 'Hide a name, a number, a passage for good.',
      fr: 'Masque pour de bon un nom, un numéro, un passage.',
    },
    preset: 'search',
  },
] as const satisfies readonly ToolAlias[];
