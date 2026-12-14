import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { HASH_MODES, type HashMode } from './HashesSession';

/** An alias whose preset is a mode of the tool, checked by the compiler. */
export type HashesAlias = ToolAlias & { readonly preset: HashMode };

/** The entry points of the tool: one page, a text or a file (D-025). */
export const HASHES_ALIASES = [
  {
    slug: 'hash-generator',
    path: '/developer/hashes',
    title: { en: 'Hash generator', fr: 'Générateur d’empreintes' },
    description: {
      en: 'MD5, SHA-1, SHA-256 and SHA-512 of a text, and its HMAC with a key.',
      fr: 'MD5, SHA-1, SHA-256 et SHA-512 d’un texte, et son HMAC avec une clé.',
    },
    preset: 'text',
    keywords: ['md5', 'sha1', 'sha256', 'sha512', 'hmac', 'hash', 'empreinte', 'condensat'],
  },
  {
    slug: 'file-hash',
    path: '/developer/hashes/file',
    title: { en: 'File checksum', fr: 'Somme de contrôle d’un fichier' },
    description: {
      en: 'The SHA-256 or MD5 of a file, compared with the one its site gives.',
      fr: 'Le SHA-256 ou le MD5 d’un fichier, comparé à celui que donne son site.',
    },
    preset: 'file',
    keywords: ['checksum', 'sha256sum', 'md5sum', 'crc32', 'checksum verify', 'intégrité'],
  },
] as const satisfies readonly HashesAlias[];

export function modeOf(preset: string): HashMode {
  if (!(HASH_MODES as readonly string[]).includes(preset)) {
    throw new RangeError(`Unknown hashes preset "${preset}"`);
  }
  return preset as HashMode;
}

export function pathOf(mode: HashMode): string {
  return HASHES_ALIASES.find((alias) => alias.preset === mode)?.path ?? HASHES_ALIASES[0].path;
}
