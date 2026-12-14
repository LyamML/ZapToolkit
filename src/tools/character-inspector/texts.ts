import { defineMessages } from '../../app/i18n/translations';
import type { CharacterKind } from '../../engines/unicode/CharacterKinds';
import type { ScriptName } from '../../engines/unicode/ConfusableScanner';
import type { LineEnding, NormalForm } from '../../engines/unicode/TextCleaner';
import type { CharacterMode } from './CharactersSession';

/** The general categories of Unicode, which the table names in plain words. */
type CategoryCode =
  | 'Lu'
  | 'Ll'
  | 'Lt'
  | 'Lm'
  | 'Lo'
  | 'Mn'
  | 'Mc'
  | 'Me'
  | 'Nd'
  | 'Nl'
  | 'No'
  | 'Pc'
  | 'Pd'
  | 'Ps'
  | 'Pe'
  | 'Pi'
  | 'Pf'
  | 'Po'
  | 'Sm'
  | 'Sc'
  | 'Sk'
  | 'So'
  | 'Zs'
  | 'Zl'
  | 'Zp'
  | 'Cc'
  | 'Cf'
  | 'Co'
  | 'Cs'
  | 'Cn';

/** The names of the scripts, in English. */
const SCRIPTS_EN: Record<ScriptName, string> = {
  Latin: 'Latin',
  Cyrillic: 'Cyrillic',
  Greek: 'Greek',
  Armenian: 'Armenian',
  Hebrew: 'Hebrew',
  Arabic: 'Arabic',
  Devanagari: 'Devanagari',
  Bengali: 'Bengali',
  Thai: 'Thai',
  Georgian: 'Georgian',
  Hangul: 'Hangul',
  Hiragana: 'Hiragana',
  Katakana: 'Katakana',
  Han: 'Han',
  Bopomofo: 'Bopomofo',
  Other: 'Other',
};

/** The interface texts of the character inspector (D-042), English first. */
export const texts = defineMessages({
  en: {
    toolName: 'Character inspector',
    subtitle: 'See invisible characters, and what each character is.',
    modes: {
      legend: 'View',
      whitespace: 'Visible text',
      characters: 'Characters',
    } satisfies Record<CharacterMode | 'legend', string>,
    text: 'Text',
    textPlaceholder: 'Paste a text to look at what it holds…',
    clear: 'Clear',
    example: 'Try an example',
    exampleText:
      'Hello\u00a0world\u200b!\tA co\u200bpied line with a soft\u00adhyphen.\r\nPay at p\u0430ypal.com\u202f?',
    selectionNote: (count: string) => `Looking at the selected part only: ${count} characters.`,
    busy: 'Reading the text…',
    failed: {
      timeout: 'This text takes too long to read. Try a shorter part.',
      failed: 'This text could not be read. Try again, or a shorter part.',
    },
    lengths: {
      title: 'Lengths',
      graphemes: 'Characters',
      codePoints: 'Code points',
      utf16Units: 'UTF-16 units',
      utf8Bytes: 'UTF-8 bytes',
      graphemesHint: 'What a reader counts: “é” and “👍🏽” are one each.',
      codePointsHint: 'Unicode numbers: a letter and its accent can be two.',
      utf16UnitsHint: 'What JavaScript and Java count as the length.',
      utf8BytesHint: 'What the text weighs in a file or on the network.',
    },
    kinds: {
      title: 'Spaces, breaks and invisible characters',
      none: 'Nothing unusual: only visible characters, plain spaces and line breaks.',
      names: {
        space: 'Spaces',
        tab: 'Tabs',
        lf: 'Line feeds (LF)',
        cr: 'Carriage returns (CR)',
        crlf: 'CR + LF pairs (Windows)',
        'next-line': 'Next lines (NEL)',
        nbsp: 'No-break spaces',
        'narrow-nbsp': 'Narrow no-break spaces',
        'other-space': 'Other special spaces',
        'line-separator': 'Line separators',
        'paragraph-separator': 'Paragraph separators',
        'zero-width-space': 'Zero-width spaces',
        'zero-width-non-joiner': 'Zero-width non-joiners',
        'zero-width-joiner': 'Zero-width joiners',
        'word-joiner': 'Word joiners',
        'invisible-math': 'Invisible math operators',
        bom: 'Byte order marks (BOM)',
        'soft-hyphen': 'Soft hyphens',
        bidi: 'Text direction controls',
        'variation-selector': 'Variation selectors',
        tag: 'Tag characters',
        blank: 'Blank letters',
        format: 'Other format characters',
        control: 'Control characters',
      } satisfies Record<CharacterKind, string>,
    },
    visible: {
      title: 'Visible text',
      legend: '· is a space and → a tab; the other marks are named. Hover a mark for its name.',
      empty: 'Nothing to show yet.',
      page: (from: string, to: string, total: string) =>
        `Characters ${from} to ${to} of ${total} (UTF-16 units)`,
      region: 'The text, with its invisible characters shown',
    },
    pager: { previous: 'Previous', next: 'Next', nav: 'Pages' },
    table: {
      title: 'Characters',
      region: 'The characters of the text, one per row',
      empty: 'Nothing to list yet.',
      columns: {
        character: 'Character',
        codePoints: 'Code points',
        name: 'Name',
        category: 'Category',
        utf8: 'UTF-8',
        utf16: 'UTF-16',
      },
      noName: 'no name known',
      page: (from: string, to: string, total: string) => `Characters ${from} to ${to} of ${total}`,
      lookalike: (letter: string) => `Looks like the Latin letter “${letter}”`,
      categories: {
        Lu: 'Uppercase letter',
        Ll: 'Lowercase letter',
        Lt: 'Titlecase letter',
        Lm: 'Modifier letter',
        Lo: 'Other letter',
        Mn: 'Non-spacing mark',
        Mc: 'Spacing mark',
        Me: 'Enclosing mark',
        Nd: 'Decimal digit',
        Nl: 'Letter number',
        No: 'Other number',
        Pc: 'Connector punctuation',
        Pd: 'Dash',
        Ps: 'Opening bracket',
        Pe: 'Closing bracket',
        Pi: 'Opening quote',
        Pf: 'Closing quote',
        Po: 'Other punctuation',
        Sm: 'Math symbol',
        Sc: 'Currency symbol',
        Sk: 'Modifier symbol',
        So: 'Other symbol',
        Zs: 'Space',
        Zl: 'Line separator',
        Zp: 'Paragraph separator',
        Cc: 'Control',
        Cf: 'Format (invisible)',
        Co: 'Private use',
        Cs: 'Surrogate',
        Cn: 'Not assigned',
      } satisfies Record<CategoryCode, string>,
    },
    warnings: {
      title: 'Lookalike letters and mixed alphabets',
      none: 'No lookalike letter and no word mixing alphabets.',
      alphabets: (list: string) => `Alphabets: ${list}.`,
      lookalikes: (count: number) =>
        count === 1
          ? '1 letter passes for a Latin one.'
          : `${String(count)} letters pass for Latin ones.`,
      lookalike: (letter: string, hex: string, script: string, looksLike: string) =>
        `“${letter}” (${hex}) is ${script} and looks like the Latin “${looksLike}”.`,
      mixed: (count: number) =>
        count === 1 ? '1 word mixes alphabets.' : `${String(count)} words mix alphabets.`,
      mixedWord: (word: string, scripts: string) => `“${word}” mixes ${scripts}.`,
      more: (shown: number, total: number) => `The first ${String(shown)} of ${String(total)}.`,
      scripts: SCRIPTS_EN,
      scriptsWith: SCRIPTS_EN,
      and: ' and ',
    },
    cleanup: {
      title: 'Clean up',
      removeInvisible: 'Remove invisible characters',
      plainSpaces: 'Replace special spaces',
      normalise: 'Normalise',
      normaliseForm: 'Normal form',
      forms: {
        NFC: 'NFC (composed)',
        NFD: 'NFD (decomposed)',
        NFKC: 'NFKC (compatible)',
        NFKD: 'NFKD (compatible, decomposed)',
      } satisfies Record<NormalForm, string>,
      lineEndings: 'Line endings',
      lineEnding: 'Line ending',
      endings: {
        lf: 'LF (Linux, Mac)',
        crlf: 'CRLF (Windows)',
        cr: 'CR (old Mac)',
      } satisfies Record<LineEnding, string>,
      apply: 'Apply',
      undo: 'Undo',
      copy: 'Copy the text',
      copied: 'Copied',
      copiedStatus: 'Text copied.',
      copyFailed: 'Copy failed. Select the text and copy it by hand.',
      scope: 'Applies to the whole text.',
      report: {
        'remove-invisible': (count: number) =>
          count === 1
            ? '1 invisible character removed.'
            : `${String(count)} invisible characters removed.`,
        'remove-invisible-none': 'No invisible character to remove.',
        'plain-spaces': (count: number) =>
          count === 1 ? '1 special space replaced.' : `${String(count)} special spaces replaced.`,
        'plain-spaces-none': 'No special space to replace.',
        normalise: (form: string) => `Text normalised to ${form}.`,
        'normalise-none': (form: string) => `Already in ${form}: nothing changed.`,
        'line-endings': (count: number, ending: string) =>
          count === 1
            ? `1 line break written as ${ending}.`
            : `${String(count)} line breaks written as ${ending}.`,
        'line-endings-none': (ending: string) => `Every line break already is ${ending}.`,
      },
      undone: 'Last cleaning undone.',
    },
    help: {
      steps: [
        'Paste a text: its invisible characters show as marks, and their count by kind.',
        'Select a part of the text to see only its figures and characters.',
        'Switch to Characters to see each one with its code point, bytes, category and name.',
        'Clean up what you found, then copy the text.',
      ],
      tips: [
        'A no-break space looks like a space but is not one: a search, a password or a code that expects a plain space fails on it.',
        'Zero-width characters are invisible but count in the length: they are a common reason why two identical texts differ.',
        'Removing invisible characters keeps the joiners that emoji and Persian or Indic scripts need, and never touches spaces or line breaks.',
        'A Cyrillic “а” and a Latin “a” look the same but are two characters: the tool flags such lookalikes in a Latin text.',
        'Your text stays in your browser: nothing is sent, nothing is kept.',
      ],
    },
  },
  fr: {
    toolName: 'Inspecteur de caractères',
    subtitle: 'Voir les caractères invisibles, et ce qu’est chaque caractère.',
    modes: {
      legend: 'Affichage',
      whitespace: 'Texte visible',
      characters: 'Caractères',
    },
    text: 'Texte',
    textPlaceholder: 'Colle un texte pour voir ce qu’il contient…',
    clear: 'Effacer',
    example: 'Essayer un exemple',
    exampleText:
      'Bonjour\u00a0le monde\u200b\u00a0!\tUne ligne co\u200bpiée avec un trait d’union\u00adconditionnel.\r\nPaie sur p\u0430ypal.com\u202f?',
    selectionNote: (count: string) =>
      `Seule la partie sélectionnée est examinée\u00a0: ${count} caractères.`,
    busy: 'Lecture du texte…',
    failed: {
      timeout: 'Ce texte est trop long à lire. Essaie une partie plus courte.',
      failed: 'Ce texte n’a pas pu être lu. Réessaie, ou essaie une partie plus courte.',
    },
    lengths: {
      title: 'Longueurs',
      graphemes: 'Caractères',
      codePoints: 'Points de code',
      utf16Units: 'Unités UTF-16',
      utf8Bytes: 'Octets UTF-8',
      graphemesHint:
        'Ce que compte un lecteur\u00a0: «\u00a0é\u00a0» et «\u00a0👍🏽\u00a0» en font un chacun.',
      codePointsHint: 'Les numéros Unicode\u00a0: une lettre et son accent peuvent en faire deux.',
      utf16UnitsHint: 'Ce que JavaScript et Java comptent comme longueur.',
      utf8BytesHint: 'Ce que pèse le texte dans un fichier ou sur le réseau.',
    },
    kinds: {
      title: 'Espaces, sauts et caractères invisibles',
      none: 'Rien d’inhabituel\u00a0: que des caractères visibles, des espaces simples et des sauts de ligne.',
      names: {
        space: 'Espaces',
        tab: 'Tabulations',
        lf: 'Sauts de ligne (LF)',
        cr: 'Retours chariot (CR)',
        crlf: 'Paires CR + LF (Windows)',
        'next-line': 'Lignes suivantes (NEL)',
        nbsp: 'Espaces insécables',
        'narrow-nbsp': 'Espaces fines insécables',
        'other-space': 'Autres espaces spéciales',
        'line-separator': 'Séparateurs de ligne',
        'paragraph-separator': 'Séparateurs de paragraphe',
        'zero-width-space': 'Espaces de largeur nulle',
        'zero-width-non-joiner': 'Antiliaisons de largeur nulle',
        'zero-width-joiner': 'Liaisons de largeur nulle',
        'word-joiner': 'Joints de mot (word joiner)',
        'invisible-math': 'Opérateurs mathématiques invisibles',
        bom: 'Marques d’ordre des octets (BOM)',
        'soft-hyphen': 'Traits d’union conditionnels',
        bidi: 'Contrôles du sens d’écriture',
        'variation-selector': 'Sélecteurs de variante',
        tag: 'Caractères d’étiquette',
        blank: 'Lettres blanches',
        format: 'Autres caractères de format',
        control: 'Caractères de contrôle',
      },
    },
    visible: {
      title: 'Texte visible',
      legend:
        '· est une espace et → une tabulation\u00a0; les autres marques sont nommées. Survole une marque pour voir son nom.',
      empty: 'Rien à montrer pour l’instant.',
      page: (from: string, to: string, total: string) =>
        `Caractères ${from} à ${to} sur ${total} (unités UTF-16)`,
      region: 'Le texte, avec ses caractères invisibles montrés',
    },
    pager: { previous: 'Précédent', next: 'Suivant', nav: 'Pages' },
    table: {
      title: 'Caractères',
      region: 'Les caractères du texte, un par ligne',
      empty: 'Rien à lister pour l’instant.',
      columns: {
        character: 'Caractère',
        codePoints: 'Points de code',
        name: 'Nom',
        category: 'Catégorie',
        utf8: 'UTF-8',
        utf16: 'UTF-16',
      },
      noName: 'aucun nom connu',
      page: (from: string, to: string, total: string) => `Caractères ${from} à ${to} sur ${total}`,
      lookalike: (letter: string) => `Ressemble à la lettre latine «\u00a0${letter}\u00a0»`,
      categories: {
        Lu: 'Lettre majuscule',
        Ll: 'Lettre minuscule',
        Lt: 'Lettre titre',
        Lm: 'Lettre modificatrice',
        Lo: 'Autre lettre',
        Mn: 'Signe non espaçant',
        Mc: 'Signe espaçant',
        Me: 'Signe englobant',
        Nd: 'Chiffre décimal',
        Nl: 'Nombre-lettre',
        No: 'Autre nombre',
        Pc: 'Ponctuation de liaison',
        Pd: 'Tiret',
        Ps: 'Parenthèse ouvrante',
        Pe: 'Parenthèse fermante',
        Pi: 'Guillemet ouvrant',
        Pf: 'Guillemet fermant',
        Po: 'Autre ponctuation',
        Sm: 'Symbole mathématique',
        Sc: 'Symbole monétaire',
        Sk: 'Symbole modificateur',
        So: 'Autre symbole',
        Zs: 'Espace',
        Zl: 'Séparateur de ligne',
        Zp: 'Séparateur de paragraphe',
        Cc: 'Contrôle',
        Cf: 'Format (invisible)',
        Co: 'Usage privé',
        Cs: 'Substitut',
        Cn: 'Non attribué',
      },
    },
    warnings: {
      title: 'Lettres sosies et alphabets mélangés',
      none: 'Aucune lettre sosie et aucun mot qui mélange des alphabets.',
      alphabets: (list: string) => `Alphabets\u00a0: ${list}.`,
      lookalikes: (count: number) =>
        count === 1
          ? '1 lettre se fait passer pour une lettre latine.'
          : `${String(count)} lettres se font passer pour des lettres latines.`,
      lookalike: (letter: string, hex: string, script: string, looksLike: string) =>
        `«\u00a0${letter}\u00a0» (${hex}) est ${script} et ressemble au «\u00a0${looksLike}\u00a0» latin.`,
      mixed: (count: number) =>
        count === 1
          ? '1 mot mélange des alphabets.'
          : `${String(count)} mots mélangent des alphabets.`,
      mixedWord: (word: string, scripts: string) => `«\u00a0${word}\u00a0» mélange ${scripts}.`,
      more: (shown: number, total: number) => `Les ${String(shown)} premiers sur ${String(total)}.`,
      scripts: {
        Latin: 'latin',
        Cyrillic: 'cyrillique',
        Greek: 'grec',
        Armenian: 'arménien',
        Hebrew: 'hébreu',
        Arabic: 'arabe',
        Devanagari: 'dévanagari',
        Bengali: 'bengali',
        Thai: 'thaï',
        Georgian: 'géorgien',
        Hangul: 'hangul',
        Hiragana: 'hiragana',
        Katakana: 'katakana',
        Han: 'han',
        Bopomofo: 'bopomofo',
        Other: 'autre',
      },
      scriptsWith: {
        Latin: 'du latin',
        Cyrillic: 'du cyrillique',
        Greek: 'du grec',
        Armenian: 'de l’arménien',
        Hebrew: 'de l’hébreu',
        Arabic: 'de l’arabe',
        Devanagari: 'du dévanagari',
        Bengali: 'du bengali',
        Thai: 'du thaï',
        Georgian: 'du géorgien',
        Hangul: 'du hangul',
        Hiragana: 'du hiragana',
        Katakana: 'du katakana',
        Han: 'du han',
        Bopomofo: 'du bopomofo',
        Other: 'd’un autre alphabet',
      },
      and: ' et ',
    },
    cleanup: {
      title: 'Nettoyer',
      removeInvisible: 'Retirer les caractères invisibles',
      plainSpaces: 'Remplacer les espaces spéciales',
      normalise: 'Normaliser',
      normaliseForm: 'Forme normale',
      forms: {
        NFC: 'NFC (composée)',
        NFD: 'NFD (décomposée)',
        NFKC: 'NFKC (de compatibilité)',
        NFKD: 'NFKD (de compatibilité, décomposée)',
      },
      lineEndings: 'Fins de ligne',
      lineEnding: 'Fin de ligne',
      endings: {
        lf: 'LF (Linux, Mac)',
        crlf: 'CRLF (Windows)',
        cr: 'CR (ancien Mac)',
      },
      apply: 'Appliquer',
      undo: 'Annuler',
      copy: 'Copier le texte',
      copied: 'Copié',
      copiedStatus: 'Texte copié.',
      copyFailed: 'La copie a échoué. Sélectionne le texte et copie-le à la main.',
      scope: 'S’applique à tout le texte.',
      report: {
        'remove-invisible': (count: number) =>
          count === 1
            ? '1 caractère invisible retiré.'
            : `${String(count)} caractères invisibles retirés.`,
        'remove-invisible-none': 'Aucun caractère invisible à retirer.',
        'plain-spaces': (count: number) =>
          count === 1
            ? '1 espace spéciale remplacée.'
            : `${String(count)} espaces spéciales remplacées.`,
        'plain-spaces-none': 'Aucune espace spéciale à remplacer.',
        normalise: (form: string) => `Texte normalisé en ${form}.`,
        'normalise-none': (form: string) => `Déjà en ${form}\u00a0: rien n’a changé.`,
        'line-endings': (count: number, ending: string) =>
          count === 1
            ? `1 saut de ligne écrit en ${ending}.`
            : `${String(count)} sauts de ligne écrits en ${ending}.`,
        'line-endings-none': (ending: string) => `Tous les sauts de ligne sont déjà en ${ending}.`,
      },
      undone: 'Dernier nettoyage annulé.',
    },
    help: {
      steps: [
        'Colle un texte\u00a0: ses caractères invisibles s’affichent en marques, avec leur nombre par sorte.',
        'Sélectionne une partie du texte pour n’en voir que les chiffres et les caractères.',
        'Passe sur Caractères pour voir chacun avec son point de code, ses octets, sa catégorie et son nom.',
        'Nettoie ce que tu as trouvé, puis copie le texte.',
      ],
      tips: [
        'Une espace insécable ressemble à une espace sans en être une\u00a0: une recherche, un mot de passe ou un code qui attend une espace simple échoue dessus.',
        'Les caractères de largeur nulle sont invisibles mais comptent dans la longueur\u00a0: c’est une cause fréquente de deux textes identiques qui diffèrent.',
        'Retirer les caractères invisibles garde les liaisons dont ont besoin les emojis, le persan ou les écritures indiennes, et ne touche jamais aux espaces ni aux sauts de ligne.',
        'Un «\u00a0а\u00a0» cyrillique et un «\u00a0a\u00a0» latin se ressemblent mais sont deux caractères\u00a0: l’outil repère ces sosies dans un texte latin.',
        'Ton texte reste dans ton navigateur\u00a0: rien n’est envoyé, rien n’est gardé.',
      ],
    },
  },
});
