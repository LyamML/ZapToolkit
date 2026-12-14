import type { ToolAlias } from '../../app/registry/ToolRegistry';

/** The entry points of the tool: one page, read and check (D-025). */
export const JWT_ALIASES = [
  {
    slug: 'jwt-decoder',
    path: '/developer/jwt',
    title: { en: 'JWT decoder', fr: 'Décoder un JWT' },
    description: {
      en: 'Read the header, the claims and the expiry of a token, and check its signature.',
      fr: 'Lire l’en-tête, les champs et l’expiration d’un jeton, et vérifier sa signature.',
    },
    preset: 'decode',
    keywords: ['json web token', 'bearer', 'jws', 'jeton'],
  },
] as const satisfies readonly ToolAlias[];
