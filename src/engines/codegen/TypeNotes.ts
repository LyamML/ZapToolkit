import type { TypeRef } from './TypeModel';
import { splitNull } from './TypeWalk';

/** An empty array's items, or a value only ever `null`: the sample says nothing of the type. */
function unknownInside(type: TypeRef): boolean {
  switch (type.kind) {
    case 'unknown':
    case 'null':
      return true;
    case 'array':
      return unknownInside(type.item);
    case 'map':
      return unknownInside(type.value);
    case 'union': {
      const plain = splitNull(type).type;
      return plain.kind !== 'union' && unknownInside(plain);
    }
    default:
      return false;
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
      return splitNull(type).type.kind === 'union';
    default:
      return false;
  }
}

/**
 * The fixed comment put next to a field whose type the sample could not tell: always the
 * same English sentence, never a piece of the data (spec § 5, D-055 § 2).
 */
export function typeNote(type: TypeRef): string | undefined {
  if (unknownInside(type)) {
    return 'No value in the sample to tell this type from.';
  }
  if (mixedInside(type)) {
    return 'Values of several types in the sample.';
  }
  return undefined;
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
