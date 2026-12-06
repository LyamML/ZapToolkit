import { describe, expect, it } from 'vitest';

import { typeNote } from './TypeNotes';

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
