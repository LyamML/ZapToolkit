import { defineMessages } from '../../app/i18n/translations';
import type { RegexFlag, RegexProblemCode } from '../../engines/regex/RegexCompiler';
import type { ClassEscape, GroupKind, SpecialChar } from '../../engines/regex/RegexExplainer';
import type { LibraryId } from '../../engines/regex/RegexLibrary';
import type { ResultView } from './RegexSession';

interface FlagText {
  readonly name: string;
  readonly hint: string;
}

interface LibraryText {
  readonly name: string;
  readonly description: string;
}

/** The interface texts of the regex tester (D-042), English first. */
export const texts = defineMessages({
  en: {
    toolName: 'Regex tester',
    subtitle: 'Try an expression on a text, see the groups.',
    pattern: 'Regular expression',
    patternPlaceholder: 'e.g. \\d+',
    flagsLegend: 'Flags',
    flags: {
      g: { name: 'global', hint: 'Find every match, not only the first one.' },
      i: { name: 'ignore case', hint: 'A and a are the same letter.' },
      m: { name: 'multiline', hint: '^ and $ match at the start and end of each line.' },
      s: { name: 'dot all', hint: 'The dot matches line breaks too.' },
      u: { name: 'unicode', hint: 'Reads code points: whole emoji, \\u{…} and \\p{…}.' },
      v: { name: 'unicode sets', hint: 'Unicode, plus sets in classes: [\\p{L}--[a-z]].' },
      y: { name: 'sticky', hint: 'Each match must start where the previous one ended.' },
      d: { name: 'indices', hint: 'Gives where each group starts and ends.' },
    } satisfies Record<RegexFlag, FlagText>,
    library: 'Library',
    escape: 'Escape a text',
    clear: 'Clear',
    copyPattern: 'Copy as a literal',
    problems: {
      'bad-flags': 'These flags are not valid.',
      'unicode-flags': 'The u and v flags cannot go together.',
      'unterminated-group': 'A group opens with ( but never closes with ).',
      'unmatched-paren':
        'A ) closes a group that was never opened. Write \\) for the character itself.',
      'nothing-to-repeat':
        'A quantifier (*, +, ? or {…}) has nothing before it to repeat. Write \\* or \\+ for the character itself.',
      'unterminated-class': 'A class opens with [ but never closes with ].',
      'class-range-order':
        'A range of a class goes backwards, like [z-a]: put the smaller character first.',
      'quantifier-order': 'In {n,m}, n must not be greater than m.',
      'incomplete-quantifier':
        'A quantifier {…} is not finished. With u or v, write \\{ for the brace itself.',
      'lone-bracket': 'With u or v, a lone brace or bracket must be escaped: \\{, \\} or \\].',
      'bad-group':
        'This (?…) group is none JavaScript knows: (?:…), (?=…), (?!…), (?<=…), (?<!…), (?<name>…) or (?i:…).',
      'bad-group-name':
        'A group name starts with a letter, $ or _, and holds only letters, digits, $ and _.',
      'duplicate-group-name':
        'Two groups have the same name. Only groups in different alternatives (…|…) may share one.',
      'bad-reference': 'A reference points to a group that does not exist.',
      'bad-escape':
        'An escape with \\ is not valid here. With u or v, only the escapes JavaScript knows are allowed.',
      'trailing-backslash': 'The pattern ends with a lone \\. Write \\\\ for a backslash.',
      'bad-class':
        'This class is not valid with the v flag: escape ( ) [ ] { } / - | and doubled signs inside it.',
      'too-large': 'This pattern is too large.',
      syntax: 'This pattern is not valid.',
    } satisfies Record<RegexProblemCode, string>,
    browserSays: (detail: string) => `The browser says: ${detail}`,
    text: 'Test text',
    textPlaceholder: 'Paste or type the text to search…',
    count: (count: number) =>
      count === 0 ? 'No match' : count === 1 ? '1 match' : `${String(count)} matches`,
    truncated: (count: number) => `More than ${String(count)} matches: only these are listed.`,
    firstOnly: 'Without the g flag, only the first match counts.',
    addGlobal: 'Find them all (g)',
    running: 'Searching…',
    failures: {
      timeout: (seconds: string) =>
        `Stopped after ${seconds} s: this pattern takes too long on this text, probably by catastrophic backtracking. Avoid nested quantifiers like (a+)+, or make the pattern stricter.`,
      'too-large': 'The replaced text would be too long to show.',
      'worker-failed': 'The search could not run in this browser. Reload the page.',
    },
    results: 'Results',
    views: {
      matches: 'Matches',
      replace: 'Replace',
      split: 'Split',
      list: 'List',
    } satisfies Record<ResultView, string>,
    table: {
      number: '#',
      position: 'Position',
      match: 'Match',
      groups: 'Groups',
    },
    empty: 'empty',
    notTaken: 'not taken',
    group: (number: number, name: string | undefined) =>
      name === undefined ? `Group ${String(number)}` : `Group ${String(number)} (${name})`,
    tableLimit: (shown: number, total: number) =>
      `The first ${String(shown)} of ${String(total)} matches.`,
    replacement: 'Replace with',
    replacementHint: '$1 is group 1, $<name> a named group, $& the whole match, $$ a dollar sign.',
    replaced: 'Text replaced',
    parts: (count: number) => (count === 1 ? '1 part' : `${String(count)} parts`),
    partsLimit: (shown: number) => `The first ${String(shown)} parts.`,
    splitGroups:
      'As String.split does, the captured groups go in too. Use (?:…) for a group that should not.',
    take: 'Take',
    wholeMatch: 'The whole match',
    unique: 'Without duplicates',
    items: (count: number) => (count === 1 ? '1 line' : `${String(count)} lines`),
    copy: 'Copy',
    copied: 'Copied',
    copiedStatus: (what: string) => `${what} copied.`,
    listName: 'The list',
    partsName: 'The parts',
    noPattern: 'Type a pattern to see what it finds.',
    explain: {
      title: 'What the pattern means',
      literal: (text: string, single: boolean, ignoreCase: boolean) =>
        `${single ? 'the character' : 'the text'} “${text}”${ignoreCase ? ', in any case' : ''}`,
      any: (dotAll: boolean): string =>
        dotAll ? 'any character, line breaks included' : 'any character but a line break',
      start: (multiline: boolean): string =>
        multiline ? 'the start of a line' : 'the start of the text',
      end: (multiline: boolean): string =>
        multiline ? 'the end of a line' : 'the end of the text',
      wordBoundary: 'a word boundary: between a letter, digit or _ and something else',
      notWordBoundary: 'not a word boundary',
      classEscapes: {
        digit: 'a digit, 0 to 9',
        'not-digit': 'any character but a digit',
        word: 'a letter, digit or underscore (A–Z, a–z, 0–9, _)',
        'not-word': 'any character but a letter, digit or underscore',
        space: 'a space, tab or line break',
        'not-space': 'any character but a space, tab or line break',
      } satisfies Record<ClassEscape, string>,
      specials: {
        newline: 'a line feed',
        'carriage-return': 'a carriage return',
        tab: 'a tab',
        'vertical-tab': 'a vertical tab',
        'form-feed': 'a form feed',
        null: 'the null character',
        backspace: 'a backspace',
        control: 'a control character',
      } satisfies Record<SpecialChar, string>,
      codePoint: (char: string, code: string) => `the character “${char}” (${code})`,
      property: (property: string, negated: boolean) =>
        `${negated ? 'a character without' : 'a character with'} the Unicode property ${property}`,
      properties: {
        L: 'a letter, in any alphabet',
        Lu: 'an upper-case letter',
        Ll: 'a lower-case letter',
        N: 'a number, in any script',
        Nd: 'a decimal digit, in any script',
        P: 'a punctuation mark',
        S: 'a symbol',
        Emoji: 'an emoji',
      },
      notProperty: (what: string) => `anything but ${what}`,
      set: (negated: boolean): string =>
        negated ? 'one character outside this set' : 'one character of this set',
      among: (items: string, negated: boolean) =>
        negated ? `one character that is none of: ${items}` : `one character among: ${items}`,
      emptyClass: (negated: boolean): string =>
        negated ? 'any character, line breaks included' : 'nothing: an empty class never matches',
      range: (from: string, to: string) => `“${from}” to “${to}”`,
      char: (char: string) => `“${char}”`,
      groups: {
        capture: 'captures what it matches',
        'non-capture': 'a group that captures nothing',
        lookahead: 'only if followed by what is below, which is not taken',
        'negative-lookahead': 'only if not followed by what is below',
        lookbehind: 'only if preceded by what is below, which is not taken',
        'negative-lookbehind': 'only if not preceded by what is below',
        modifiers: 'a group with its own flags',
      } satisfies Record<GroupKind, string>,
      captureGroup: (number: number, name: string | undefined) =>
        `group ${String(number)}${name === undefined ? '' : `, named “${name}”`}: captures what it matches`,
      modifiers: (add: string, remove: string) =>
        `a group with ${[add === '' ? '' : `the flags ${add} on`, remove === '' ? '' : `the flags ${remove} off`].filter(Boolean).join(' and ')}`,
      quantifier: (min: number, max: number | null, lazy: boolean) => {
        const times =
          max === 1 && min === 0
            ? 'optional'
            : max === null
              ? min === 0
                ? 'zero or more times'
                : min === 1
                  ? 'one or more times'
                  : `at least ${String(min)} times`
              : min === max
                ? `exactly ${String(min)} ${min === 1 ? 'time' : 'times'}`
                : `from ${String(min)} to ${String(max)} times`;
        const greed = min === max ? '' : lazy ? ', as few as possible' : ', as many as possible';
        return `repeats the item above: ${times}${greed}`;
      },
      alternation: 'or: what follows this bar may match instead',
      backreference: (target: string) => `the same text ${target} matched`,
      groupNumber: (number: number) => `group ${String(number)}`,
      groupName: (name: string) => `the group “${name}”`,
    },
    librarySearch: 'Patterns',
    entries: {
      email: {
        name: 'Email address',
        description: 'The addresses people write, like ada@example.com.',
      },
      url: {
        name: 'Web address',
        description: 'http and https links, without the dot that ends a sentence.',
      },
      ipv4: { name: 'IPv4 address', description: 'Four numbers from 0 to 255, like 192.168.1.10.' },
      'iso-date': { name: 'ISO date', description: 'Year, month and day, like 2025-12-31.' },
      time: { name: 'Time', description: 'Hours and minutes on 24 hours, seconds if given.' },
      'hex-color': { name: 'Hex colour', description: '#rgb, #rgba, #rrggbb or #rrggbbaa.' },
      uuid: { name: 'UUID', description: 'Any version, upper or lower case.' },
      'fr-phone': {
        name: 'French phone number',
        description: '06 12 34 56 78 or +33 1 23 45 67 89.',
      },
      'fr-postcode': { name: 'French postcode', description: 'Five digits, from 01000 to 98999.' },
      number: {
        name: 'Number',
        description: 'Whole or decimal, with a dot or a comma, and a sign.',
      },
      slug: { name: 'Slug', description: 'Lower-case words joined by hyphens, one per line.' },
      semver: { name: 'Version number', description: 'Semantic versions, like 2.0.0-beta.1.' },
      'html-tag': {
        name: 'HTML tag',
        description: 'Opening and closing tags; group 1 is the tag name.',
      },
      'repeated-word': {
        name: 'Repeated word',
        description: 'A word written twice in a row, like “the the”.',
      },
      'edge-spaces': {
        name: 'Spaces at line ends',
        description: 'Spaces and tabs at the start or end of each line.',
      },
      'strong-password': {
        name: 'Strong password',
        description:
          'Lines of 12 characters or more, with a lower case, an upper case and a digit.',
      },
    } satisfies Record<LibraryId, LibraryText>,
    escapeText: 'Text to escape',
    escapePlaceholder: 'e.g. price (EUR): 1.50',
    escapeHint: 'Special characters get a backslash, so the pattern finds this exact text.',
    escaped: 'Pattern',
    useEscaped: 'Use as the pattern',
    help: {
      steps: [
        'Type a regular expression, and pick its flags.',
        'Paste the text to test: every match lights up as you type.',
        'Read the groups in the table, then replace, split or list the matches.',
      ],
      tips: [
        'The pattern runs exactly as JavaScript runs it, in your browser: nothing is sent.',
        'A pattern that would freeze the page is stopped after 2 seconds, and you are told.',
        'Positions count UTF-16 code units, as JavaScript does: an emoji counts for 2.',
      ],
    },
  },
  fr: {
    toolName: 'Testeur regex',
    subtitle: 'Tester une expression sur un texte, voir les groupes.',
    pattern: 'Expression régulière',
    patternPlaceholder: 'par ex. \\d+',
    flagsLegend: 'Drapeaux',
    flags: {
      g: { name: 'global', hint: 'Trouve toutes les correspondances, pas seulement la première.' },
      i: { name: 'sans casse', hint: 'A et a sont la même lettre.' },
      m: { name: 'multiligne', hint: '^ et $ valent au début et à la fin de chaque ligne.' },
      s: { name: 'point total', hint: 'Le point prend aussi les sauts de ligne.' },
      u: {
        name: 'unicode',
        hint: 'Lit des caractères entiers\u00a0: emoji, \\u{…} et \\p{…}.',
      },
      v: {
        name: 'ensembles',
        hint: 'Unicode, plus les ensembles dans les classes\u00a0: [\\p{L}--[a-z]].',
      },
      y: { name: 'collant', hint: 'Chaque correspondance part là où la précédente s’arrête.' },
      d: { name: 'positions', hint: 'Donne où chaque groupe commence et finit.' },
    },
    library: 'Bibliothèque',
    escape: 'Échapper un texte',
    clear: 'Effacer',
    copyPattern: 'Copier en littéral',
    problems: {
      'bad-flags': 'Ces drapeaux ne sont pas valides.',
      'unicode-flags': 'Les drapeaux u et v ne vont pas ensemble.',
      'unterminated-group': 'Un groupe s’ouvre avec ( mais ne se ferme jamais avec ).',
      'unmatched-paren':
        'Une ) ferme un groupe jamais ouvert. Écris \\) pour le caractère lui-même.',
      'nothing-to-repeat':
        'Un quantificateur (*, +, ?, {…}) n’a rien à répéter devant lui. Écris \\* ou \\+ pour le caractère lui-même.',
      'unterminated-class': 'Une classe s’ouvre avec [ mais ne se ferme jamais avec ].',
      'class-range-order':
        'Une plage de classe va à l’envers, comme [z-a]\u00a0: mets le plus petit caractère d’abord.',
      'quantifier-order': 'Dans {n,m}, n ne doit pas dépasser m.',
      'incomplete-quantifier':
        'Un quantificateur {…} n’est pas fini. Avec u ou v, écris \\{ pour l’accolade elle-même.',
      'lone-bracket':
        'Avec u ou v, une accolade ou un crochet seul doit être échappé\u00a0: \\{, \\} ou \\].',
      'bad-group':
        'Ce groupe (?…) n’est aucun de ceux que JavaScript connaît\u00a0: (?:…), (?=…), (?!…), (?<=…), (?<!…), (?<nom>…) ou (?i:…).',
      'bad-group-name':
        'Un nom de groupe commence par une lettre, $ ou _, et ne contient que des lettres, des chiffres, $ et _.',
      'duplicate-group-name':
        'Deux groupes ont le même nom. Seuls des groupes de branches différentes (…|…) peuvent le partager.',
      'bad-reference': 'Une référence vise un groupe qui n’existe pas.',
      'bad-escape':
        'Un échappement avec \\ n’est pas valide ici. Avec u ou v, seuls ceux que JavaScript connaît sont permis.',
      'trailing-backslash':
        'Le motif finit par un \\ seul. Écris \\\\ pour une barre oblique inverse.',
      'bad-class':
        'Cette classe n’est pas valide avec le drapeau v\u00a0: échappe-y ( ) [ ] { } / - | et les signes doublés.',
      'too-large': 'Ce motif est trop grand.',
      syntax: 'Ce motif n’est pas valide.',
    },
    browserSays: (detail: string) => `Le navigateur dit\u00a0: ${detail}`,
    text: 'Texte à tester',
    textPlaceholder: 'Colle ou tape le texte où chercher…',
    count: (count: number) =>
      count === 0
        ? 'Aucune correspondance'
        : count === 1
          ? '1 correspondance'
          : `${String(count)} correspondances`,
    truncated: (count: number) =>
      `Plus de ${String(count)} correspondances\u00a0: seules celles-ci sont listées.`,
    firstOnly: 'Sans le drapeau g, seule la première correspondance compte.',
    addGlobal: 'Toutes les trouver (g)',
    running: 'Recherche…',
    failures: {
      timeout: (seconds: string) =>
        `Arrêtée après ${seconds}\u00a0s\u00a0: ce motif prend trop de temps sur ce texte, sans doute par un retour arrière catastrophique. Évite les quantificateurs imbriqués comme (a+)+, ou rends le motif plus strict.`,
      'too-large': 'Le texte remplacé serait trop long à afficher.',
      'worker-failed': 'La recherche n’a pas pu tourner dans ce navigateur. Recharge la page.',
    },
    results: 'Résultats',
    views: {
      matches: 'Correspondances',
      replace: 'Remplacer',
      split: 'Découper',
      list: 'Liste',
    },
    table: {
      number: 'n°',
      position: 'Position',
      match: 'Correspondance',
      groups: 'Groupes',
    },
    empty: 'vide',
    notTaken: 'non pris',
    group: (number: number, name: string | undefined) =>
      name === undefined ? `Groupe ${String(number)}` : `Groupe ${String(number)} (${name})`,
    tableLimit: (shown: number, total: number) =>
      `Les ${String(shown)} premières correspondances sur ${String(total)}.`,
    replacement: 'Remplacer par',
    replacementHint:
      '$1 est le groupe 1, $<nom> un groupe nommé, $& toute la correspondance, $$ un signe dollar.',
    replaced: 'Texte remplacé',
    parts: (count: number) => (count === 1 ? '1 morceau' : `${String(count)} morceaux`),
    partsLimit: (shown: number) => `Les ${String(shown)} premiers morceaux.`,
    splitGroups:
      'Comme avec String.split, les groupes capturés y vont aussi. Écris (?:…) pour un groupe qui ne doit pas y aller.',
    take: 'Prendre',
    wholeMatch: 'Toute la correspondance',
    unique: 'Sans doublons',
    items: (count: number) => (count === 1 ? '1 ligne' : `${String(count)} lignes`),
    copy: 'Copier',
    copied: 'Copié',
    copiedStatus: (what: string) => `${what}\u00a0: copié.`,
    listName: 'La liste',
    partsName: 'Les morceaux',
    noPattern: 'Tape un motif pour voir ce qu’il trouve.',
    explain: {
      title: 'Ce que dit le motif',
      literal: (text: string, single: boolean, ignoreCase: boolean) =>
        `${single ? 'le caractère' : 'le texte'} «\u00a0${text}\u00a0»${ignoreCase ? ', en majuscules ou minuscules' : ''}`,
      any: (dotAll: boolean) =>
        dotAll
          ? 'n’importe quel caractère, sauts de ligne compris'
          : 'n’importe quel caractère sauf un saut de ligne',
      start: (multiline: boolean) => (multiline ? 'le début d’une ligne' : 'le début du texte'),
      end: (multiline: boolean) => (multiline ? 'la fin d’une ligne' : 'la fin du texte'),
      wordBoundary: 'une limite de mot\u00a0: entre une lettre, un chiffre ou _ et autre chose',
      notWordBoundary: 'pas une limite de mot',
      classEscapes: {
        digit: 'un chiffre, de 0 à 9',
        'not-digit': 'n’importe quel caractère sauf un chiffre',
        word: 'une lettre, un chiffre ou un tiret bas (A–Z, a–z, 0–9, _)',
        'not-word': 'n’importe quel caractère sauf une lettre, un chiffre ou un tiret bas',
        space: 'un espace, une tabulation ou un saut de ligne',
        'not-space': 'n’importe quel caractère sauf un espace, une tabulation ou un saut de ligne',
      },
      specials: {
        newline: 'un saut de ligne',
        'carriage-return': 'un retour chariot',
        tab: 'une tabulation',
        'vertical-tab': 'une tabulation verticale',
        'form-feed': 'un saut de page',
        null: 'le caractère nul',
        backspace: 'un retour arrière',
        control: 'un caractère de contrôle',
      },
      codePoint: (char: string, code: string) => `le caractère «\u00a0${char}\u00a0» (${code})`,
      property: (property: string, negated: boolean) =>
        `${negated ? 'un caractère sans' : 'un caractère avec'} la propriété Unicode ${property}`,
      properties: {
        L: 'une lettre, de n’importe quel alphabet',
        Lu: 'une lettre majuscule',
        Ll: 'une lettre minuscule',
        N: 'un nombre, de n’importe quelle écriture',
        Nd: 'un chiffre décimal, de n’importe quelle écriture',
        P: 'un signe de ponctuation',
        S: 'un symbole',
        Emoji: 'un emoji',
      },
      notProperty: (what: string) => `tout sauf ${what}`,
      set: (negated: boolean) =>
        negated ? 'un caractère hors de cet ensemble' : 'un caractère de cet ensemble',
      among: (items: string, negated: boolean) =>
        negated
          ? `un caractère qui n’est aucun de ceux-ci\u00a0: ${items}`
          : `un caractère parmi\u00a0: ${items}`,
      emptyClass: (negated: boolean) =>
        negated
          ? 'n’importe quel caractère, sauts de ligne compris'
          : 'rien\u00a0: une classe vide ne correspond jamais',
      range: (from: string, to: string) => `«\u00a0${from}\u00a0» à «\u00a0${to}\u00a0»`,
      char: (char: string) => `«\u00a0${char}\u00a0»`,
      groups: {
        capture: 'garde ce qu’il trouve',
        'non-capture': 'un groupe qui ne garde rien',
        lookahead: 'seulement si suivi de ce qui est dessous, sans le prendre',
        'negative-lookahead': 'seulement si non suivi de ce qui est dessous',
        lookbehind: 'seulement si précédé de ce qui est dessous, sans le prendre',
        'negative-lookbehind': 'seulement si non précédé de ce qui est dessous',
        modifiers: 'un groupe avec ses propres drapeaux',
      },
      captureGroup: (number: number, name: string | undefined) =>
        `groupe ${String(number)}${name === undefined ? '' : `, nommé «\u00a0${name}\u00a0»`}\u00a0: garde ce qu’il trouve`,
      modifiers: (add: string, remove: string) =>
        `un groupe avec ${[add === '' ? '' : `les drapeaux ${add} activés`, remove === '' ? '' : `les drapeaux ${remove} désactivés`].filter(Boolean).join(' et ')}`,
      quantifier: (min: number, max: number | null, lazy: boolean) => {
        const times =
          max === 1 && min === 0
            ? 'facultatif'
            : max === null
              ? min === 0
                ? 'zéro fois ou plus'
                : min === 1
                  ? 'une fois ou plus'
                  : `au moins ${String(min)} fois`
              : min === max
                ? `exactement ${String(min)} fois`
                : `de ${String(min)} à ${String(max)} fois`;
        const greed = min === max ? '' : lazy ? ', le moins possible' : ', le plus possible';
        return `répète l’élément au-dessus\u00a0: ${times}${greed}`;
      },
      alternation: 'ou\u00a0: ce qui suit cette barre peut correspondre à la place',
      backreference: (target: string) => `le même texte que celui trouvé par ${target}`,
      groupNumber: (number: number) => `le groupe ${String(number)}`,
      groupName: (name: string) => `le groupe «\u00a0${name}\u00a0»`,
    },
    librarySearch: 'Motifs',
    entries: {
      email: {
        name: 'Adresse e-mail',
        description: 'Les adresses que l’on écrit, comme ada@example.com.',
      },
      url: {
        name: 'Adresse web',
        description: 'Les liens http et https, sans le point qui finit la phrase.',
      },
      ipv4: { name: 'Adresse IPv4', description: 'Quatre nombres de 0 à 255, comme 192.168.1.10.' },
      'iso-date': { name: 'Date ISO', description: 'Année, mois et jour, comme 2025-12-31.' },
      time: {
        name: 'Heure',
        description: 'Heures et minutes sur 24 heures, secondes si présentes.',
      },
      'hex-color': {
        name: 'Couleur hexadécimale',
        description: '#rgb, #rgba, #rrggbb ou #rrggbbaa.',
      },
      uuid: { name: 'UUID', description: 'Toute version, en majuscules ou minuscules.' },
      'fr-phone': {
        name: 'Téléphone français',
        description: '06 12 34 56 78 ou +33 1 23 45 67 89.',
      },
      'fr-postcode': { name: 'Code postal', description: 'Cinq chiffres, de 01000 à 98999.' },
      number: {
        name: 'Nombre',
        description: 'Entier ou décimal, avec un point ou une virgule, et un signe.',
      },
      slug: {
        name: 'Slug',
        description: 'Des mots en minuscules reliés par des tirets, un par ligne.',
      },
      semver: {
        name: 'Numéro de version',
        description: 'Versions sémantiques, comme 2.0.0-beta.1.',
      },
      'html-tag': {
        name: 'Balise HTML',
        description: 'Balises ouvrantes et fermantes\u00a0; le groupe 1 est le nom.',
      },
      'repeated-word': {
        name: 'Mot répété',
        description: 'Un mot écrit deux fois de suite, comme «\u00a0le le\u00a0».',
      },
      'edge-spaces': {
        name: 'Espaces en bout de ligne',
        description: 'Espaces et tabulations au début ou à la fin de chaque ligne.',
      },
      'strong-password': {
        name: 'Mot de passe solide',
        description:
          'Lignes de 12 caractères ou plus, avec une minuscule, une majuscule et un chiffre.',
      },
    },
    escapeText: 'Texte à échapper',
    escapePlaceholder: 'par ex. prix (EUR)\u00a0: 1.50',
    escapeHint:
      'Les caractères spéciaux reçoivent une barre oblique inverse\u00a0: le motif trouve ce texte tel quel.',
    escaped: 'Motif',
    useEscaped: 'Utiliser comme motif',
    help: {
      steps: [
        'Tape une expression régulière, et choisis ses drapeaux.',
        'Colle le texte à tester\u00a0: chaque correspondance s’allume pendant que tu tapes.',
        'Lis les groupes dans le tableau, puis remplace, découpe ou liste les correspondances.',
      ],
      tips: [
        'Le motif tourne exactement comme JavaScript le fait tourner, dans ton navigateur\u00a0: rien n’est envoyé.',
        'Un motif qui figerait la page est arrêté au bout de 2 secondes, et tu es prévenu.',
        'Les positions comptent en unités UTF-16, comme JavaScript\u00a0: un emoji compte pour 2.',
      ],
    },
  },
});
