import { defineMessages } from '../../app/i18n/translations';
import type { HashFormat } from '../../engines/hash/HashFormat';
import type { HashMode, HashWork } from './HashesSession';

type Failure = Extract<HashWork, { status: 'failed' }>['reason'];

/** The interface texts of the hashes tool (D-042), English first. */
export const texts = defineMessages({
  en: {
    toolName: 'Hashes',
    subtitle: 'The fingerprint of a text or a file.',
    modes: { legend: 'Hash', text: 'A text', file: 'A file' } satisfies Record<
      HashMode | 'legend',
      string
    >,
    text: 'Text',
    textPlaceholder: 'Type or paste a text…',
    textBytes: (size: string) => `${size} in UTF-8`,
    dropText: 'Drop a file here, or paste it.',
    dropHint: 'Of any kind and any size up to 2 GB. It is read here, never sent.',
    chooseFile: 'Choose a file',
    otherFile: 'Another file',
    reading: (share: string) => `Reading… ${share}`,
    clear: 'Clear',
    key: 'HMAC key',
    keyHint: 'With a key, each hash becomes its HMAC: the signature of webhooks and APIs.',
    keyPlaceholder: 'Optional',
    format: 'Written as',
    formats: { hex: 'hex', 'hex-upper': 'HEX', base64: 'Base64' } satisfies Record<
      HashFormat,
      string
    >,
    results: 'Hashes',
    bits: (bits: number) => `${String(bits)} bits`,
    weak: 'Not for security',
    weakHint: 'Two inputs with the same hash can be made on purpose: fine against accidents only.',
    copy: 'Copy',
    copied: 'Copied',
    copySri: 'SRI',
    copiedStatus: (name: string) => `${name} copied.`,
    expected: 'Compare with',
    expectedPlaceholder: 'The hash given by the site, or a sha256sum line',
    compare: {
      match: (name: string) => `Same as the ${name}: the input is the expected one.`,
      none: 'Matches none of these hashes: the input is not the expected one.',
      sized: (names: string) => `Matches none of these hashes. By its size, it is a ${names}.`,
      unreadable: 'Not a hash: paste it in hex or Base64.',
    },
    failed: {
      'too-large': 'This file is over 2 GB: too large to be hashed in a browser.',
      'no-crypto':
        'This browser does not compute SHA here (an old browser, or a page not in HTTPS).',
      unreadable: 'This file cannot be read: it may have been moved or deleted.',
    } satisfies Record<Exclude<Failure, 'aborted'>, string>,
    help: {
      steps: [
        'Type a text, or choose a file: every hash shows at once.',
        'Paste the hash a site gives to check that the file is the right one.',
        'Add a key to get HMACs instead, as webhooks sign their messages.',
      ],
      tips: [
        'Texts are hashed in UTF-8, exactly as typed: a space or a line break at the end changes everything.',
        'Use SHA-256 or above for anything that matters; MD5, SHA-1 and CRC-32 only check for accidents.',
        'Nothing you type or choose leaves your browser, and nothing is kept.',
      ],
    },
  },
  fr: {
    toolName: 'Empreintes',
    subtitle: 'L’empreinte d’un texte ou d’un fichier.',
    modes: { legend: 'Empreinte de', text: 'Un texte', file: 'Un fichier' },
    text: 'Texte',
    textPlaceholder: 'Tape ou colle un texte…',
    textBytes: (size: string) => `${size} en UTF-8`,
    dropText: 'Dépose un fichier ici, ou colle-le.',
    dropHint: 'De tout type et jusqu’à 2\u00a0Go. Il est lu ici, jamais envoyé.',
    chooseFile: 'Choisir un fichier',
    otherFile: 'Un autre fichier',
    reading: (share: string) => `Lecture… ${share}`,
    clear: 'Effacer',
    key: 'Clé HMAC',
    keyHint:
      'Avec une clé, chaque empreinte devient son HMAC\u00a0: la signature des webhooks et des API.',
    keyPlaceholder: 'Facultative',
    format: 'Écrites en',
    formats: { hex: 'hexa', 'hex-upper': 'HEXA', base64: 'Base64' },
    results: 'Empreintes',
    bits: (bits: number) => `${String(bits)}\u00a0bits`,
    weak: 'Pas pour la sécurité',
    weakHint:
      'On peut fabriquer exprès deux entrées de même empreinte\u00a0: utile contre les accidents seulement.',
    copy: 'Copier',
    copied: 'Copié',
    copySri: 'SRI',
    copiedStatus: (name: string) => `${name} copié.`,
    expected: 'Comparer avec',
    expectedPlaceholder: 'L’empreinte donnée par le site, ou une ligne sha256sum',
    compare: {
      match: (name: string) => `Identique au ${name}\u00a0: l’entrée est bien celle attendue.`,
      none: 'Ne correspond à aucune de ces empreintes\u00a0: l’entrée n’est pas celle attendue.',
      sized: (names: string) =>
        `Ne correspond à aucune de ces empreintes. Par sa taille, c’est un ${names}.`,
      unreadable: 'Ce n’est pas une empreinte\u00a0: colle-la en hexa ou en Base64.',
    },
    failed: {
      'too-large': 'Ce fichier dépasse 2\u00a0Go\u00a0: trop gros pour un navigateur.',
      'no-crypto':
        'Ce navigateur ne calcule pas les SHA ici (navigateur ancien, ou page hors HTTPS).',
      unreadable: 'Ce fichier ne se lit pas\u00a0: il a peut-être été déplacé ou supprimé.',
    },
    help: {
      steps: [
        'Tape un texte, ou choisis un fichier\u00a0: toutes les empreintes s’affichent.',
        'Colle l’empreinte donnée par un site pour vérifier que c’est le bon fichier.',
        'Ajoute une clé pour obtenir des HMAC, comme les webhooks signent leurs messages.',
      ],
      tips: [
        'Les textes sont pris en UTF-8, tels quels\u00a0: une espace ou un retour à la ligne final change tout.',
        'Prends SHA-256 ou plus dès que c’est important\u00a0; MD5, SHA-1 et CRC-32 ne repèrent que les accidents.',
        'Rien de ce que tu tapes ou choisis ne quitte ton navigateur, et rien n’est gardé.',
      ],
    },
  },
});
