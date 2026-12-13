import { defineMessages } from '../../app/i18n/translations';
import type { CharKind } from '../../engines/random/CharacterSet';
import type { Separator } from '../../engines/random/PassphrasePolicy';
import type { StrengthLevel } from '../../engines/random/StrengthLevel';
import type { PasswordsMode } from './PasswordsSession';

/** The title of the list after the first value; the mode only matters in French. */
type BatchTitle = (count: number, mode: PasswordsMode) => string;

const nextTitle: BatchTitle = (count) => `The next ${String(count)}`;

/** The interface texts of the password tool (D-042), English first. */
export const texts = defineMessages({
  en: {
    toolName: 'Passwords',
    subtitle: 'A password, a passphrase or a PIN, picked at random.',
    mode: {
      legend: 'Type',
      password: 'Password',
      passphrase: 'Passphrase',
      pin: 'PIN',
    } satisfies Record<PasswordsMode | 'legend', string>,
    /** Shorter names, so the three segments fit on a phone (mock-up, screen 5). */
    modeShort: { password: 'Password', passphrase: 'Phrase', pin: 'PIN' } satisfies Record<
      PasswordsMode,
      string
    >,
    value: {
      password: 'Password drawn',
      passphrase: 'Passphrase drawn',
      pin: 'PIN drawn',
    } satisfies Record<PasswordsMode, string>,
    hidden: 'Hidden value',
    copy: 'Copy',
    copied: 'Copied',
    copiedStatus: 'Copied to the clipboard.',
    newOne: 'New',
    hide: 'Hide',
    show: 'Show',
    levels: {
      weak: 'Weak',
      fair: 'Fair',
      strong: 'Strong',
      'very-strong': 'Very strong',
    } satisfies Record<StrengthLevel, string>,
    bits: (bits: string) => `${bits} bits`,
    strength: 'Strength',
    bitsInfo: 'What do the bits mean?',
    bitsMeaning:
      'Each bit doubles the number of tries it takes to find the value. Steps of the ANSSI guide: 65, 85 and 100 bits.',
    pinCount: (count: string) => `${count} possible codes`,
    pinNote: 'A PIN holds because the device limits the tries.',
    announce: (mode: PasswordsMode, count: number, strength: string) => {
      const noun = {
        password: count > 1 ? `${String(count)} new passwords` : 'New password',
        passphrase: count > 1 ? `${String(count)} new passphrases` : 'New passphrase',
        pin: count > 1 ? `${String(count)} new PINs` : 'New PIN',
      }[mode];
      return strength === '' ? `${noun}.` : `${noun}. ${strength}.`;
    },
    loading: 'Loading the word list…',
    errors: {
      'no-crypto': 'This browser cannot draw random numbers safely. Update it.',
      'list-failed': 'The word list could not be loaded. Try again.',
      'retry-limit': 'No draw possible with these settings.',
    },
    retry: 'Try again',
    copyFailed: 'Copy failed. Select the text and copy it by hand.',
    copyField: 'Value to copy',
    settings: 'Settings',
    length: 'Length',
    characters: 'Characters',
    kinds: {
      lower: 'Lowercase',
      upper: 'Uppercase',
      digit: 'Digits',
      symbol: 'Symbols',
    } satisfies Record<CharKind, string>,
    lastKind: 'At least one kind of character is needed.',
    avoidAmbiguous: 'Avoid look-alike characters',
    count: 'How many',
    countHint: 'Up to 50 at once.',
    more: 'More settings',
    symbolsField: 'Symbols used',
    symbolsHint: 'Remove those a site refuses.',
    exclude: 'Never use',
    excludeHint: 'These characters will not come out.',
    excludePlaceholder: 'e.g. % &',
    kindEmpty: {
      lower: 'No lowercase letter left. Allow some or uncheck Lowercase.',
      upper: 'No uppercase letter left. Allow some or uncheck Uppercase.',
      digit: 'No digit left. Allow some or uncheck Digits.',
      symbol: 'No symbol left. Add some or uncheck Symbols.',
    } satisfies Record<CharKind, string>,
    range: (min: number, max: number) => `Between ${String(min)} and ${String(max)}.`,
    words: 'Words',
    language: 'Word language',
    languages: { en: 'English', fr: 'Français' },
    listInfo: (size: string, bitsPerWord: string, language: 'en' | 'fr') =>
      `${size} ${language === 'fr' ? 'French' : 'English'} words, ${bitsPerWord} bits per word.`,
    separator: 'Separator',
    separators: {
      '-': 'Hyphen',
      '.': 'Dot',
      _: 'Underscore',
      ' ': 'Space',
    } satisfies Record<Separator, string>,
    options: 'Options',
    capitalize: 'Capital letter on each word',
    addDigit: 'Add a digit',
    digits: 'Digits',
    avoidEasy: 'Avoid easy codes',
    easyExamples: (examples: readonly string[]) =>
      examples.length === 1
        ? `No ${examples[0] ?? ''}.`
        : `No ${examples.slice(0, -1).join(', ')} or ${examples.at(-1) ?? ''}.`,
    batchTitle: nextTitle,
    copyAll: (count: number) => `Copy all (${String(count)})`,
    copyNth: (n: number) => `Copy number ${String(n)}`,
    copiedNth: (n: number) => `Number ${String(n)} copied.`,
    allCopied: 'All copied, one per line.',
    help: {
      steps: [
        'Choose a password, a passphrase or a PIN.',
        'Set the length and the characters: each change draws a new value.',
        'Copy it, or draw another one.',
      ],
      tips: [
        'Each bit doubles the number of tries it takes to find the value.',
        'A 7-word passphrase is about as strong as a 14-character password, and easier to remember.',
        'The clipboard may keep a copy: Windows clipboard history, some phone keyboards.',
        'Word lists: EFF (CC BY 4.0), and Zap’s own French list made from Lexique 3.83 (CC BY-SA 4.0).',
      ],
    },
  },
  fr: {
    toolName: 'Mots de passe',
    subtitle: 'Mot de passe, phrase de passe ou code PIN, tiré au hasard.',
    mode: {
      legend: 'Type',
      password: 'Mot de passe',
      passphrase: 'Phrase de passe',
      pin: 'Code PIN',
    },
    modeShort: { password: 'Mot de passe', passphrase: 'Phrase', pin: 'PIN' },
    value: {
      password: 'Mot de passe tiré',
      passphrase: 'Phrase de passe tirée',
      pin: 'Code PIN tiré',
    },
    hidden: 'Valeur masquée',
    copy: 'Copier',
    copied: 'Copié',
    copiedStatus: 'Copié dans le presse-papiers.',
    newOne: 'Nouveau',
    hide: 'Masquer',
    show: 'Afficher',
    levels: {
      weak: 'Faible',
      fair: 'Moyen',
      strong: 'Fort',
      'very-strong': 'Très fort',
    },
    bits: (bits: string) => `${bits} bits`,
    strength: 'Force',
    bitsInfo: 'Que veulent dire les bits\u00a0?',
    bitsMeaning:
      'Chaque bit double le nombre d’essais qu’il faut pour trouver la valeur. Paliers du guide de l’ANSSI\u00a0: 65, 85 et 100 bits.',
    pinCount: (count: string) => `${count} codes possibles`,
    pinNote: 'Un code PIN tient parce que l’appareil limite les essais.',
    announce: (mode: PasswordsMode, count: number, strength: string) => {
      const noun = {
        password: count > 1 ? `${String(count)} nouveaux mots de passe` : 'Nouveau mot de passe',
        passphrase:
          count > 1 ? `${String(count)} nouvelles phrases de passe` : 'Nouvelle phrase de passe',
        pin: count > 1 ? `${String(count)} nouveaux codes PIN` : 'Nouveau code PIN',
      }[mode];
      return strength === '' ? `${noun}.` : `${noun}. ${strength}.`;
    },
    loading: 'Chargement de la liste…',
    errors: {
      'no-crypto':
        'Ce navigateur ne sait pas tirer de nombres au hasard de façon sûre. Mets-le à jour.',
      'list-failed': 'La liste de mots n’a pas pu être chargée. Réessaie.',
      'retry-limit': 'Tirage impossible avec ces réglages.',
    },
    retry: 'Réessayer',
    copyFailed: 'Copie impossible. Sélectionne le texte et copie-le à la main.',
    copyField: 'Valeur à copier',
    settings: 'Réglages',
    length: 'Longueur',
    characters: 'Caractères',
    kinds: {
      lower: 'Minuscules',
      upper: 'Majuscules',
      digit: 'Chiffres',
      symbol: 'Symboles',
    },
    lastKind: 'Il faut au moins un type de caractères.',
    avoidAmbiguous: 'Éviter les caractères ambigus',
    count: 'Combien',
    countHint: 'Jusqu’à 50 d’un coup.',
    more: 'Plus de réglages',
    symbolsField: 'Symboles utilisés',
    symbolsHint: 'Retire ceux qu’un site refuse.',
    exclude: 'Ne jamais utiliser',
    excludeHint: 'Ces caractères ne sortiront pas.',
    excludePlaceholder: 'ex. % &',
    kindEmpty: {
      lower: 'Il ne reste aucune minuscule. Autorises-en ou décoche Minuscules.',
      upper: 'Il ne reste aucune majuscule. Autorises-en ou décoche Majuscules.',
      digit: 'Il ne reste aucun chiffre. Autorises-en ou décoche Chiffres.',
      symbol: 'Il ne reste aucun symbole. Ajoute-en ou décoche Symboles.',
    },
    range: (min: number, max: number) => `Entre ${String(min)} et ${String(max)}.`,
    words: 'Mots',
    language: 'Langue des mots',
    languages: { en: 'English', fr: 'Français' },
    listInfo: (size: string, bitsPerWord: string, language: 'en' | 'fr') =>
      `${size} mots ${language === 'fr' ? 'français' : 'anglais'}, ${bitsPerWord} bits par mot.`,
    separator: 'Séparateur',
    separators: {
      '-': 'Tiret',
      '.': 'Point',
      _: 'Tiret bas',
      ' ': 'Espace',
    },
    options: 'Options',
    capitalize: 'Majuscule à chaque mot',
    addDigit: 'Ajouter un chiffre',
    digits: 'Chiffres',
    avoidEasy: 'Éviter les codes faciles',
    easyExamples: (examples: readonly string[]) =>
      examples.length === 1
        ? `Pas de ${examples[0] ?? ''}.`
        : `Pas de ${examples.slice(0, -1).join(', ')} ni ${examples.at(-1) ?? ''}.`,
    // « une phrase » is feminine: « les 7 suivantes ».
    batchTitle: (count: number, mode: PasswordsMode) =>
      `Les ${String(count)} ${mode === 'passphrase' ? 'suivantes' : 'suivants'}`,
    copyAll: (count: number) => `Tout copier (${String(count)})`,
    copyNth: (n: number) => `Copier le ${String(n)}`,
    copiedNth: (n: number) => `Le ${String(n)} est copié.`,
    allCopied: 'Tout est copié, un par ligne.',
    help: {
      steps: [
        'Choisis un mot de passe, une phrase de passe ou un code PIN.',
        'Règle la longueur et les caractères\u00a0: chaque changement en tire un nouveau.',
        'Copie-le, ou tires-en un autre.',
      ],
      tips: [
        'Chaque bit double le nombre d’essais qu’il faut pour trouver la valeur.',
        'Une phrase de passe de 7 mots est à peu près aussi forte qu’un mot de passe de 14 caractères, et plus facile à retenir.',
        'Le presse-papiers peut garder une copie\u00a0: historique de Windows, certains claviers de téléphone.',
        'Listes de mots\u00a0: EFF (CC BY 4.0), et liste française de Zap tirée de Lexique 3.83 (CC BY-SA 4.0).',
      ],
    },
  },
});
