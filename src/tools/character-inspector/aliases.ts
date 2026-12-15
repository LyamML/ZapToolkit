import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { CHARACTER_MODES, type CharacterMode } from './CharactersSession';

/** An alias whose preset is a view of the tool, checked by the compiler. */
export type CharactersAlias = ToolAlias & { readonly preset: CharacterMode };

/** The entry points of the tool: the characters of a text, and its visible spaces (D-025). */
export const CHARACTERS_ALIASES = [
  {
    slug: 'unicode-inspector',
    path: '/developer/characters',
    title: { en: 'Unicode inspector', fr: 'Inspecteur Unicode' },
    description: {
      en: 'Code points, UTF-8 and UTF-16 bytes, category and name of each character of a text.',
      fr: 'Points de code, octets UTF-8 et UTF-16, catégorie et nom de chaque caractère d’un texte.',
    },
    preset: 'characters',
    keywords: [
      'unicode',
      'code point',
      'utf-8',
      'utf-16',
      'grapheme',
      'point de code',
      'homoglyph',
    ],
  },
  {
    slug: 'whitespace-visualizer',
    path: '/developer/characters/whitespace',
    title: { en: 'Whitespace visualizer', fr: 'Visualiseur d’espaces' },
    description: {
      en: 'Show spaces, tabs, line breaks and invisible characters, and clean them up.',
      fr: 'Montrer les espaces, tabulations, sauts de ligne et caractères invisibles, et les nettoyer.',
    },
    preset: 'whitespace',
    keywords: [
      'invisible characters',
      'zero width space',
      'nbsp',
      'no-break space',
      'bom',
      'crlf',
      'espace insécable',
      'caractère invisible',
    ],
  },
] as const satisfies readonly CharactersAlias[];

export function modeOf(preset: string): CharacterMode {
  if (!(CHARACTER_MODES as readonly string[]).includes(preset)) {
    throw new RangeError(`Unknown character inspector preset "${preset}"`);
  }
  return preset as CharacterMode;
}

export function pathOf(mode: CharacterMode): string {
  return (
    CHARACTERS_ALIASES.find((alias) => alias.preset === mode)?.path ?? CHARACTERS_ALIASES[0].path
  );
}
