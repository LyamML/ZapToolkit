import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { DIFF_MODES, type DiffMode } from './DiffSession';

/** An alias whose preset is a mode of the tool, checked by the compiler. */
export type DiffAlias = ToolAlias & { readonly preset: DiffMode };

/** The entry points of the tool: one page, two texts or two JSON documents (D-025). */
export const DIFF_ALIASES = [
  {
    slug: 'diff-checker',
    path: '/developer/diff',
    title: { en: 'Diff checker', fr: 'Comparer deux textes' },
    description: {
      en: 'The lines added, removed and changed between two texts, word by word.',
      fr: 'Les lignes ajoutées, retirées et modifiées entre deux textes, mot à mot.',
    },
    preset: 'text',
    keywords: ['diff', 'compare text', 'comparer', 'différence', 'patch', 'text compare'],
  },
  {
    slug: 'json-diff',
    path: '/developer/diff/json',
    title: { en: 'JSON diff', fr: 'Comparer deux JSON' },
    description: {
      en: 'The values that differ between two JSON documents, whatever the order of keys.',
      fr: 'Les valeurs qui diffèrent entre deux JSON, quel que soit l’ordre des clés.',
    },
    preset: 'json',
    keywords: ['json compare', 'compare json', 'comparer json'],
  },
] as const satisfies readonly DiffAlias[];

export function modeOf(preset: string): DiffMode {
  if (!(DIFF_MODES as readonly string[]).includes(preset)) {
    throw new RangeError(`Unknown diff preset "${preset}"`);
  }
  return preset as DiffMode;
}

export function pathOf(mode: DiffMode): string {
  return DIFF_ALIASES.find((alias) => alias.preset === mode)?.path ?? DIFF_ALIASES[0].path;
}
