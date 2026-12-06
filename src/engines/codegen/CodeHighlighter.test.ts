import { describe, expect, it } from 'vitest';

import { highlightCode } from './CodeHighlighter';

function kinds(line: string, language: Parameters<typeof highlightCode>[1]): string[] {
  return (highlightCode(line, language)[0] ?? []).map((token) => `${token.kind}:${token.text}`);
}

describe('highlightCode', () => {
  it('colours keywords, strings, numbers and punctuation of Java', () => {
    expect(kinds('    @JsonProperty("released_on") private int a = 1;', 'java')).toEqual([
      'plain:    @JsonProperty',
      'punct:(',
      'string:"released_on"',
      'punct:)',
      'plain: ',
      'literal:private',
      'plain: ',
      'literal:int',
      'plain: a ',
      'punct:=',
      'plain: ',
      'number:1',
      'punct:;',
    ]);
  });

  it('keeps comments plain, with # in Python', () => {
    expect(kinds('a: str  # "x" 1', 'python')).toEqual([
      'plain:a',
      'punct::',
      'plain: ',
      'literal:str',
      'plain:  # "x" 1',
    ]);
    expect(kinds('val x // class', 'kotlin')).toEqual(['literal:val', 'plain: x // class']);
  });

  it('reads escaped quotes, Go tags and unclosed strings', () => {
    expect(kinds('"a\\"b" `json:"x"` "open', 'go')).toEqual([
      'string:"a\\"b"',
      'plain: ',
      'string:`json:"x"`',
      'plain: ',
      'string:"open',
    ]);
  });

  it('does not colour a keyword inside a longer name or after a dot', () => {
    expect(kinds('classes x.int int2 9x', 'java')).toEqual([
      'plain:classes x.int int2 ',
      'number:9',
      'plain:x',
    ]);
  });

  it('cuts every line', () => {
    expect(highlightCode('a\nb', 'typescript')).toHaveLength(2);
    expect(highlightCode('using X;', 'csharp')[0]?.[0]).toEqual({ kind: 'literal', text: 'using' });
  });
});
