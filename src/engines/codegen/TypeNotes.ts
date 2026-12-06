import type { TypeRef, UnknownReason } from './TypeModel';
import { splitNull } from './TypeWalk';

/**
 * The unknown type inside a type (items, values, a nullable type): an empty array's items,
 * a value only ever `null`, or a type a reader of code could not tell.
 */
function unknownInside(type: TypeRef): TypeRef | undefined {
  switch (type.kind) {
    case 'unknown':
    case 'null':
      return type;
    case 'array':
      return unknownInside(type.item);
    case 'map':
      return unknownInside(type.value);
    case 'union': {
      const plain = splitNull(type).type;
      return plain.kind === 'union' ? undefined : unknownInside(plain);
    }
    default:
      return undefined;
  }
}

/** Values of different types (`1` and `"a"`) that a typed language writes as one loose type. */
function mixedInside(type: TypeRef): boolean {
  switch (type.kind) {
    case 'array':
      return mixedInside(type.item);
    case 'map':
      return mixedInside(type.value);
    case 'union':
      return splitNull(type).type.kind === 'union' && type.declared !== true;
    default:
      return false;
  }
}

/** A name of the code read, as a comment may quote it: letters, digits, `_` and `$` only. */
function quotedName(name: string): string {
  return name.replace(/[^A-Za-z0-9_$]/g, '').slice(0, 64);
}

/** The fixed sentence of a type a reader of code could not tell (spec A9 to A11, mockup). */
function reasonNote(reason: UnknownReason): string | undefined {
  switch (reason.kind) {
    case 'any':
      return undefined;
    case 'missing':
      return `"${quotedName(reason.name)}" not found in the input.`;
    case 'parameter':
      return `"${quotedName(reason.name)}" is a type parameter: written as an unknown type.`;
    case 'unsupported':
      return 'This type cannot be converted: written as an unknown type.';
  }
}

/**
 * The fixed comment put next to a field whose type the input could not tell: always the
 * same English sentence, never a piece of the data, at most a name of the code read
 * cleaned to an identifier (spec § 5, D-055 § 2).
 */
export function typeNote(type: TypeRef, generics = false, unions = false): string | undefined {
  const unknown = unknownInside(type);
  if (unknown?.kind === 'unknown' && unknown.reason !== undefined) {
    return noteOf(unknown.reason, generics);
  }
  if (unknown !== undefined) {
    return 'No value in the sample to tell this type from.';
  }
  if (mixedInside(type)) {
    return 'Values of several types in the sample.';
  }
  if (!unions && declaredUnionInside(type)) {
    return 'Declared as one of several types: written as a loose type.';
  }
  return undefined;
}

/** A union the code read declares (`string | number`), `null` aside. */
function declaredUnionInside(type: TypeRef): boolean {
  switch (type.kind) {
    case 'array':
      return declaredUnionInside(type.item);
    case 'map':
      return declaredUnionInside(type.value);
    case 'union':
      return splitNull(type).type.kind === 'union' && type.declared === true;
    default:
      return false;
  }
}

/**
 * The note of a type a reader of code could not tell, and nothing for a type of the data:
 * for the languages that write no note on a sample (TypeScript, as the JSON workshop does).
 */
export function readerNote(type: TypeRef, generics = false): string | undefined {
  const unknown = unknownInside(type);
  return unknown?.kind === 'unknown' && unknown.reason !== undefined
    ? noteOf(unknown.reason, generics)
    : undefined;
}

/** No note for a parameter of its own shape when the language writes generics. */
function noteOf(reason: UnknownReason, generics: boolean): string | undefined {
  return generics && reason.kind === 'parameter' && reason.bound === true
    ? undefined
    : reasonNote(reason);
}

/** An integer past 64 bits somewhere in the type: some libraries cannot read it as such. */
export function hasBigInteger(type: TypeRef): boolean {
  switch (type.kind) {
    case 'integer':
      return type.range === 'big';
    case 'array':
      return hasBigInteger(type.item);
    case 'map':
      return hasBigInteger(type.value);
    case 'union':
      return type.members.some(hasBigInteger);
    default:
      return false;
  }
}

/** The notes of a field, joined: the type's own first. */
export function joinNotes(...notes: readonly (string | undefined)[]): string | undefined {
  const text = notes.filter((note) => note !== undefined).join(' ');
  return text === '' ? undefined : text;
}
