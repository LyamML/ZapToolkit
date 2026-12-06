import { describe, expect, it } from 'vitest';

import { KOTLIN_DEFAULTS, KotlinEmitter, type KotlinOptions } from './KotlinEmitter';
import { sampleOf } from './testSample';
import { TypeInferrer } from './TypeInferrer';

const EXAMPLE = `{
  "project": "Zap",
  "version": "0.4.0",
  "offline": true,
  "released_on": "2026-12-05",
  "author": { "name": "LyamML", "site": "https://lyamml.fr" },
  "tools": [
    { "id": "pdf-organize", "family": "pdf" },
    { "id": "qr-code", "family": "everyday", "aliases": ["wifi-qr", "vcard-qr"] }
  ]
}`;

function emit(json: string, options: Partial<KotlinOptions> = {}): string {
  const emitter = new KotlinEmitter();
  const naming = emitter.naming();
  const model = new TypeInferrer(naming.reserved, naming.inference).infer(sampleOf(json), 'Root');
  const files = emitter.emitFiles(model, { ...KOTLIN_DEFAULTS, ...options });
  expect(files.map((file) => file.name)).toEqual(['Root.kt']);
  return files[0]?.content ?? '';
}

describe('KotlinEmitter', () => {
  it('names its language', () => {
    const emitter = new KotlinEmitter();
    expect(emitter.language).toBe('kotlin');
    expect(emitter.defaults.library).toBe('kotlinx');
    expect(emitter.naming().reserved.has('JsonElement')).toBe(true);
  });

  it('writes the example of the mockup as kotlinx data classes', () => {
    expect(emit(EXAMPLE)).toBe(`import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class Root(
    val project: String,
    val version: String,
    val offline: Boolean,
    @SerialName("released_on") val releasedOn: String,
    val author: Author,
    val tools: List<Tool>,
)

@Serializable
data class Author(
    val name: String,
    val site: String,
)

@Serializable
data class Tool(
    val id: String,
    val family: String,
    val aliases: List<String>? = null,
)
`);
  });

  it('uses the annotation of each library', () => {
    const json = '{"released_on": "2026-12-05", "at": "2026-12-05T10:00:00Z"}';
    const jackson = emit(json, { library: 'jackson' });
    expect(jackson).toContain('@JsonProperty("released_on") val releasedOn: LocalDate,');
    expect(jackson).toContain('    val at: OffsetDateTime,');
    expect(jackson).toContain('import com.fasterxml.jackson.annotation.JsonProperty');
    expect(jackson).not.toContain('@Serializable');
    expect(emit(json, { library: 'gson' })).toContain(
      '@SerializedName("released_on") val releasedOn: String,',
    );
    const moshi = emit(json, { library: 'moshi' });
    expect(moshi).toContain('@JsonClass(generateAdapter = true)\ndata class Root(');
    expect(moshi).toContain('@Json(name = "released_on") val releasedOn: String,');
    expect(emit(json, { library: 'none' })).toBe(
      'data class Root(\n    val releasedOn: String,\n    val at: String,\n)\n',
    );
  });

  it('writes var, and leaves the null defaults out on demand', () => {
    expect(
      emit('[{"a": 1, "b": null}, {"a": 2, "b": 3}]', {
        library: 'none',
        mutable: true,
        nullDefaults: false,
      }),
    ).toBe(`typealias Root = List<RootItem>

data class RootItem(
    var a: Int,
    var b: Int?,
)
`);
  });

  it('keeps the size of integers, and writes maps and loose types', () => {
    const code = emit(
      '{"small": 1, "large": 9007199254740993, "huge": 123456789012345678901234567890, "ratio": 0.5, "scores": {"1": [1, null]}, "any": null, "mixed": [1, "a"]}',
    );
    expect(code).toContain('    val small: Int,');
    expect(code).toContain('    val large: Long,');
    expect(code).toContain(
      '    val huge: JsonPrimitive, // A number past 64 bits: kept as its JSON value.',
    );
    expect(code).toContain('    val ratio: Double,');
    expect(code).toContain('    val scores: Map<String, List<Int?>>,');
    expect(code).toContain(
      '    val any: JsonElement? = null, // No value in the sample to tell this type from.',
    );
    expect(code).toContain(
      '    val mixed: List<JsonElement>, // Values of several types in the sample.',
    );
    expect(code).toContain('import kotlinx.serialization.json.JsonPrimitive');
    expect(code).toContain('import kotlinx.serialization.json.JsonElement');
    expect(emit('{"any": [1, "a"]}', { library: 'gson' })).toContain('val any: List<Any>,');
  });

  it('writes an empty class and a primitive root', () => {
    expect(emit('{}')).toBe(
      'import kotlinx.serialization.Serializable\n\n@Serializable\nclass Root\n',
    );
    expect(emit('"x"')).toBe('typealias Root = String\n');
  });

  it('writes the package line', () => {
    expect(emit('{"a": 1}', { packageName: 'fr.lyamml.zap', library: 'none' })).toBe(
      'package fr.lyamml.zap\n\ndata class Root(\n    val a: Int,\n)\n',
    );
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
      'x'.repeat(10_000),
    ];
    const json = JSON.stringify(Object.fromEntries(keys.map((key, index) => [key, index])));
    const code = emit(json);
    expect(code).toMatch(/^[\n\x20-\x7e]*$/);
    const names = [...code.matchAll(/ val (\S+): Int,$/gm)].map((match) => match[1] ?? '');
    expect(names).toHaveLength(keys.length);
    for (const name of names) expect(name).toMatch(/^[A-Za-z_][A-Za-z0-9_]*$/);
    expect(new Set(names.map((name) => name.toLowerCase())).size).toBe(names.length);
    expect(code).toContain('@SerialName("\\${x}")');
    expect(code).toContain('@SerialName("\\"")');
    expect(code).toContain('@SerialName("a\\u202eb")');
    expect(code).toContain('@SerialName("class") val class_: Int,');
  });

  it('keeps integers past 64 bits as JSON with kotlinx, which has no BigInteger serializer', () => {
    const big = '{"huge": 123456789012345678901234567890}';
    const kotlinx = emit(big);
    expect(kotlinx).toContain(
      '    val huge: JsonPrimitive, // A number past 64 bits: kept as its JSON value.',
    );
    expect(kotlinx).toContain('import kotlinx.serialization.json.JsonPrimitive');
    expect(kotlinx).not.toContain('BigInteger');
    expect(emit(big, { library: 'jackson' })).toContain('    val huge: BigInteger,\n');
    expect(emit(big, { library: 'moshi' })).toContain(
      '    val huge: BigInteger, // BigInteger needs a JsonAdapter with Moshi.',
    );
  });

  it('never names a class after a type it imports', () => {
    const reserved = new KotlinEmitter().naming().reserved;
    for (const name of [
      'Serializable',
      'SerialName',
      'JsonElement',
      'JsonPrimitive',
      'JsonProperty',
      'SerializedName',
      'Json',
      'JsonClass',
      'LocalDate',
      'OffsetDateTime',
      'BigInteger',
    ]) {
      expect(reserved.has(name)).toBe(true);
    }
    expect(emit('{"jsonPrimitive": {"a": 1}}')).toContain('data class RootJsonPrimitive(');
  });
});
