import { defineMessages } from '../../app/i18n/translations';
import type { Operator, TermKind } from '../../engines/semver/Range';
import type { BumpKind, VersionProblemCode } from '../../engines/semver/Version';
import type { SemverMode } from './SemverSession';

const NO_BREAK = '\u00a0';

/** The parts of a version by the name the engine gives them, as the texts say them. */
const PART_NAMES_EN: Readonly<Record<string, string>> = {
  major: 'major',
  minor: 'minor',
  patch: 'patch',
};
const PART_NAMES_FR: Readonly<Record<string, string>> = {
  major: 'la majeure',
  minor: 'la mineure',
  patch: 'le correctif',
};

/** The interface texts of the semantic versions tool (D-042), English first. */
export const texts = defineMessages({
  en: {
    toolName: 'Semantic versions',
    subtitle: 'Compare versions, bump them, and test an npm range.',
    modes: {
      legend: 'I want to',
      compare: 'Compare',
      parse: 'Read and bump',
      range: 'Test a range',
    } satisfies Record<SemverMode | 'legend', string>,
    example: 'Try an example',
    clear: 'Clear',
    copy: 'Copy',
    copied: 'Copied',
    copiedStatus: (what: string) => `${what} copied.`,

    compare: {
      label: 'Versions',
      placeholder: '1.2.0\n1.10.0\n1.0.0-rc.1',
      hint: 'One per line, or separated by commas or spaces. A v in front is fine.',
      order: 'Order',
      asc: 'Oldest first',
      desc: 'Newest first',
      sorted: 'Sorted',
      summary: (count: number, highest: string) =>
        `${String(count)} ${count === 1 ? 'version' : 'versions'}, the newest is ${highest}.`,
      lowest: 'Oldest',
      highest: 'Newest',
      prerelease: 'pre-release',
      copyList: 'Copy the list',
      listCopied: 'The sorted list',
      invalid: 'Not versions',
      none: 'No version to sort yet.',
    },

    parse: {
      label: 'Version',
      placeholder: '1.4.2-beta.3+build.7',
      parts: 'Its parts',
      major: 'Major',
      minor: 'Minor',
      patch: 'Patch',
      prerelease: 'Pre-release',
      build: 'Build',
      absent: 'none',
      buildIgnored: 'Not used to compare versions.',
      next: 'The next versions',
      preid: 'Pre-release name',
      preidPlaceholder: 'beta, rc…',
      preidHint: 'Used by the next pre-release: 1.2.4-beta.0.',
      preidInvalid: 'Letters, digits and hyphens only, and no leading 0 in a number: ignored.',
      bumps: {
        major: 'Major',
        minor: 'Minor',
        patch: 'Patch',
        prerelease: 'Pre-release',
      } satisfies Record<BumpKind, string>,
      bumpHints: {
        major: 'Breaking changes.',
        minor: 'New features that keep working as before.',
        patch: 'Fixes only.',
        prerelease: 'A candidate for the next release.',
      } satisfies Record<BumpKind, string>,
      suggestion: (fixed: string) => `Write it ${fixed}.`,
      useSuggestion: 'Use it',
    },

    range: {
      label: 'Range',
      placeholder: '^1.2.3 || >=2.0.0 <2.5.0',
      hint: 'As in package.json: ^1.2.3, ~1.2, 1.x, >=1.0.0 <2.0.0, 1.2.3 - 2.0.0, or several with ||.',
      candidates: 'Versions to test',
      candidatesPlaceholder: '1.2.3\n1.9.0\n2.0.0',
      candidatesHint: 'Pasted from a registry, a changelog or a list of tags.',
      includePrerelease: 'Include pre-releases',
      includeHint: 'As npm does with --include-prerelease.',
      normal: 'As plain comparators',
      plain: 'In plain words',
      either: 'Either',
      or: 'Or',
      sentence: (parts: string) => `Versions ${parts}.`,
      any: 'of any kind',
      joiner: ' and ',
      operators: {
        '>=': (version: string) => `at least ${version}`,
        '>': (version: string) => `above ${version}`,
        '<': (version: string) => `below ${version}`,
        '<=': (version: string) => `at most ${version}`,
        '=': (version: string) => `exactly ${version}`,
      } satisfies Record<Operator, (version: string) => string>,
      terms: 'Each part',
      kinds: {
        any: 'Any version.',
        none: 'No version at all.',
        exact: 'Exactly this version.',
        comparison: 'A comparison.',
        caret: 'Compatible updates: the first number that is not 0 never changes.',
        tilde: 'Updates that keep the minor number, or the major if no minor is written.',
        wildcard: 'Any version where the numbers written are the same.',
        hyphen: 'From the first to the second, both included; a partial end stands for its series.',
      } satisfies Record<TermKind, string>,
      results: 'Results',
      allowed: 'Allowed',
      refused: 'Not allowed',
      notVersion: 'Not a version',
      count: (allowed: number, total: number) =>
        `${String(allowed)} of ${String(total)} ${total === 1 ? 'version is' : 'versions are'} allowed.`,
      max: (version: string) => `The highest allowed is ${version}.`,
      noMax: 'None of them is allowed.',
      copyMax: 'Copy the highest',
      maxCopied: 'The highest version',
      copyNormal: 'Copy the range',
      normalCopied: 'The range',
    },

    problems: {
      empty: () => 'There is nothing to read.',
      'leading-v': () =>
        'A version does not start with a v: that is only a habit of tags, like v1.2.3.',
      'empty-part': (name: string) =>
        name === '' ? 'A number is missing between two dots.' : `The ${name} number is missing.`,
      'not-a-number': (piece: string) =>
        `“${piece}” is not a number: the three first parts are made of digits.`,
      'leading-zero': (piece: string) =>
        `“${piece}” starts with a 0: numbers are written without leading zeros.`,
      'too-large': (piece: string) =>
        `“${piece}” is too large: npm and most tools stop at 9 007 199 254 740 991.`,
      'missing-part': (name: string) =>
        `The ${name} number is missing: a version has three, like 1.2.3.`,
      'too-many-parts': () => 'A version has three numbers (major.minor.patch), not more.',
      'empty-prerelease': () =>
        'Nothing follows the hyphen: name the pre-release, like beta.1, or remove the hyphen.',
      'empty-build': () =>
        'Nothing follows the plus sign: write the build metadata, or remove the plus sign.',
      'empty-identifier': () => 'An identifier is empty: look for two dots in a row.',
      'identifier-leading-zero': (piece: string) =>
        `“${piece}” is a number with a leading 0: in a pre-release, numbers have none.`,
      'bad-character': (piece: string) =>
        `“${piece}” has a character that is not allowed: letters, digits and hyphens only.`,
    } satisfies Record<VersionProblemCode, (detail: string) => string>,
    partNames: PART_NAMES_EN,
    rangeProblems: {
      term: (term: string, reason: string | undefined) =>
        reason === undefined
          ? `“${term}” is not a version or a comparator. Try 1.2.3, ^1.2.3, ~1.2, 1.x or >=1.2.3.`
          : `“${term}” is not a valid version. ${reason}`,
      hyphen: (term: string) =>
        `“${term}” is not a hyphen range: it joins two plain versions, like 1.2.3 - 2.0.0.`,
    },

    help: {
      steps: [
        'Compare: paste a list of versions to sort it, from the oldest to the newest.',
        'Read and bump: type one version to see its parts and the next major, minor or patch.',
        'Test a range: write a range as in package.json, and paste versions to see which ones it allows.',
      ],
      tips: [
        'The build metadata, after the plus sign, never counts when comparing versions.',
        'A pre-release (1.0.0-rc.1) is older than its release (1.0.0), and rc.10 is newer than rc.9.',
        'Like npm, a range leaves pre-releases out unless it names one of the same version, or you tick the box.',
        'Everything is worked out here: nothing you type leaves your browser, and nothing is kept.',
      ],
    },
  },
  fr: {
    toolName: 'Versions sémantiques',
    subtitle: 'Compare des versions, incrémente-les et teste une plage npm.',
    modes: {
      legend: 'Je veux',
      compare: 'Comparer',
      parse: 'Lire et incrémenter',
      range: 'Tester une plage',
    },
    example: 'Essayer un exemple',
    clear: 'Effacer',
    copy: 'Copier',
    copied: 'Copié',
    copiedStatus: (what: string) => `${what} copié.`,

    compare: {
      label: 'Versions',
      placeholder: '1.2.0\n1.10.0\n1.0.0-rc.1',
      hint: 'Une par ligne, ou séparées par des virgules ou des espaces. Un v devant passe très bien.',
      order: 'Ordre',
      asc: 'Les plus anciennes d’abord',
      desc: 'Les plus récentes d’abord',
      sorted: 'Triées',
      summary: (count: number, highest: string) =>
        `${String(count)} ${count === 1 ? 'version' : 'versions'}, la plus récente est la ${highest}.`,
      lowest: 'La plus ancienne',
      highest: 'La plus récente',
      prerelease: 'préversion',
      copyList: 'Copier la liste',
      listCopied: 'La liste triée',
      invalid: 'Pas des versions',
      none: 'Pas encore de version à trier.',
    },

    parse: {
      label: 'Version',
      placeholder: '1.4.2-beta.3+build.7',
      parts: 'Ses parties',
      major: 'Majeure',
      minor: 'Mineure',
      patch: 'Correctif',
      prerelease: 'Préversion',
      build: 'Build',
      absent: 'aucune',
      buildIgnored: 'Ne compte pas pour comparer les versions.',
      next: 'Les versions suivantes',
      preid: 'Nom de la préversion',
      preidPlaceholder: 'beta, rc…',
      preidHint: 'Pris par la prochaine préversion\u00a0: 1.2.4-beta.0.',
      preidInvalid: 'Lettres, chiffres et tirets seulement, sans 0 devant un nombre\u00a0: ignoré.',
      bumps: {
        major: 'Majeure',
        minor: 'Mineure',
        patch: 'Correctif',
        prerelease: 'Préversion',
      },
      bumpHints: {
        major: 'Changements qui cassent la compatibilité.',
        minor: 'Nouveautés qui n’abîment rien.',
        patch: 'Corrections seulement.',
        prerelease: 'Un candidat à la prochaine version.',
      },
      suggestion: (fixed: string) => `Écris-la ${fixed}.`,
      useSuggestion: 'Utiliser',
    },

    range: {
      label: 'Plage',
      placeholder: '^1.2.3 || >=2.0.0 <2.5.0',
      hint: 'Comme dans package.json\u00a0: ^1.2.3, ~1.2, 1.x, >=1.0.0 <2.0.0, 1.2.3 - 2.0.0, ou plusieurs avec ||.',
      candidates: 'Versions à tester',
      candidatesPlaceholder: '1.2.3\n1.9.0\n2.0.0',
      candidatesHint: 'Collées depuis un registre, un changelog ou une liste de tags.',
      includePrerelease: 'Inclure les préversions',
      includeHint: 'Comme npm avec --include-prerelease.',
      normal: 'En comparateurs simples',
      plain: 'En clair',
      either: 'Soit',
      or: 'Ou',
      sentence: (parts: string) => `Les versions ${parts}.`,
      any: 'de toutes sortes',
      joiner: ' et ',
      operators: {
        '>=': (version: string) => `d’au moins ${version}`,
        '>': (version: string) => `au-dessus de ${version}`,
        '<': (version: string) => `en dessous de ${version}`,
        '<=': (version: string) => `d’au plus ${version}`,
        '=': (version: string) => `exactement ${version}`,
      },
      terms: 'Chaque morceau',
      kinds: {
        any: 'N’importe quelle version.',
        none: 'Aucune version.',
        exact: 'Exactement cette version.',
        comparison: 'Une comparaison.',
        caret:
          'Les mises à jour compatibles\u00a0: le premier nombre qui n’est pas 0 ne change jamais.',
        tilde:
          'Les mises à jour qui gardent la mineure, ou la majeure si aucune mineure n’est écrite.',
        wildcard: 'N’importe quelle version dont les nombres écrits sont les mêmes.',
        hyphen:
          'De la première à la seconde, comprises\u00a0; une extrémité partielle vaut toute sa série.',
      },
      results: 'Résultats',
      allowed: 'Acceptée',
      refused: 'Refusée',
      notVersion: 'Pas une version',
      count: (allowed: number, total: number) =>
        `${String(allowed)} version${allowed > 1 ? 's' : ''} sur ${String(total)} ${allowed > 1 ? 'sont acceptées' : 'est acceptée'}.`,
      max: (version: string) => `La plus haute acceptée est la ${version}.`,
      noMax: 'Aucune n’est acceptée.',
      copyMax: 'Copier la plus haute',
      maxCopied: 'La version la plus haute',
      copyNormal: 'Copier la plage',
      normalCopied: 'La plage',
    },

    problems: {
      empty: () => 'Il n’y a rien à lire.',
      'leading-v': () =>
        'Une version ne commence pas par un v\u00a0: c’est une habitude des tags, comme v1.2.3.',
      'empty-part': (name: string) =>
        name === '' ? 'Il manque un nombre entre deux points.' : `Il manque ${name}.`,
      'not-a-number': (piece: string) =>
        `«${NO_BREAK}${piece}${NO_BREAK}» n’est pas un nombre\u00a0: les trois premières parties sont des chiffres.`,
      'leading-zero': (piece: string) =>
        `«${NO_BREAK}${piece}${NO_BREAK}» commence par un 0\u00a0: les nombres s’écrivent sans zéro devant.`,
      'too-large': (piece: string) =>
        `«${NO_BREAK}${piece}${NO_BREAK}» est trop grand\u00a0: npm et la plupart des outils s’arrêtent à 9\u00a0007\u00a0199\u00a0254\u00a0740\u00a0991.`,
      'missing-part': (name: string) =>
        `Il manque ${name}\u00a0: une version a trois nombres, comme 1.2.3.`,
      'too-many-parts': () => 'Une version a trois nombres (majeure.mineure.correctif), pas plus.',
      'empty-prerelease': () =>
        'Rien après le tiret\u00a0: nomme la préversion, comme beta.1, ou retire le tiret.',
      'empty-build': () =>
        'Rien après le signe plus\u00a0: écris le build, ou retire le signe plus.',
      'empty-identifier': () => 'Un identifiant est vide\u00a0: cherche deux points de suite.',
      'identifier-leading-zero': (piece: string) =>
        `«${NO_BREAK}${piece}${NO_BREAK}» est un nombre avec un 0 devant\u00a0: dans une préversion, ils n’en ont pas.`,
      'bad-character': (piece: string) =>
        `«${NO_BREAK}${piece}${NO_BREAK}» contient un caractère interdit\u00a0: des lettres, des chiffres et des tirets seulement.`,
    },
    partNames: PART_NAMES_FR,
    rangeProblems: {
      term: (term: string, reason: string | undefined) =>
        reason === undefined
          ? `«${NO_BREAK}${term}${NO_BREAK}» n’est ni une version ni un comparateur. Essaie 1.2.3, ^1.2.3, ~1.2, 1.x ou >=1.2.3.`
          : `«${NO_BREAK}${term}${NO_BREAK}» n’est pas une version valide. ${reason}`,
      hyphen: (term: string) =>
        `«${NO_BREAK}${term}${NO_BREAK}» n’est pas une plage avec tiret\u00a0: elle relie deux versions seules, comme 1.2.3 - 2.0.0.`,
    },

    help: {
      steps: [
        'Comparer\u00a0: colle une liste de versions pour la trier, de la plus ancienne à la plus récente.',
        'Lire et incrémenter\u00a0: tape une version pour voir ses parties et la prochaine majeure, mineure ou correctif.',
        'Tester une plage\u00a0: écris une plage comme dans package.json, et colle des versions pour voir lesquelles elle accepte.',
      ],
      tips: [
        'Le build, après le signe plus, ne compte jamais pour comparer deux versions.',
        'Une préversion (1.0.0-rc.1) est plus ancienne que sa version finale (1.0.0), et rc.10 est plus récente que rc.9.',
        'Comme npm, une plage écarte les préversions, sauf si elle en nomme une de la même version ou si tu coches la case.',
        'Tout est calculé ici\u00a0: rien de ce que tu tapes ne quitte ton navigateur, et rien n’est gardé.',
      ],
    },
  },
});
