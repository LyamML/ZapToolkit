import { defineMessages } from '../../app/i18n/translations';
import type { CodecGroup, CodecId, Separator, UrlMode } from '../../engines/encoding/EncodingTypes';
import type { FileKind } from '../../engines/encoding/FileSignature';

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

/** A number written the local way: `1 234` in French, `1,234` in English. */
type Count = (count: number) => string;

const en = {
  toolName: 'Encoder ⇄ decoder',
  subtitle: 'Base64, hexadecimal, URL, HTML entities and other codings, both ways.',
  tabs: 'Input',
  tab: { text: 'Text', file: 'File' } satisfies Record<'text' | 'file', string>,
  format: 'Format',
  fileOnlyBase64: 'In the File tab, only Base64 is offered.',
  groups: {
    bytes: 'Bytes',
    characters: 'Characters',
    web: 'Web',
    letters: 'Letters',
  } satisfies Record<CodecGroup, string>,
  codecs: {
    base64: 'Base64',
    base32: 'Base32',
    hex: 'Hexadecimal',
    binary: 'Binary',
    octal: 'Octal',
    decimal: 'Decimal bytes',
    'code-points': 'Code points (U+)',
    escapes: '\\u escapes',
    url: 'URL',
    html: 'HTML entities',
    rot13: 'ROT13',
  } satisfies Record<CodecId, string>,
  /** Pane titles, where the list name is too long. */
  paneNames: { 'code-points': 'Code points' } as Partial<Record<CodecId, string>>,
  direction: 'Direction',
  encode: 'Encode',
  decode: 'Decode',
  swap: 'Swap',
  swapToDecode: 'Swap: decode the result',
  swapToEncode: 'Swap: encode the result',
  swapRot13: 'Swap: take the result back',
  urlSafe: 'URL-safe (base64url)',
  dataUri: 'Data URI',
  separator: 'Separator',
  separators: {
    space: 'Space',
    none: 'None',
    comma: 'Comma',
    line: 'Line',
  } satisfies Record<Separator, string>,
  upper: 'Uppercase',
  style: 'Style',
  mode: 'Mode',
  urlModes: {
    component: 'Component',
    uri: 'Whole address',
    form: 'Form (+)',
  } satisfies Record<UrlMode, string>,
  plusIsSpace: '+ = space',
  quotes: 'Quotes',
  nonAscii: 'Non-ASCII as &#x…;',
  copy: 'Copy',
  copied: 'Copied',
  save: 'Save',
  copyBare: 'Copy the bare Base64',
  saveFile: 'Save the file',
  saveAsFile: 'Save as a file',
  options: 'Settings',
  close: 'Close',
  input: 'Input',
  textPane: 'Text',
  filePane: 'File',
  pastedPane: 'Base64 or data URI',
  openText: 'Open a text file',
  chooseOther: 'Choose another file',
  clear: 'Clear',
  removeFile: 'Remove the file',
  lastValid: 'Last valid result',
  decodedFile: 'Decoded file',
  dropFile: 'Drop a file',
  chooseFile: 'Choose a file',
  tryExample: 'Try an example',
  card: { type: 'Type', size: 'Dimensions', weight: 'Size', name: 'Name' },
  unknownType: 'Unknown type',
  noPreview: 'No preview for this image.',
  previewAlt: 'Preview of the decoded image',
  previewOf: (name: string) => `Preview of ${name}`,
  noFixedSize: 'no fixed size',
  kinds: {
    png: 'PNG image',
    jpeg: 'JPEG image',
    gif: 'GIF image',
    webp: 'WebP image',
    avif: 'AVIF image',
    bmp: 'BMP image',
    ico: 'ICO icon',
    svg: 'SVG image',
    pdf: 'PDF document',
    zip: 'ZIP archive',
    gzip: 'GZIP archive',
    wav: 'WAV sound',
    mp3: 'MP3 sound',
    ogg: 'OGG sound',
  } satisfies Record<FileKind, string>,
  seeInInput: 'Show in the input',
  viewAsFile: 'View as a file',
  openInFileTab: 'Open in the File tab',
  invisibleMark: (code: string) => `Invisible character ${code}`,
  faults: {
    invalidChar: (char: string, position: number, codec: CodecId) =>
      `“${char}” at position ${String(position)} isn’t ${CHARACTER_OF_EN[codec]}.`,
    missingEnd: (group: number, codec: string) =>
      `Characters are missing at the end: ${codec} comes in groups of ${String(group)}.`,
    oddDigits: 'A digit is missing: hex comes in pairs.',
    byteTooLarge: (value: string, max: string, position: number) =>
      `${value} is more than ${max} (position ${String(position)}).`,
    beyondUnicode: (value: string) => `${value} is past the last Unicode character.`,
    loneHalf: (value: string) => `${value} alone isn’t a character.`,
    badEscape: (value: string, position: number) =>
      `“${value}” at position ${String(position)} isn’t a valid escape.`,
    outputTooLarge: 'The result would be over 50 MB.',
    textTooLarge: (size: string) => `This text weighs ${size}: Zap stops at 10 MB.`,
    fileTooLarge: (size: string) => `This file weighs ${size}: Zap stops at 20 MB.`,
  },
  notUtf8: (byte: number) =>
    `These bytes aren’t UTF-8 text (byte ${String(byte)}). Here they are in hexadecimal.`,
  notUtf8File: 'This file isn’t UTF-8 text.',
  timeout: 'The computation took too long.',
  workerFailed: 'The processing stopped on an unexpected error.',
  noWorker: 'Your browser cannot run this processing here.',
  notes: {
    invisible: (count: number) =>
      `Note: this text holds ${String(count)} invisible ${plural(count, 'character', 'characters')}.`,
    unknownEntity: (names: string, count: number, more: number) =>
      count === 1
        ? `Note: ${names} isn’t a known entity, kept as it is.`
        : `Note: ${names}${more > 0 ? ` and ${String(more)} more` : ''} aren’t known entities, kept as they are.`,
    dataUriNotBase64: 'This data URI isn’t in Base64.',
    declaredType: (declared: string, detected: string | undefined) =>
      detected === undefined
        ? `Labelled ${declared}, but the bytes are not of that type.`
        : `Labelled ${declared}, read as ${detected}.`,
    loneSurrogates: (count: number) =>
      `Note: ${String(count)} lone half ${plural(count, 'character was', 'characters were')} replaced by “\u{fffd}”.`,
  },
  list: (items: readonly string[]) =>
    items.length < 2
      ? items.join('')
      : `${items.slice(0, -1).join(', ')} and ${items.at(-1) ?? ''}`,
  status: {
    bytes: (count: number, n: Count) => `${n(count)} ${plural(count, 'byte', 'bytes')}`,
    chars: (count: number, n: Count) => `${n(count)} ${plural(count, 'character', 'characters')}`,
    points: (count: number, n: Count) =>
      `${n(count)} ${plural(count, 'code point', 'code points')}`,
    utf8: 'UTF-8 text',
    of: (what: 'base64' | 'uri'): string => (what === 'uri' ? 'of data URI' : 'of Base64'),
    unknown: 'unknown type',
    error: (position: number) => `Error at position ${String(position)}`,
  },
  help: {
    steps: [
      'Type or paste a text: the result follows each key, on the right.',
      'Choose a coding in Format, and Encode or Decode. Decode, or ⇄, takes the result back as the input; Ctrl Z in the input goes back.',
      'For an image or another file, open the File tab: you get its Base64 or data URI, or the file behind a Base64.',
    ],
    tips: [
      'Base64 isn’t encryption: anyone can decode it.',
      'Base64, Base32, hexadecimal, binary, octal and decimal bytes code the UTF-8 bytes of the text: “é” takes two bytes, “€” three.',
      'Code points and \\u escapes name each character; URL and HTML entities make a text safe in an address or a page; ROT13 shifts each letter by 13.',
      'A photo turned into a data URI keeps its metadata, GPS position included: clean it first with Optimise and convert images.',
    ],
  },
};

const CHARACTER_OF_EN: Readonly<Record<CodecId, string>> = {
  base64: 'a Base64 character',
  base32: 'a Base32 character',
  hex: 'a hex digit',
  binary: 'a binary digit',
  octal: 'an octal digit',
  decimal: 'a decimal digit',
  'code-points': 'a hex digit',
  escapes: 'part of an escape',
  url: 'part of a URL',
  html: 'part of an entity',
  rot13: 'a letter',
};

const CHARACTER_OF_FR: Readonly<Record<CodecId, string>> = {
  base64: 'il n’existe pas en Base64',
  base32: 'il n’existe pas en Base32',
  hex: 'ce n’est pas un chiffre hexadécimal',
  binary: 'ce n’est pas un chiffre binaire',
  octal: 'ce n’est pas un chiffre octal',
  decimal: 'ce n’est pas un chiffre',
  'code-points': 'ce n’est pas un chiffre hexadécimal',
  escapes: 'il ne va pas dans un échappement',
  url: 'il ne va pas dans une URL',
  html: 'il ne va pas dans une entité',
  rot13: 'ce n’est pas une lettre',
};

export type EncoderTexts = typeof en;

const fr: EncoderTexts = {
  toolName: 'Encodeur ⇄ décodeur',
  subtitle: 'Base64, hexadécimal, URL, entités HTML et autres codages, dans les deux sens.',
  tabs: 'Entrée',
  tab: { text: 'Texte', file: 'Fichier' },
  format: 'Format',
  fileOnlyBase64: 'En fichier, seul le Base64 est proposé.',
  groups: {
    bytes: 'Octets',
    characters: 'Caractères',
    web: 'Web',
    letters: 'Lettres',
  },
  codecs: {
    base64: 'Base64',
    base32: 'Base32',
    hex: 'Hexadécimal',
    binary: 'Binaire',
    octal: 'Octal',
    decimal: 'Octets décimaux',
    'code-points': 'Points de code (U+)',
    escapes: 'Échappements \\u',
    url: 'URL',
    html: 'Entités HTML',
    rot13: 'ROT13',
  },
  paneNames: { 'code-points': 'Points de code' },
  direction: 'Sens',
  encode: 'Encoder',
  decode: 'Décoder',
  swap: 'Inverser',
  swapToDecode: 'Inverser\u00a0: décoder le résultat',
  swapToEncode: 'Inverser\u00a0: encoder le résultat',
  swapRot13: 'Inverser\u00a0: reprendre le résultat',
  urlSafe: 'URL sûre (base64url)',
  dataUri: 'Data URI',
  separator: 'Séparateur',
  separators: {
    space: 'Espace',
    none: 'Aucun',
    comma: 'Virgule',
    line: 'Ligne',
  },
  upper: 'Majuscules',
  style: 'Style',
  mode: 'Mode',
  urlModes: {
    component: 'Composant',
    uri: 'Adresse entière',
    form: 'Formulaire (+)',
  },
  plusIsSpace: '+ = espace',
  quotes: 'Guillemets',
  nonAscii: 'Non-ASCII en &#x…;',
  copy: 'Copier',
  copied: 'Copié',
  save: 'Enregistrer',
  copyBare: 'Copier le Base64 nu',
  saveFile: 'Enregistrer le fichier',
  saveAsFile: 'Enregistrer en fichier',
  options: 'Réglages',
  close: 'Fermer',
  input: 'Entrée',
  textPane: 'Texte',
  filePane: 'Fichier',
  pastedPane: 'Base64 ou data URI',
  openText: 'Ouvrir un fichier texte',
  chooseOther: 'Choisir un autre fichier',
  clear: 'Effacer',
  removeFile: 'Retirer le fichier',
  lastValid: 'Dernier résultat valide',
  decodedFile: 'Fichier décodé',
  dropFile: 'Déposer un fichier',
  chooseFile: 'Choisir un fichier',
  tryExample: 'Essayer avec un exemple',
  card: { type: 'Type', size: 'Définition', weight: 'Taille', name: 'Nom' },
  unknownType: 'Type inconnu',
  noPreview: 'Aperçu impossible pour cette image.',
  previewAlt: 'Aperçu de l’image décodée',
  previewOf: (name) => `Aperçu de ${name}`,
  noFixedSize: 'sans taille fixe',
  kinds: {
    png: 'Image PNG',
    jpeg: 'Image JPEG',
    gif: 'Image GIF',
    webp: 'Image WebP',
    avif: 'Image AVIF',
    bmp: 'Image BMP',
    ico: 'Icône ICO',
    svg: 'Image SVG',
    pdf: 'Document PDF',
    zip: 'Archive ZIP',
    gzip: 'Archive GZIP',
    wav: 'Son WAV',
    mp3: 'Son MP3',
    ogg: 'Son OGG',
  },
  seeInInput: 'Voir dans l’entrée',
  viewAsFile: 'Voir en fichier',
  openInFileTab: 'Ouvrir dans l’onglet Fichier',
  invisibleMark: (code) => `Caractère invisible ${code}`,
  faults: {
    invalidChar: (char, position, codec) =>
      `Caractère «\u00a0${char}\u00a0» à la position ${String(position)}\u00a0: ${CHARACTER_OF_FR[codec]}.`,
    missingEnd: (group, codec) =>
      `Il manque des caractères à la fin\u00a0: un ${codec} se lit par groupes de ${String(group)}.`,
    oddDigits: 'Il manque un chiffre\u00a0: l’hexadécimal va par paires.',
    byteTooLarge: (value, max, position) =>
      `${value} dépasse ${max} (position ${String(position)}).`,
    beyondUnicode: (value) => `${value} dépasse le dernier caractère Unicode.`,
    loneHalf: (value) => `${value} seul ne forme pas de caractère.`,
    badEscape: (value, position) =>
      `«\u00a0${value}\u00a0» à la position ${String(position)} n’est pas un code valide.`,
    outputTooLarge: 'Le résultat dépasserait 50\u00a0Mo.',
    textTooLarge: (size) => `Ce texte pèse ${size}\u00a0: Zap s’arrête à 10\u00a0Mo.`,
    fileTooLarge: (size) => `Ce fichier pèse ${size}\u00a0: Zap s’arrête à 20\u00a0Mo.`,
  },
  notUtf8: (byte) =>
    `Ces octets ne forment pas un texte UTF-8 (octet ${String(byte)}). Les voici en hexadécimal.`,
  notUtf8File: 'Ce fichier n’est pas un texte UTF-8.',
  timeout: 'Le calcul a pris trop de temps.',
  workerFailed: 'Le traitement s’est arrêté sur une erreur inattendue.',
  noWorker: 'Ton navigateur ne sait pas lancer ce traitement ici.',
  notes: {
    invisible: (count) =>
      `À noter\u00a0: ce texte contient ${String(count)} ${plural(count, 'caractère invisible', 'caractères invisibles')}.`,
    unknownEntity: (names, count, more) =>
      count === 1
        ? `À noter\u00a0: ${names} n’est pas une entité connue, gardée telle quelle.`
        : `À noter\u00a0: ${names}${more > 0 ? ` et ${String(more)} autres` : ''} ne sont pas des entités connues, gardées telles quelles.`,
    dataUriNotBase64: 'Cette data URI n’est pas en Base64.',
    declaredType: (declared, detected) =>
      detected === undefined
        ? `Annoncé comme ${declared}, mais les octets ne sont pas de ce type.`
        : `Annoncé comme ${declared}, lu comme ${detected}.`,
    loneSurrogates: (count) =>
      `À noter\u00a0: ${plural(count, 'un demi-caractère isolé a été remplacé', `${String(count)} demi-caractères isolés ont été remplacés`)} par «\u00a0\u{fffd}\u00a0».`,
  },
  list: (items) =>
    items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} et ${items.at(-1) ?? ''}`,
  status: {
    bytes: (count, n) => `${n(count)} ${plural(count, 'octet', 'octets')}`,
    chars: (count, n) => `${n(count)} ${plural(count, 'caractère', 'caractères')}`,
    points: (count, n) => `${n(count)} ${plural(count, 'point de code', 'points de code')}`,
    utf8: 'texte UTF-8',
    of: (what) => (what === 'uri' ? 'de data URI' : 'de Base64'),
    unknown: 'type inconnu',
    error: (position) => `Erreur à la position ${String(position)}`,
  },
  help: {
    steps: [
      'Tape ou colle un texte\u00a0: le résultat suit chaque touche, à droite.',
      'Choisis un codage dans Format, puis Encoder ou Décoder. Décoder, ou ⇄, reprend le résultat comme entrée\u00a0; Ctrl Z dans l’entrée revient en arrière.',
      'Pour une image ou un autre fichier, passe dans l’onglet Fichier\u00a0: tu obtiens son Base64 ou sa data URI, ou le fichier caché derrière un Base64.',
    ],
    tips: [
      'Le Base64 n’est pas un chiffrement\u00a0: n’importe qui peut le décoder.',
      'Base64, Base32, hexadécimal, binaire, octal et octets décimaux codent les octets UTF-8 du texte\u00a0: «\u00a0é\u00a0» en prend deux, «\u00a0€\u00a0» trois.',
      'Les points de code et les échappements \\u nomment chaque caractère\u00a0; URL et entités HTML rendent un texte sûr dans une adresse ou une page\u00a0; ROT13 décale chaque lettre de 13.',
      'Une photo passée en data URI garde ses métadonnées, position GPS comprise\u00a0: nettoie-la d’abord avec Optimiser et convertir des images.',
    ],
  },
};

export const texts = defineMessages<EncoderTexts>({ en, fr });
