import { describe, expect, it } from 'vitest';

import type { GeneratedFile } from './CodeEmitter';
import { CSHARP_DEFAULTS, CSharpEmitter, type CSharpOptions } from './CSharpEmitter';
import { sampleOf } from './testSample';
import { TypeInferrer } from './TypeInferrer';

function files(json: string, options: Partial<CSharpOptions> = {}): GeneratedFile[] {
  const emitter = new CSharpEmitter();
  const naming = emitter.naming();
  const model = new TypeInferrer(naming.reserved, naming.inference).infer(sampleOf(json), 'Root');
  return [...emitter.emitFiles(model, { ...CSHARP_DEFAULTS, ...options })];
}

function emit(json: string, options: Partial<CSharpOptions> = {}): string {
  const all = files(json, options);
  expect(all).toHaveLength(1);
  return all[0]?.content ?? '';
}

describe('CSharpEmitter', () => {
  it('names its language', () => {
    const emitter = new CSharpEmitter();
    expect(emitter.language).toBe('csharp');
    expect(emitter.defaults.serializer).toBe('system-text-json');
    expect(emitter.naming().inference).toEqual({
      rootItemTakesRootName: true,
      fileSafeNames: true,
    });
  });

  it('writes classes with System.Text.Json names', () => {
    expect(
      emit(
        '{"name": "Zap", "released_on": "2026-12-05", "author": {"age": 30}, "tags": [{"x": 1}, {}]}',
      ),
    ).toBe(`using System;
using System.Collections.Generic;
using System.Text.Json.Serialization;

public class Root
{
    [JsonPropertyName("name")]
    public required string Name { get; set; }

    [JsonPropertyName("released_on")]
    public DateOnly ReleasedOn { get; set; }

    [JsonPropertyName("author")]
    public required Author Author { get; set; }

    [JsonPropertyName("tags")]
    public required List<Tag> Tags { get; set; }
}

public class Author
{
    [JsonPropertyName("age")]
    public int Age { get; set; }
}

public class Tag
{
    [JsonPropertyName("x")]
    public int? X { get; set; }
}
`);
  });

  it('writes records with init, Newtonsoft names and a namespace', () => {
    expect(
      emit('{"Name": "Zap", "note": null}', {
        kind: 'record',
        setter: 'init',
        serializer: 'newtonsoft',
        namespace: 'Lyamml.Zap',
      }),
    ).toBe(`using Newtonsoft.Json;

namespace Lyamml.Zap;

public record Root
{
    public required string Name { get; init; }

    [JsonProperty("note")]
    public object? Note { get; init; } // No value in the sample to tell this type from.
}
`);
  });

  it('can leave nullable reference types and names out', () => {
    expect(
      emit('[{"a": "x", "b": null, "c": 1}, {"a": "y", "b": "z"}]', {
        serializer: 'none',
        nullable: false,
      }),
    ).toBe(`public class Root
{
    public string A { get; set; }

    public string B { get; set; }

    public int? C { get; set; }
}
`);
  });

  it('keeps the size of integers, and writes dictionaries and loose types', () => {
    const code = emit(
      '{"large": 9007199254740993, "huge": 123456789012345678901234567890, "ratio": 0.5, "on": true, "at": "2026-12-05T10:00:00Z", "scores": {"1": [1, null]}, "mixed": [1, "a"]}',
      { serializer: 'none' },
    );
    expect(code).toContain('    public long Large { get; set; }');
    expect(code).toContain('    public BigInteger Huge { get; set; }');
    expect(code).toContain('    public double Ratio { get; set; }');
    expect(code).toContain('    public bool On { get; set; }');
    expect(code).toContain('    public DateTimeOffset At { get; set; }');
    expect(code).toContain(
      '    public required Dictionary<string, List<int?>> Scores { get; set; }',
    );
    expect(code).toContain(
      '    public required List<object> Mixed { get; set; } // Values of several types in the sample.',
    );
    expect(code).toContain('using System.Numerics;');
    expect(emit('{"a": [null, "x"]}', { serializer: 'none' })).toContain('List<string?> A');
    expect(emit('{"a": [null, "x"]}', { serializer: 'none', nullable: false })).toContain(
      'List<string> A',
    );
  });

  it('writes one file per class', () => {
    const result = files('{"author": {"a": 1}, "tools": [1]}', {
      files: 'separate',
      namespace: 'Zap',
      serializer: 'none',
    });
    expect(result).toEqual([
      {
        name: 'Root.cs',
        content: `using System.Collections.Generic;

namespace Zap;

public class Root
{
    public required Author Author { get; set; }

    public required List<int> Tools { get; set; }
}
`,
      },
      {
        name: 'Author.cs',
        content: 'namespace Zap;\n\npublic class Author\n{\n    public int A { get; set; }\n}\n',
      },
    ]);
  });

  it('writes an empty class and a fixed comment without objects', () => {
    expect(emit('{}')).toBe('public class Root\n{\n}\n');
    expect(emit('[1]', { namespace: 'Zap' })).toBe(
      'namespace Zap;\n\n// The JSON holds no object: there is no class to write.\n',
    );
  });

  it('never names a property after its class', () => {
    expect(emit('{"root": 1}', { serializer: 'none' })).toContain('public int Root2 { get; set; }');
  });

  it('turns hostile keys into valid properties and escapes their JSON names', () => {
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
      'class',
      'ToString',
      'x'.repeat(10_000),
    ];
    const json = JSON.stringify(Object.fromEntries(keys.map((key, index) => [key, index])));
    const code = emit(json);
    expect(code).toMatch(/^[\n\x20-\x7e]*$/);
    const names = [...code.matchAll(/public int (\S+) \{ get; set; \}$/gm)].map(
      (match) => match[1] ?? '',
    );
    expect(names).toHaveLength(keys.length);
    for (const name of names) expect(name).toMatch(/^[A-Za-z_][A-Za-z0-9_]*$/);
    expect(new Set(names.map((name) => name.toLowerCase())).size).toBe(names.length);
    expect(code).toContain('[JsonPropertyName("\\"")]');
    expect(code).toContain('[JsonPropertyName("a\\u202eb")]');
    expect(code).toContain('[JsonPropertyName("\\n")]');
    expect(names).toContain('Class');
    expect(names).toContain('ToString_');
  });

  it('says when System.Text.Json needs a converter for BigInteger', () => {
    const big = '{"huge": 123456789012345678901234567890}';
    expect(emit(big)).toContain(
      '    public BigInteger Huge { get; set; } // BigInteger needs a JsonConverter with System.Text.Json.',
    );
    expect(emit(big, { serializer: 'newtonsoft' })).toContain(
      '    public BigInteger Huge { get; set; }\n',
    );
  });

  it('never names a class after a type its usings bring', () => {
    const reserved = new CSharpEmitter().naming().reserved;
    for (const name of [
      'DateOnly',
      'DateTimeOffset',
      'BigInteger',
      'List',
      'Dictionary',
      'JsonPropertyName',
      'JsonProperty',
      'Guid',
      'Uri',
    ]) {
      expect(reserved.has(name)).toBe(true);
    }
  });
});
