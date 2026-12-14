import { parser } from '@lezer/java';
import { describe, expect, it } from 'vitest';

import { children, firstError, stringValue } from './SyntaxTree';
import { timeLimit } from '../../../test-timing';

describe('stringValue', () => {
  it('reads the escapes of Java and TypeScript strings', () => {
    expect(stringValue(String.raw`"a\"b\\c\n\u0041\101\s"`)).toBe('a"b\\c\nAA ');
    expect(stringValue(String.raw`'it\'s \x41\u{1F600}\0'`)).toBe("it's A\u{1F600}\0");
    expect(stringValue(String.raw`"\u{110000}\q"`)).toBe('q');
    expect(stringValue('"a\\\nb"')).toBe('ab');
  });

  it('reads a long string of escapes in linear time', () => {
    const start = performance.now();
    expect(stringValue(`"${'\\'.repeat(100_000)}"`)).toHaveLength(50_000);
    expect(performance.now() - start).toBeLessThan(timeLimit(1_000));
  });
});

describe('firstError', () => {
  it('finds the first error, but not inside the nodes ignored', () => {
    const text = 'class A { Map<String, List<B>> a; int b = ; }';
    const body = parser.parse(text).topNode.firstChild?.getChild('ClassBody');
    if (!body) throw new Error('no body');
    const [first, second] = [...children(body)].filter((node) => node.name === 'FieldDeclaration');
    if (!first || !second) throw new Error('no fields');
    expect(firstError(first)).toBeDefined();
    expect(firstError(first, new Set(['TypeArguments']))).toBeUndefined();
    expect(firstError(second, new Set(['TypeArguments']))).toBe(text.indexOf(' ;') + 1);
  });
});
