import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { CASE_STYLES, type CasePreset, type CaseStyle } from './CaseConverterSession';

/** An alias whose preset is a case, or none, checked by the compiler: a typo does not build. */
export type CaseConverterAlias = ToolAlias & { readonly preset: CasePreset };

/** The entry points of the tool: one page, each case in the light on its own address (D-025). */
export const CASE_CONVERTER_ALIASES = [
  {
    slug: 'case-converter',
    path: '/developer/case',
    title: { en: 'Case converter', fr: 'Convertisseur de casse' },
    description: {
      en: 'A text in camelCase, snake_case, kebab-case, UPPERCASE and more, all at once.',
      fr: 'Un texte en camelCase, snake_case, kebab-case, MAJUSCULES et plus, tout à la fois.',
    },
    preset: 'all',
    keywords: ['case converter', 'text case', 'casse', 'convertir la casse'],
  },
  {
    slug: 'camel-case',
    path: '/developer/case/camel-case',
    title: { en: 'camelCase converter', fr: 'Convertisseur camelCase' },
    description: {
      en: 'Write a text in camelCase, the way variables are named in JavaScript.',
      fr: 'Écrire un texte en camelCase, comme on nomme les variables en JavaScript.',
    },
    preset: 'camel',
    keywords: ['camelcase', 'lower camel case'],
  },
  {
    slug: 'pascal-case',
    path: '/developer/case/pascal-case',
    title: { en: 'PascalCase converter', fr: 'Convertisseur PascalCase' },
    description: {
      en: 'Write a text in PascalCase, the way classes and types are named.',
      fr: 'Écrire un texte en PascalCase, comme on nomme les classes et les types.',
    },
    preset: 'pascal',
    keywords: ['pascalcase', 'upper camel case'],
  },
  {
    slug: 'snake-case',
    path: '/developer/case/snake-case',
    title: { en: 'snake_case converter', fr: 'Convertisseur snake_case' },
    description: {
      en: 'Write a text in snake_case: lower case words joined by underscores.',
      fr: 'Écrire un texte en snake_case : des mots en minuscules reliés par des tirets bas.',
    },
    preset: 'snake',
    keywords: ['snakecase', 'underscore', 'tiret bas'],
  },
  {
    slug: 'kebab-case',
    path: '/developer/case/kebab-case',
    title: { en: 'kebab-case converter', fr: 'Convertisseur kebab-case' },
    description: {
      en: 'Write a text in kebab-case: lower case words joined by hyphens, as in URLs and CSS.',
      fr: 'Écrire un texte en kebab-case : des mots en minuscules reliés par des tirets, comme dans les URL et le CSS.',
    },
    preset: 'kebab',
    keywords: ['kebabcase', 'dash case', 'hyphen', 'spinal case', 'lisp case'],
  },
  {
    slug: 'constant-case',
    path: '/developer/case/constant-case',
    title: { en: 'CONSTANT_CASE converter', fr: 'Convertisseur CONSTANT_CASE' },
    description: {
      en: 'Write a text in CONSTANT_CASE: capitals joined by underscores, as for constants.',
      fr: 'Écrire un texte en CONSTANT_CASE : des majuscules reliées par des tirets bas, comme les constantes.',
    },
    preset: 'constant',
    keywords: ['screaming snake case', 'macro case', 'constante'],
  },
  {
    slug: 'dot-case',
    path: '/developer/case/dot-case',
    title: { en: 'dot.case converter', fr: 'Convertisseur dot.case' },
    description: {
      en: 'Write a text in dot.case: lower case words joined by dots, as in config keys.',
      fr: 'Écrire un texte en dot.case : des mots en minuscules reliés par des points, comme les clés de configuration.',
    },
    preset: 'dot',
    keywords: ['dotcase', 'dot notation', 'point'],
  },
  {
    slug: 'path-case',
    path: '/developer/case/path-case',
    title: { en: 'path/case converter', fr: 'Convertisseur path/case' },
    description: {
      en: 'Write a text in path/case: lower case words joined by slashes, like a path.',
      fr: 'Écrire un texte en path/case : des mots en minuscules reliés par des barres obliques, comme un chemin.',
    },
    preset: 'path',
    keywords: ['pathcase', 'slash', 'chemin'],
  },
  {
    slug: 'lowercase',
    path: '/developer/case/lowercase',
    title: { en: 'Lowercase converter', fr: 'Convertisseur en minuscules' },
    description: {
      en: 'Turn a text into lower case, accents kept.',
      fr: 'Passer un texte en minuscules, accents gardés.',
    },
    preset: 'lower',
    keywords: ['lower case', 'minuscule', 'minuscules', 'to lowercase'],
  },
  {
    slug: 'uppercase',
    path: '/developer/case/uppercase',
    title: { en: 'Uppercase converter', fr: 'Convertisseur en majuscules' },
    description: {
      en: 'Turn a text into UPPER CASE, accents kept.',
      fr: 'Passer un texte en MAJUSCULES, accents gardés.',
    },
    preset: 'upper',
    keywords: ['upper case', 'capital letters', 'majuscule', 'majuscules', 'to uppercase'],
  },
  {
    slug: 'title-case',
    path: '/developer/case/title-case',
    title: { en: 'Title Case converter', fr: 'Convertisseur Title Case' },
    description: {
      en: 'Capitalise the words of a title, leaving the small ones (of, the, and…) in lower case.',
      fr: 'Mettre une majuscule aux mots d’un titre, sauf aux petits mots (de, la, et…).',
    },
    preset: 'title',
    keywords: ['titlecase', 'capitalize', 'capitalise', 'titre', 'majuscule initiale'],
  },
  {
    slug: 'sentence-case',
    path: '/developer/case/sentence-case',
    title: { en: 'Sentence case converter', fr: 'Convertisseur Sentence case' },
    description: {
      en: 'A capital at the start of each sentence, lower case for the rest.',
      fr: 'Une majuscule au début de chaque phrase, des minuscules pour le reste.',
    },
    preset: 'sentence',
    keywords: ['sentencecase', 'phrase', 'majuscule de phrase'],
  },
] as const satisfies readonly CaseConverterAlias[];

export function isCasePreset(name: string): name is CasePreset {
  return name === 'all' || (CASE_STYLES as readonly string[]).includes(name);
}

/** The preset of an alias. An unknown name is a bug in the tool definition: fail loudly. */
export function presetOf(preset: string): CasePreset {
  if (!isCasePreset(preset)) {
    throw new RangeError(`Unknown case converter preset "${preset}"`);
  }
  return preset;
}

/** The address of each case, for the address to follow the case in the light. */
export function pathOf(preset: CasePreset): string {
  const alias = CASE_CONVERTER_ALIASES.find((candidate) => candidate.preset === preset);
  return alias?.path ?? CASE_CONVERTER_ALIASES[0].path;
}

export type { CaseStyle };
