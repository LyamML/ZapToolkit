import type { ToolAlias } from '../../app/registry/ToolRegistry';
import type { NumberBasesPreset } from './NumberBasesSession';

/** An alias whose preset is one of the tool's, checked by the compiler: a typo does not build. */
export type NumberBasesAlias = ToolAlias & { readonly preset: NumberBasesPreset };

/**
 * The entry points of the tool: one page (D-025). The alias puts a field first, or opens
 * on a negative number read in two's complement. These are numbers: the text to binary
 * and hexadecimal pages belong to the encoder.
 */
export const NUMBER_BASES_ALIASES = [
  {
    slug: 'number-base-converter',
    path: '/developer/number-bases',
    title: { en: 'Number base converter', fr: 'Convertisseur de bases numériques' },
    description: {
      en: 'Decimal, binary, octal, hexadecimal or any base from 2 to 36, for whole numbers of any size.',
      fr: 'Décimal, binaire, octal, hexadécimal ou toute base de 2 à 36, pour des entiers de toute taille.',
    },
    preset: 'dec',
    keywords: ['radix', 'base conversion', 'changement de base', 'base 36', 'base 3', 'bigint'],
  },
  {
    slug: 'binary-to-decimal',
    path: '/developer/number-bases/binary',
    title: { en: 'Binary to decimal', fr: 'Binaire en décimal' },
    description: {
      en: 'A binary number as decimal, hexadecimal and octal, and back: numbers, not text.',
      fr: 'Un nombre binaire en décimal, hexadécimal et octal, et inversement\u00a0: des nombres, pas du texte.',
    },
    preset: 'bin',
    keywords: ['decimal to binary', 'binary calculator', 'bits', 'décimal en binaire', 'binaire'],
  },
  {
    slug: 'octal-to-decimal',
    path: '/developer/number-bases/octal',
    title: { en: 'Octal to decimal', fr: 'Octal en décimal' },
    description: {
      en: 'An octal number as decimal, binary and hexadecimal, and back, such as a Unix permission.',
      fr: 'Un nombre octal en décimal, binaire et hexadécimal, et inversement, comme un droit Unix.',
    },
    preset: 'oct',
    keywords: ['decimal to octal', 'chmod', 'permissions', 'décimal en octal'],
  },
  {
    slug: 'hex-to-decimal',
    path: '/developer/number-bases/hex',
    title: { en: 'Hexadecimal to decimal', fr: 'Hexadécimal en décimal' },
    description: {
      en: 'A hexadecimal number as decimal, binary and octal, and back: 0xFF is 255.',
      fr: 'Un nombre hexadécimal en décimal, binaire et octal, et inversement\u00a0: 0xFF vaut 255.',
    },
    preset: 'hex',
    keywords: ['decimal to hex', 'hex calculator', '0x', 'décimal en hexadécimal', 'hexa'],
  },
  {
    slug: 'twos-complement-calculator',
    path: '/developer/number-bases/twos-complement',
    title: { en: 'Two’s complement', fr: 'Complément à deux' },
    description: {
      en: 'A negative number in 8, 16, 32 and 64 bits, with its bits to flip.',
      fr: 'Un nombre négatif sur 8, 16, 32 et 64 bits, avec ses bits à inverser.',
    },
    preset: 'twos',
    keywords: [
      'twos complement',
      'two’s complement',
      'signed integer',
      'int8',
      'int32',
      'complément à 2',
    ],
  },
] as const satisfies readonly NumberBasesAlias[];

const PRESETS: readonly NumberBasesPreset[] = ['dec', 'hex', 'bin', 'oct', 'twos'];

/** The preset of an alias. An unknown name is a bug in the tool definition: fail loudly. */
export function presetOf(preset: string): NumberBasesPreset {
  const known = PRESETS.find((candidate) => candidate === preset);
  if (known === undefined) {
    throw new RangeError(`Unknown number bases preset "${preset}"`);
  }
  return known;
}
