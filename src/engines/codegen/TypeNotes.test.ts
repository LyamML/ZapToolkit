import { describe, expect, it } from 'vitest';

import type { TypeRef } from './TypeModel';
import { readerNote, typeNote } from './TypeNotes';

const UNKNOWN = 'No value in the sample to tell this type from.';
const MIXED = 'Values of several types in the sample.';

describe('typeNote', () => {
  it('says nothing of a type the sample tells', () => {
    expect(typeNote({ kind: 'string' })).toBeUndefined();
    expect(typeNote({ kind: 'union', members: [{ kind: 'string' }, { kind: 'null' }] })).toBe(
      undefined,
    );
  });

  it('notes a type the sample cannot tell', () => {
    expect(typeNote({ kind: 'unknown' })).toBe(UNKNOWN);
    expect(typeNote({ kind: 'null' })).toBe(UNKNOWN);
    expect(typeNote({ kind: 'array', item: { kind: 'unknown' } })).toBe(UNKNOWN);
    expect(typeNote({ kind: 'map', value: { kind: 'null' } })).toBe(UNKNOWN);
  });

  it('notes values of several types', () => {
    const mixed = { kind: 'union', members: [{ kind: 'integer' }, { kind: 'string' }] } as const;
    expect(typeNote(mixed)).toBe(MIXED);
    expect(typeNote({ kind: 'array', item: mixed })).toBe(MIXED);
    expect(typeNote({ kind: 'map', value: mixed })).toBe(MIXED);
  });
});

describe('typeNote of a type read from code', () => {
  it('quotes the name of a missing type, cleaned to an identifier', () => {
    const missing = { kind: 'unknown', reason: { kind: 'missing', name: 'Address' } } as const;
    expect(typeNote(missing)).toBe('"Address" not found in the input.');
    expect(typeNote({ kind: 'array', item: missing })).toBe('"Address" not found in the input.');
    expect(typeNote({ kind: 'unknown', reason: { kind: 'missing', name: 'A*/\u202e\nb' } })).toBe(
      '"Ab" not found in the input.',
    );
  });

  it('names a type parameter and a type it does not read', () => {
    expect(typeNote({ kind: 'unknown', reason: { kind: 'parameter', name: 'T' } })).toBe(
      '"T" is a type parameter: written as an unknown type.',
    );
    expect(typeNote({ kind: 'unknown', reason: { kind: 'unsupported' } })).toBe(
      'This type cannot be converted: written as an unknown type.',
    );
  });

  it('says nothing of a type declared as any, and a declared union only where it is lost', () => {
    expect(typeNote({ kind: 'unknown', reason: { kind: 'any' } })).toBeUndefined();
    const union: TypeRef = {
      kind: 'union',
      members: [{ kind: 'integer' }, { kind: 'string' }],
      declared: true,
    };
    expect(typeNote(union)).toBe('Declared as one of several types: written as a loose type.');
    expect(typeNote({ kind: 'array', item: union })).toBe(
      'Declared as one of several types: written as a loose type.',
    );
    expect(typeNote(union, false, true)).toBeUndefined();
  });

  it('gives only the notes of the code read to TypeScript', () => {
    expect(readerNote({ kind: 'unknown' })).toBeUndefined();
    expect(readerNote({ kind: 'string' })).toBeUndefined();
    expect(
      readerNote({
        kind: 'union',
        members: [
          { kind: 'unknown', reason: { kind: 'missing', name: 'Address' } },
          { kind: 'null' },
        ],
      }),
    ).toBe('"Address" not found in the input.');
  });
});
