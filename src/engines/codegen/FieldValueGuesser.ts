import { words } from './NameResolver';
import type { TypeRef } from './TypeModel';

/**
 * A value of the example JSON, before it is written: numbers keep their text (`19.9`,
 * `0.0`), objects their entries in order, so that no key ever becomes a property.
 */
export type ExampleValue =
  | null
  | boolean
  | string
  | { readonly number: string }
  | readonly ExampleValue[]
  | { readonly entries: readonly (readonly [string, ExampleValue])[] };

/** The kinds of value a guess may give; it is only used when the field has that type. */
type GuessKind = 'string' | 'integer' | 'number' | 'boolean';

interface Guess {
  /** Whether the words of the field's name call for this guess. */
  readonly matches: (words: readonly string[]) => boolean;
  /** The value for each type it fits; a type it lacks goes on to the next guesses. */
  readonly values: Partial<Readonly<Record<GuessKind, ExampleValue>>>;
}

const FIXED_UUID = '3f1c2a9e-5b7d-4c8e-9a6f-1d2e3f4a5b6c';
const FIXED_DATE = '2026-01-15';
const FIXED_DATE_TIME = '2026-01-15T09:30:00Z';
const FIXED_EMAIL = 'jeanne@example.com';
const FIXED_URL = 'https://example.com';

const is = (...names: readonly string[]) => {
  const wanted = new Set(names);
  return (parts: readonly string[]) => wanted.has(parts.join(''));
};
const last = (...names: readonly string[]) => {
  const wanted = new Set(names);
  return (parts: readonly string[]) => wanted.has(parts[parts.length - 1] ?? '');
};
const first = (...names: readonly string[]) => {
  const wanted = new Set(names);
  return (parts: readonly string[]) => parts.length > 1 && wanted.has(parts[0] ?? '');
};

/**
 * The table of guessed values (spec 2.8, D-054 § 5), in the order it is tried: the name's
 * words in lower case (`createdAt`, `created_at` → `created at`), the first guess that fits
 * the field's type wins. Fixed values, the same in English and French, never real data.
 */
const GUESSES: readonly Guess[] = [
  {
    matches: last('id'),
    values: { integer: { number: '1' }, number: { number: '1.0' }, string: FIXED_UUID },
  },
  { matches: last('email', 'mail'), values: { string: FIXED_EMAIL } },
  { matches: is('firstname'), values: { string: 'Jeanne' } },
  { matches: is('lastname'), values: { string: 'Martin' } },
  { matches: is('name', 'fullname'), values: { string: 'Jeanne Martin' } },
  // A number of the range ARCEP keeps for works of fiction (06 39 98 xx xx).
  { matches: last('phone', 'tel', 'mobile'), values: { string: '+33 6 39 98 00 00' } },
  { matches: last('url', 'site', 'website', 'link'), values: { string: FIXED_URL } },
  { matches: is('age'), values: { integer: { number: '30' }, number: { number: '30.0' } } },
  {
    matches: last('price', 'amount', 'total'),
    values: { number: { number: '19.9' }, integer: { number: '20' } },
  },
  {
    matches: is('quantity', 'count', 'qty'),
    values: { integer: { number: '1' }, number: { number: '1.0' } },
  },
  { matches: is('currency'), values: { string: 'EUR' } },
  { matches: is('country'), values: { string: 'FR' } },
  { matches: is('city'), values: { string: 'Paris' } },
  { matches: is('zip', 'zipcode', 'postalcode'), values: { string: '75001' } },
  {
    matches: (parts) => is('active', 'enabled')(parts) || first('is', 'has')(parts),
    values: { boolean: true },
  },
  { matches: is('sku', 'code'), values: { string: 'ABC-123' } },
];

/** The value of a type when no name fits: the same for every field. */
const BY_TYPE: Readonly<Record<GuessKind, ExampleValue>> = {
  string: 'text',
  integer: { number: '0' },
  number: { number: '0.0' },
  boolean: false,
};

/** Values the string formats call for, whatever the name. */
const BY_FORMAT = {
  'date-time': FIXED_DATE_TIME,
  date: FIXED_DATE,
  email: FIXED_EMAIL,
  uri: FIXED_URL,
  uuid: FIXED_UUID,
} as const;

/**
 * The value of a field of a simple type, guessed from its name (`email` →
 * `jeanne@example.com`, `age` → 30), then from its type: a date is a date whatever its
 * name, an `email` that holds a number gets a number. `undefined` for the other types
 * (objects, lists…), which the example walks itself.
 */
export function guessValue(name: string, type: TypeRef): ExampleValue | undefined {
  if (type.kind === 'string' && type.format !== undefined) return BY_FORMAT[type.format];
  if (type.kind === 'enum') return type.enumeration.values[0] ?? null;
  const kind = guessKind(type);
  if (kind === undefined) return undefined;
  const parts = words(name).map((word) => word.toLowerCase());
  for (const guess of GUESSES) {
    const value = guess.values[kind];
    if (value !== undefined && guess.matches(parts)) return value;
  }
  return BY_TYPE[kind];
}

function guessKind(type: TypeRef): GuessKind | undefined {
  switch (type.kind) {
    case 'string':
    case 'boolean':
    case 'number':
      return type.kind;
    case 'integer':
      return 'integer';
    default:
      return undefined;
  }
}
