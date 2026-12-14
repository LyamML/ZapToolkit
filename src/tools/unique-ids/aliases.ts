import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { ID_KINDS, type IdKind } from './UniqueIdsSession';

/** An alias whose preset is a kind of ID, checked by the compiler: a typo does not build. */
export type UniqueIdsAlias = ToolAlias & { readonly preset: IdKind };

/** The entry points of the tool: one page, four kinds of ID (D-025). */
export const UNIQUE_IDS_ALIASES = [
  {
    slug: 'uuid-generator',
    path: '/developer/unique-ids',
    title: { en: 'UUID generator', fr: 'Générateur d’UUID' },
    description: {
      en: 'Random version 4 UUIDs, one or a thousand, in the browser.',
      fr: 'Des UUID version 4 tirés au hasard, un ou mille, dans le navigateur.',
    },
    preset: 'uuid-v4',
    keywords: ['guid', 'uuid v4', 'uuidv4'],
  },
  {
    slug: 'uuid-v7-generator',
    path: '/developer/unique-ids/uuid-v7',
    title: { en: 'UUID v7 generator', fr: 'Générateur d’UUID v7' },
    description: {
      en: 'UUIDs that sort by time, as database keys like them.',
      fr: 'Des UUID qui se trient dans l’ordre du temps, comme les aiment les bases de données.',
    },
    preset: 'uuid-v7',
    keywords: ['uuidv7', 'uuid v7', 'time-ordered uuid'],
  },
  {
    slug: 'ulid-generator',
    path: '/developer/unique-ids/ulid',
    title: { en: 'ULID generator', fr: 'Générateur de ULID' },
    description: {
      en: '26 characters that sort by time, in Crockford base 32.',
      fr: '26 caractères qui se trient dans l’ordre du temps, en base 32 de Crockford.',
    },
    preset: 'ulid',
    keywords: ['ulid'],
  },
  {
    slug: 'nanoid-generator',
    path: '/developer/unique-ids/nanoid',
    title: { en: 'Nano ID generator', fr: 'Générateur de Nano ID' },
    description: {
      en: 'Short random IDs, with the length and the characters you choose.',
      fr: 'Des identifiants courts tirés au hasard, de la longueur et avec les caractères choisis.',
    },
    preset: 'nanoid',
    keywords: ['nanoid', 'short id', 'random string', 'identifiant court'],
  },
] as const satisfies readonly UniqueIdsAlias[];

export function isIdKind(name: string): name is IdKind {
  return (ID_KINDS as readonly string[]).includes(name);
}

/** The kind of an alias. An unknown name is a bug in the tool definition: fail loudly. */
export function kindOf(preset: string): IdKind {
  if (!isIdKind(preset)) {
    throw new RangeError(`Unknown unique IDs preset "${preset}"`);
  }
  return preset;
}

/** The address of each kind, for the address to follow the kind switch. */
export function pathOf(kind: IdKind): string {
  const alias = UNIQUE_IDS_ALIASES.find((candidate) => candidate.preset === kind);
  return alias?.path ?? UNIQUE_IDS_ALIASES[0].path;
}
