import { defineMessages } from '../../app/i18n/translations';
import type { FormatOptions } from '../../engines/number-bases/RadixFormatter';
import type { ParseError } from '../../engines/number-bases/RadixParser';
import type { FieldId } from './NumberBasesSession';

/** The interface texts of the number base tool (D-042), English first. */
export const texts = defineMessages({
  en: {
    toolName: 'Number bases',
    subtitle: 'Whole numbers in binary, octal, decimal, hexadecimal or any base, with their bits.',
    fieldsTitle: 'The number, in every base',
    fields: {
      dec: 'Decimal',
      hex: 'Hexadecimal',
      bin: 'Binary',
      oct: 'Octal',
    } satisfies Record<Exclude<FieldId, 'custom'>, string>,
    customName: (base: number) => `Base ${String(base)}`,
    customBase: 'Other base',
    baseOption: (base: number) => `Base ${String(base)}`,
    placeholder: '0',
    digits: (base: number) =>
      base <= 10
        ? `Digits: 0–${String(base - 1)}`
        : `Digits: 0–9, A–${(base - 1).toString(36).toUpperCase()}`,
    clear: 'Clear',
    cleared: 'Cleared.',
    copy: (name: string) => `Copy (${name})`,
    copied: 'Copied',
    copiedStatus: (name: string) => `${name} copied.`,
    copyFailed: 'Copy failed. Select the text and copy it by hand.',
    size: (bits: number, bytes: number) =>
      `Size: ${String(bits)} ${bits === 1 ? 'bit' : 'bits'}, ${String(bytes)} ${bytes === 1 ? 'byte' : 'bytes'}`,
    baseName: (base: number) =>
      base === 2
        ? 'binary'
        : base === 8
          ? 'octal'
          : base === 10
            ? 'decimal'
            : base === 16
              ? 'hexadecimal'
              : `base ${String(base)}`,
    error: {
      invalidDigit: (char: string, position: number, base: string) =>
        `“${char}” is not a digit in ${base} (position ${String(position)}).`,
      fraction: (char: string, position: number) =>
        `Whole numbers only: “${char}” (position ${String(position)}) is a decimal point or comma.`,
      noDigits: 'Type at least one digit.',
      tooLong: (max: string) => `Too long: up to ${max} digits.`,
    },
    display: 'Display',
    grouping: 'Groups of digits',
    groupings: {
      none: 'None',
      standard: 'Nibbles and thousands',
      bytes: 'Bytes',
    } satisfies Record<FormatOptions['grouping'], string>,
    separator: 'Separator',
    separators: { space: 'Space', underscore: 'Underscore' } satisfies Record<
      FormatOptions['separator'],
      string
    >,
    prefix: 'Prefixes 0b 0o 0x',
    uppercase: 'Capital letters',
    encoderNote: 'Is it a text you want as bytes?',
    encoderLink: 'The Encoder turns text into binary, hexadecimal and more.',
    bitsTitle: 'Bits',
    bitsHint: 'Click a bit, or press Space on it, to flip it. The arrow keys move between bits.',
    bitsOf: 'Bits of the number',
    width: 'Width',
    widthOption: (bits: number) => `${String(bits)} bits`,
    widthTooSmall: 'Too small for this number',
    signed: 'Signed (two’s complement)',
    bit: (n: number) => `Bit ${String(n)}`,
    byte: (n: number, high: number, low: number) =>
      `Byte ${String(n)}: bits ${String(high)} to ${String(low)}`,
    bitFlipped: (bit: number, on: boolean, value: string) =>
      `Bit ${String(bit)} is now ${on ? '1' : '0'}. The number is ${value}.`,
    tooBig: (needed: number) =>
      `This number needs ${String(needed)} bits: the bit view stops at 64.`,
    tooBigSigned: 'Untick “Signed” to read it as 64 unsigned bits.',
    twosTitle: 'In 8, 16, 32 and 64 bits',
    twosNote:
      'In two’s complement a negative number counts back from zero: −1 is all ones, whatever the width.',
    rowWidth: (bits: number) => `${String(bits)} bits`,
    rowBinary: 'Binary',
    rowHex: 'Hexadecimal',
    rowStatus: {
      signed: 'Fits',
      'unsigned-only': 'Fits unsigned only',
      overflow: 'Does not fit',
    },
    help: {
      steps: [
        'Type a whole number in any field: the others follow as you type.',
        'Start it with 0x, 0b or 0o, or put underscores or spaces between digits, if you like.',
        'Click the bits to flip them, or read the same bits as signed or unsigned.',
      ],
      tips: [
        'Numbers can be as long as you like (up to 20,000 digits): nothing is rounded.',
        'Only whole numbers: a decimal point or a comma is refused, not rounded.',
        'A negative number is shown in two’s complement in 8, 16, 32 and 64 bits.',
        'This tool is for numbers. To see the bytes of a text in binary or hexadecimal, use the Encoder.',
        'Everything is computed in your browser: nothing is sent anywhere.',
      ],
    },
  },
  fr: {
    toolName: 'Bases numériques',
    subtitle:
      'Des nombres entiers en binaire, octal, décimal, hexadécimal ou toute autre base, avec leurs bits.',
    fieldsTitle: 'Le nombre, dans chaque base',
    fields: {
      dec: 'Décimal',
      hex: 'Hexadécimal',
      bin: 'Binaire',
      oct: 'Octal',
    },
    customName: (base: number) => `Base ${String(base)}`,
    customBase: 'Autre base',
    baseOption: (base: number) => `Base ${String(base)}`,
    placeholder: '0',
    digits: (base: number) =>
      base <= 10
        ? `Chiffres\u00a0: 0–${String(base - 1)}`
        : `Chiffres\u00a0: 0–9, A–${(base - 1).toString(36).toUpperCase()}`,
    clear: 'Effacer',
    cleared: 'Effacé.',
    copy: (name: string) => `Copier (${name})`,
    copied: 'Copié',
    copiedStatus: (name: string) => `${name} copié.`,
    copyFailed: 'Copie impossible. Sélectionne le texte et copie-le à la main.',
    size: (bits: number, bytes: number) =>
      `Taille\u00a0: ${String(bits)} ${bits > 1 ? 'bits' : 'bit'}, ${String(bytes)} ${bytes > 1 ? 'octets' : 'octet'}`,
    baseName: (base: number) =>
      base === 2
        ? 'binaire'
        : base === 8
          ? 'octal'
          : base === 10
            ? 'décimal'
            : base === 16
              ? 'hexadécimal'
              : `base ${String(base)}`,
    error: {
      invalidDigit: (char: string, position: number, base: string) =>
        `«\u00a0${char}\u00a0» n’est pas un chiffre en ${base} (position ${String(position)}).`,
      fraction: (char: string, position: number) =>
        `Seuls les nombres entiers sont acceptés\u00a0: «\u00a0${char}\u00a0» (position ${String(position)}) est une virgule ou un point.`,
      noDigits: 'Tape au moins un chiffre.',
      tooLong: (max: string) => `Trop long\u00a0: ${max} chiffres au plus.`,
    },
    display: 'Affichage',
    grouping: 'Groupes de chiffres',
    groupings: {
      none: 'Aucun',
      standard: 'Quartets et milliers',
      bytes: 'Octets',
    },
    separator: 'Séparateur',
    separators: { space: 'Espace', underscore: 'Tiret bas' },
    prefix: 'Préfixes 0b 0o 0x',
    uppercase: 'Lettres majuscules',
    encoderNote: 'C’est un texte que tu veux en octets\u00a0?',
    encoderLink: 'L’encodeur transforme un texte en binaire, hexadécimal et plus.',
    bitsTitle: 'Bits',
    bitsHint:
      'Clique sur un bit, ou appuie sur Espace dessus, pour l’inverser. Les flèches passent d’un bit à l’autre.',
    bitsOf: 'Bits du nombre',
    width: 'Largeur',
    widthOption: (bits: number) => `${String(bits)} bits`,
    widthTooSmall: 'Trop étroit pour ce nombre',
    signed: 'Signé (complément à deux)',
    bit: (n: number) => `Bit ${String(n)}`,
    byte: (n: number, high: number, low: number) =>
      `Octet ${String(n)}\u00a0: bits ${String(high)} à ${String(low)}`,
    bitFlipped: (bit: number, on: boolean, value: string) =>
      `Le bit ${String(bit)} vaut maintenant ${on ? '1' : '0'}. Le nombre est ${value}.`,
    tooBig: (needed: number) =>
      `Ce nombre demande ${String(needed)} bits\u00a0: la vue des bits s’arrête à 64.`,
    tooBigSigned: 'Décoche «\u00a0Signé\u00a0» pour le lire sur 64 bits non signés.',
    twosTitle: 'Sur 8, 16, 32 et 64 bits',
    twosNote:
      'En complément à deux, un nombre négatif se compte à rebours depuis zéro\u00a0: −1 ne contient que des 1, quelle que soit la largeur.',
    rowWidth: (bits: number) => `${String(bits)} bits`,
    rowBinary: 'Binaire',
    rowHex: 'Hexadécimal',
    rowStatus: {
      signed: 'Tient',
      'unsigned-only': 'Tient, non signé seulement',
      overflow: 'Ne tient pas',
    },
    help: {
      steps: [
        'Tape un nombre entier dans n’importe quel champ\u00a0: les autres suivent pendant que tu tapes.',
        'Commence-le par 0x, 0b ou 0o, ou mets des tirets bas ou des espaces entre les chiffres, si tu veux.',
        'Clique sur les bits pour les inverser, ou lis les mêmes bits en signé ou non signé.',
      ],
      tips: [
        'Les nombres peuvent être aussi longs que tu veux (jusqu’à 20\u202f000 chiffres)\u00a0: rien n’est arrondi.',
        'Seulement des nombres entiers\u00a0: une virgule ou un point est refusé, pas arrondi.',
        'Un nombre négatif s’affiche en complément à deux sur 8, 16, 32 et 64 bits.',
        'Cet outil est pour les nombres. Pour voir les octets d’un texte en binaire ou en hexadécimal, utilise l’encodeur.',
        'Tout est calculé dans ton navigateur\u00a0: rien n’est envoyé.',
      ],
    },
  },
});

/** The message of a mistake in a field, in the language of `t`. */
export function problemText(
  t: (typeof texts)['en'],
  error: ParseError,
  formatNumber: (n: number) => string,
): string {
  switch (error.code) {
    case 'invalid-digit':
      return t.error.invalidDigit(error.char, error.index + 1, t.baseName(error.base));
    case 'fraction':
      return t.error.fraction(error.char, error.index + 1);
    case 'no-digits':
      return t.error.noDigits;
    case 'too-long':
      return t.error.tooLong(formatNumber(error.max));
  }
}
