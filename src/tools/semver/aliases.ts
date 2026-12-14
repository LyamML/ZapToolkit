import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { SEMVER_MODES, type SemverMode } from './SemverSession';

/** An alias whose preset is a mode of the tool, checked by the compiler. */
export type SemverAlias = ToolAlias & { readonly preset: SemverMode };

/** The entry points of the tool: one page, comparing, reading and bumping, testing a range (D-025). */
export const SEMVER_ALIASES = [
  {
    slug: 'semver-calculator',
    path: '/developer/semver',
    title: { en: 'Compare and sort versions', fr: 'Comparer et trier des versions' },
    description: {
      en: 'Sort a list of semantic versions, pre-releases included, from the oldest to the newest.',
      fr: 'Trier une liste de versions sémantiques, préversions comprises, de la plus ancienne à la plus récente.',
    },
    preset: 'compare',
    keywords: ['semver', 'version sort', 'compare versions', 'trier des versions', 'precedence'],
  },
  {
    slug: 'semver-parser',
    path: '/developer/semver/parse',
    title: { en: 'Read and bump a version', fr: 'Lire et incrémenter une version' },
    description: {
      en: 'The parts of a semantic version, why it is not valid, and its next major, minor or patch.',
      fr: 'Les parties d’une version sémantique, pourquoi elle n’est pas valide, et sa prochaine majeure, mineure ou correctif.',
    },
    preset: 'parse',
    keywords: ['semver validator', 'version bump', 'npm version', 'major minor patch'],
  },
  {
    slug: 'semver-range-checker',
    path: '/developer/semver/range',
    title: { en: 'Test an npm version range', fr: 'Tester une plage de versions npm' },
    description: {
      en: 'Which versions a range such as ^1.2.3 allows, written out in plain words.',
      fr: 'Quelles versions une plage comme ^1.2.3 accepte, expliquée en clair.',
    },
    preset: 'range',
    keywords: ['npm range', 'caret', 'tilde', 'satisfies', 'package.json version', 'plage npm'],
  },
] as const satisfies readonly SemverAlias[];

export function modeOf(preset: string): SemverMode {
  if (!(SEMVER_MODES as readonly string[]).includes(preset)) {
    throw new RangeError(`Unknown semver preset "${preset}"`);
  }
  return preset as SemverMode;
}

export function pathOf(mode: SemverMode): string {
  return SEMVER_ALIASES.find((alias) => alias.preset === mode)?.path ?? SEMVER_ALIASES[0].path;
}
