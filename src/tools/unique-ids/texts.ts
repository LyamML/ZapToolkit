import { defineMessages } from '../../app/i18n/translations';
import type { NanoIdAlphabetName } from '../../engines/ids/NanoId';
import type { IdKind } from './UniqueIdsSession';

/** The interface texts of the unique ID tool (D-042), English first. */
export const texts = defineMessages({
  en: {
    toolName: 'Unique IDs',
    subtitle: 'UUID, ULID and Nano ID, one or a thousand.',
    kind: {
      legend: 'Kind of ID',
      'uuid-v4': 'UUID v4',
      'uuid-v7': 'UUID v7',
      ulid: 'ULID',
      nanoid: 'Nano ID',
    } satisfies Record<IdKind | 'legend', string>,
    /** Shorter names, so the four segments fit on a phone. */
    kindShort: { 'uuid-v4': 'v4', 'uuid-v7': 'v7', ulid: 'ULID', nanoid: 'Nano' } satisfies Record<
      IdKind,
      string
    >,
    kindNote: {
      'uuid-v4': 'Entirely random: the most common UUID.',
      'uuid-v7': 'Starts with the time: sorts in the order made, good as a database key.',
      ulid: 'Starts with the time, in 26 characters that sort as text.',
      nanoid: 'Short and URL-safe, with the length and the characters you choose.',
    } satisfies Record<IdKind, string>,
    value: 'ID drawn',
    copy: 'Copy',
    copied: 'Copied',
    copiedStatus: 'Copied to the clipboard.',
    newOne: 'New',
    bits: (bits: string) => `${bits} random bits`,
    safeCount: (count: string, perMs: boolean) =>
      perMs
        ? `about ${count} IDs in the same millisecond before a 1 in 100 chance of a duplicate`
        : `about ${count} IDs before a 1 in 100 chance of a duplicate`,
    timeInside: (time: string) => `Time inside: ${time}`,
    announce: (count: number) => (count > 1 ? `${String(count)} new IDs.` : 'New ID.'),
    errors: {
      'no-crypto': 'This browser cannot draw random numbers safely. Update it.',
    },
    copyFailed: 'Copy failed. Select the text and copy it by hand.',
    copyField: 'IDs to copy',
    settings: 'Settings',
    format: 'Format',
    uppercase: 'Capitals',
    hyphens: 'Hyphens',
    braces: 'Braces { }',
    lowercase: 'Lowercase',
    length: 'Length',
    alphabet: 'Characters',
    alphabets: {
      'url-safe': 'A–Z a–z 0–9 _ - (Nano ID)',
      alphanumeric: 'A–Z a–z 0–9',
      lowercase: 'a–z 0–9',
      hex: '0–9 a–f (hexadecimal)',
      numbers: '0–9',
      'no-lookalikes': 'No look-alikes (no 0 O 1 l I…)',
      custom: 'My own characters',
    } satisfies Record<NanoIdAlphabetName, string>,
    customField: 'Characters used',
    customHint: 'Each character counts once; spaces are left out.',
    customPlaceholder: 'e.g. 0123456789ABCDEF',
    alphabetTooSmall: 'At least two different characters are needed.',
    alphabetSize: (size: number) => `${String(size)} characters`,
    count: 'How many',
    countHint: 'Up to 1,000 at once.',
    range: (min: number, max: number) => `Between ${String(min)} and ${String(max)}.`,
    listTitle: (count: number) => `The next ${String(count)}`,
    copyAll: (count: number) => `Copy all (${String(count)})`,
    save: 'Save .txt',
    fileName: 'unique-ids.txt',
    copyNth: (n: number) => `Copy number ${String(n)}`,
    copiedNth: (n: number) => `Number ${String(n)} copied.`,
    allCopied: 'All copied, one per line.',
    help: {
      steps: [
        'Choose the kind of ID: UUID v4, UUID v7, ULID or Nano ID.',
        'Set the format and how many: each change draws new IDs.',
        'Copy one, copy them all, or save them as a text file.',
      ],
      tips: [
        'Every ID is drawn in your browser with Web Crypto: nothing is sent anywhere.',
        'UUID v7 and ULID start with the time: IDs made here always sort in the order they were made.',
        'The time inside a UUID v7 or a ULID can be read by anyone: use v4 or Nano ID when it should not show.',
      ],
    },
  },
  fr: {
    toolName: 'Identifiants uniques',
    subtitle: 'UUID, ULID et Nano ID, un ou mille.',
    kind: {
      legend: 'Type d’identifiant',
      'uuid-v4': 'UUID v4',
      'uuid-v7': 'UUID v7',
      ulid: 'ULID',
      nanoid: 'Nano ID',
    },
    kindShort: { 'uuid-v4': 'v4', 'uuid-v7': 'v7', ulid: 'ULID', nanoid: 'Nano' },
    kindNote: {
      'uuid-v4': 'Entièrement aléatoire\u00a0: l’UUID le plus courant.',
      'uuid-v7':
        'Commence par l’heure\u00a0: se trie dans l’ordre de création, idéal comme clé de base de données.',
      ulid: 'Commence par l’heure, en 26 caractères qui se trient comme du texte.',
      nanoid: 'Court et sans risque dans une URL, de la longueur et avec les caractères choisis.',
    },
    value: 'Identifiant tiré',
    copy: 'Copier',
    copied: 'Copié',
    copiedStatus: 'Copié dans le presse-papiers.',
    newOne: 'Nouveau',
    bits: (bits: string) => `${bits} bits aléatoires`,
    safeCount: (count: string, perMs: boolean) =>
      perMs
        ? `environ ${count} identifiants dans la même milliseconde avant 1 risque sur 100 de doublon`
        : `environ ${count} identifiants avant 1 risque sur 100 de doublon`,
    timeInside: (time: string) => `Heure contenue\u00a0: ${time}`,
    announce: (count: number) =>
      count > 1 ? `${String(count)} nouveaux identifiants.` : 'Nouvel identifiant.',
    errors: {
      'no-crypto':
        'Ce navigateur ne sait pas tirer de nombres au hasard de façon sûre. Mets-le à jour.',
    },
    copyFailed: 'Copie impossible. Sélectionne le texte et copie-le à la main.',
    copyField: 'Identifiants à copier',
    settings: 'Réglages',
    format: 'Format',
    uppercase: 'Majuscules',
    hyphens: 'Tirets',
    braces: 'Accolades { }',
    lowercase: 'Minuscules',
    length: 'Longueur',
    alphabet: 'Caractères',
    alphabets: {
      'url-safe': 'A–Z a–z 0–9 _ - (Nano ID)',
      alphanumeric: 'A–Z a–z 0–9',
      lowercase: 'a–z 0–9',
      hex: '0–9 a–f (hexadécimal)',
      numbers: '0–9',
      'no-lookalikes': 'Sans caractères ambigus (ni 0 O 1 l I…)',
      custom: 'Mes propres caractères',
    },
    customField: 'Caractères utilisés',
    customHint: 'Chaque caractère compte une fois\u00a0; les espaces sont ignorés.',
    customPlaceholder: 'ex. 0123456789ABCDEF',
    alphabetTooSmall: 'Il faut au moins deux caractères différents.',
    alphabetSize: (size: number) => `${String(size)} caractères`,
    count: 'Combien',
    countHint: 'Jusqu’à 1\u202f000 d’un coup.',
    range: (min: number, max: number) => `Entre ${String(min)} et ${String(max)}.`,
    listTitle: (count: number) => `Les ${String(count)} suivants`,
    copyAll: (count: number) => `Tout copier (${String(count)})`,
    save: 'Enregistrer en .txt',
    fileName: 'identifiants-uniques.txt',
    copyNth: (n: number) => `Copier le ${String(n)}`,
    copiedNth: (n: number) => `Le ${String(n)} est copié.`,
    allCopied: 'Tout est copié, un par ligne.',
    help: {
      steps: [
        'Choisis le type d’identifiant\u00a0: UUID v4, UUID v7, ULID ou Nano ID.',
        'Règle le format et le nombre\u00a0: chaque changement en tire de nouveaux.',
        'Copie-en un, copie-les tous, ou enregistre-les dans un fichier texte.',
      ],
      tips: [
        'Chaque identifiant est tiré dans ton navigateur avec Web Crypto\u00a0: rien n’est envoyé.',
        'UUID v7 et ULID commencent par l’heure\u00a0: ceux créés ici se trient toujours dans l’ordre de création.',
        'L’heure contenue dans un UUID v7 ou un ULID se lit par tous\u00a0: préfère v4 ou Nano ID quand elle ne doit pas se voir.',
      ],
    },
  },
});
