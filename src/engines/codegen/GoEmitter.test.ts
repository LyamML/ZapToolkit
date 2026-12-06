import { describe, expect, it } from 'vitest';

import { GO_DEFAULTS, GoEmitter, type GoOptions } from './GoEmitter';
import { sampleOf } from './testSample';
import { TypeInferrer } from './TypeInferrer';

function emit(json: string, options: Partial<GoOptions> = {}): string {
  const emitter = new GoEmitter();
  const naming = emitter.naming();
  const model = new TypeInferrer(naming.reserved, naming.inference).infer(sampleOf(json), 'Root');
  const files = emitter.emitFiles(model, { ...GO_DEFAULTS, ...options });
  expect(files.map((file) => file.name)).toEqual(['root.go']);
  return files[0]?.content ?? '';
}

describe('GoEmitter', () => {
  it('names its language', () => {
    const emitter = new GoEmitter();
    expect(emitter.language).toBe('go');
    expect(emitter.defaults.packageName).toBe('main');
    expect(emitter.naming().inference).toEqual({});
  });

  it('writes structs with json tags and gofmt columns', () => {
    expect(
      emit(
        '{"project": "Zap", "released_on": "2026-12-05", "at": "2026-12-05T10:00:00Z", "author": {"name": "L"}, "tools": [{"id": 1}, {"id": 2, "aliases": ["a"]}]}',
      ),
    ).toBe(`package main

import "time"

type Root struct {
\tProject    string    \`json:"project"\`
\tReleasedOn string    \`json:"released_on"\`
\tAt         time.Time \`json:"at"\`
\tAuthor     Author    \`json:"author"\`
\tTools      []Tool    \`json:"tools"\`
}

type Author struct {
\tName string \`json:"name"\`
}

type Tool struct {
\tId      int      \`json:"id"\`
\tAliases []string \`json:"aliases,omitempty"\`
}
`);
  });

  it('writes pointers for null values, and can leave them and omitempty out', () => {
    expect(emit('[{"a": 1, "b": null, "c": "x"}, {"a": null, "b": null}]')).toBe(`package main

type Root []RootItem

type RootItem struct {
\tA *int   \`json:"a"\`
\tB any    \`json:"b"\` // No value in the sample to tell this type from.
\tC string \`json:"c,omitempty"\`
}
`);
    expect(
      emit('[{"a": 1, "c": "x"}, {"a": null}]', { pointers: false, omitEmpty: false }),
    ).toContain('\tA int    `json:"a"`\n\tC string `json:"c"`\n');
  });

  it('keeps the size of integers, and writes maps, loose types and imports', () => {
    const code = emit(
      '{"large": 9007199254740993, "huge": 123456789012345678901234567890, "ratio": 0.5, "on": true, "at": "2026-12-05T10:00:00Z", "scores": {"1": [1, null]}, "mixed": [1, "a"]}',
    );
    expect(code).toContain('import (\n\t"math/big"\n\t"time"\n)\n');
    expect(code).toContain('\tLarge  int64             `json:"large"`');
    expect(code).toContain('\tHuge   *big.Int          `json:"huge"`');
    expect(code).toContain('\tRatio  float64           `json:"ratio"`');
    expect(code).toContain('\tOn     bool              `json:"on"`');
    expect(code).toContain('\tAt     time.Time         `json:"at"`');
    expect(code).toContain('\tScores map[string][]*int `json:"scores"`');
    expect(code).toContain(
      '\tMixed  []any             `json:"mixed"` // Values of several types in the sample.',
    );
  });

  it('lines comments up within a run of commented fields', () => {
    expect(emit('{"a": null, "bb": null, "c": 1, "d": null}')).toBe(`package main

type Root struct {
\tA  any \`json:"a"\`  // No value in the sample to tell this type from.
\tBb any \`json:"bb"\` // No value in the sample to tell this type from.
\tC  int \`json:"c"\`
\tD  any \`json:"d"\` // No value in the sample to tell this type from.
}
`);
  });

  it('writes an empty struct, a primitive root and the package name', () => {
    expect(emit('{}', { packageName: 'models' })).toBe('package models\n\ntype Root struct{}\n');
    expect(emit('"x"', { packageName: '' })).toBe('package main\n\ntype Root string\n');
    expect(emit('1', { packageName: 'My.Pkg-1' })).toBe('package mypkg1\n\ntype Root int\n');
  });

  it('turns hostile keys into exported fields and escapes their tags', () => {
    const keys = [
      '*/',
      '"',
      '\\',
      '\n',
      '\r',
      'a\u2028b',
      'a\u202eb',
      'a\u2066b',
      'a\u200bb',
      '${x}',
      '`',
      '__proto__',
      '',
      'type',
      'x'.repeat(10_000),
    ];
    const json = JSON.stringify(Object.fromEntries(keys.map((key, index) => [key, index])));
    const code = emit(json);
    expect(code).toMatch(/^[\n\t\x20-\x7e]*$/);
    const lines = code.split('\n').filter((line) => line.startsWith('\t'));
    expect(lines).toHaveLength(keys.length);
    const names = lines.map((line) => line.trim().split(' ')[0] ?? '');
    for (const name of names) expect(name).toMatch(/^[A-Z][A-Za-z0-9_]*$/);
    expect(new Set(names.map((name) => name.toLowerCase())).size).toBe(names.length);
    // A quote, a backslash, a line break, a hidden character, a backquote or no key at all:
    // encoding/json cannot read them from a tag, a fixed comment says so instead.
    const untagged = lines.filter((line) => !line.includes('`json:'));
    expect(untagged).toHaveLength(10);
    for (const line of untagged) {
      expect(line).toMatch(/ \/\/ This key cannot be written as a Go json tag\.$/);
    }
    expect(code).toContain('`json:"*/"`');
    expect(code).toContain('`json:"${x}"`');
  });

  it('writes the key "-" so that encoding/json does not skip the field', () => {
    expect(emit('{"-": 1}')).toContain('`json:"-,"`');
  });
});
