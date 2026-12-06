import { describe, expect, it } from 'vitest';

import { JsonOutputName } from './JsonOutputName';

describe('JsonOutputName', () => {
  it('uses the default word when no file was opened', () => {
    expect(JsonOutputName.for(undefined, 'donnees', 'document')).toBe('donnees.json');
    expect(JsonOutputName.for(undefined, 'data', 'typescript')).toBe('data.ts');
  });

  it('keeps the name of the file opened and changes its extension', () => {
    expect(JsonOutputName.for('orders.json', 'data', 'typescript')).toBe('orders.ts');
    expect(JsonOutputName.for('orders.json', 'data', 'schema')).toBe('orders.schema.json');
    expect(JsonOutputName.for('orders.schema.json', 'data', 'example')).toBe('orders.example.json');
    expect(JsonOutputName.for('orders.JSON', 'data', 'query')).toBe('orders.query.json');
  });

  it('removes what a system refuses or what hides the real extension', () => {
    expect(JsonOutputName.for('a<b>:c.json', 'data', 'document')).toBe('a-b--c.json');
    const override = String.fromCodePoint(0x202e);
    expect(JsonOutputName.for(`x${override}nosj.exe`, 'data', 'document')).toBe('xnosj.exe.json');
    expect(JsonOutputName.for('...', 'data', 'document')).toBe('data.json');
    expect(JsonOutputName.for('CON.json', 'data', 'document')).toBe('_CON.json');
  });

  it('cuts a very long name', () => {
    const name = JsonOutputName.for(`${'a'.repeat(300)}.json`, 'data', 'document');
    expect(name).toBe(`${'a'.repeat(120)}.json`);
  });
});
