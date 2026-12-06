import { describe, expect, it } from 'vitest';

import { JAVA_DEFAULTS, JavaEmitter, type JavaOptions } from './JavaEmitter';
import { sampleOf } from './testSample';
import { TypeInferrer } from './TypeInferrer';
import type { GeneratedFile } from './CodeEmitter';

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

function files(json: string, options: Partial<JavaOptions> = {}, root = 'Root'): GeneratedFile[] {
  const emitter = new JavaEmitter();
  const all = { ...JAVA_DEFAULTS, ...options };
  const naming = emitter.naming(all);
  const model = new TypeInferrer(naming.reserved, naming.inference).infer(sampleOf(json), root);
  return [...emitter.emitFiles(model, all)];
}

function emit(json: string, options: Partial<JavaOptions> = {}): string {
  const all = files(json, options);
  expect(all).toHaveLength(1);
  return all[0]?.content ?? '';
}

describe('JavaEmitter', () => {
  it('names its language and keeps the defaults of D-055', () => {
    const emitter = new JavaEmitter();
    expect(emitter.language).toBe('java');
    expect(emitter.defaults).toMatchObject({
      style: 'class',
      annotations: 'jackson',
      accessors: true,
      noArgsConstructor: true,
      files: 'nested',
      lists: 'list',
      dates: 'java-time',
      packageName: '',
    });
  });

  it('writes the example of the mockup as classic classes with Jackson', () => {
    expect(files(EXAMPLE)).toEqual([
      {
        name: 'Root.java',
        content: `import com.fasterxml.jackson.annotation.JsonAutoDetect;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.time.LocalDate;
import java.util.List;

@JsonAutoDetect(fieldVisibility = JsonAutoDetect.Visibility.ANY, getterVisibility = JsonAutoDetect.Visibility.NONE, isGetterVisibility = JsonAutoDetect.Visibility.NONE, setterVisibility = JsonAutoDetect.Visibility.NONE)
public class Root {
    private String project;
    private String version;
    private boolean offline;
    @JsonProperty("released_on")
    private LocalDate releasedOn;
    private Author author;
    private List<Tool> tools;

    public Root() {
    }

    public String getProject() { return project; }
    public void setProject(String project) { this.project = project; }

    public String getVersion() { return version; }
    public void setVersion(String version) { this.version = version; }

    public boolean isOffline() { return offline; }
    public void setOffline(boolean offline) { this.offline = offline; }

    public LocalDate getReleasedOn() { return releasedOn; }
    public void setReleasedOn(LocalDate releasedOn) { this.releasedOn = releasedOn; }

    public Author getAuthor() { return author; }
    public void setAuthor(Author author) { this.author = author; }

    public List<Tool> getTools() { return tools; }
    public void setTools(List<Tool> tools) { this.tools = tools; }

    @JsonAutoDetect(fieldVisibility = JsonAutoDetect.Visibility.ANY, getterVisibility = JsonAutoDetect.Visibility.NONE, isGetterVisibility = JsonAutoDetect.Visibility.NONE, setterVisibility = JsonAutoDetect.Visibility.NONE)
    public static class Author {
        private String name;
        private String site;

        public Author() {
        }

        public String getName() { return name; }
        public void setName(String name) { this.name = name; }

        public String getSite() { return site; }
        public void setSite(String site) { this.site = site; }
    }

    @JsonAutoDetect(fieldVisibility = JsonAutoDetect.Visibility.ANY, getterVisibility = JsonAutoDetect.Visibility.NONE, isGetterVisibility = JsonAutoDetect.Visibility.NONE, setterVisibility = JsonAutoDetect.Visibility.NONE)
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public static class Tool {
        private String id;
        private String family;
        private List<String> aliases;

        public Tool() {
        }

        public String getId() { return id; }
        public void setId(String id) { this.id = id; }

        public String getFamily() { return family; }
        public void setFamily(String family) { this.family = family; }

        public List<String> getAliases() { return aliases; }
        public void setAliases(List<String> aliases) { this.aliases = aliases; }
    }
}
`,
      },
    ]);
  });

  it('writes Lombok classes in separate files under their package', () => {
    const result = files(EXAMPLE, {
      style: 'lombok',
      files: 'separate',
      packageName: 'fr.lyamml.zap',
    });
    expect(result.map((file) => file.name)).toEqual([
      'fr/lyamml/zap/Root.java',
      'fr/lyamml/zap/Author.java',
      'fr/lyamml/zap/Tool.java',
    ]);
    expect(result[2]?.content).toBe(`package fr.lyamml.zap;

import com.fasterxml.jackson.annotation.JsonAutoDetect;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonAutoDetect(fieldVisibility = JsonAutoDetect.Visibility.ANY, getterVisibility = JsonAutoDetect.Visibility.NONE, isGetterVisibility = JsonAutoDetect.Visibility.NONE, setterVisibility = JsonAutoDetect.Visibility.NONE)
@JsonInclude(JsonInclude.Include.NON_NULL)
public class Tool {
    private String id;
    private String family;
    private List<String> aliases;
}
`);
  });

  it('lets each Lombok annotation be left out', () => {
    const code = emit('{"a": 1}', {
      style: 'lombok',
      annotations: 'none',
      lombokBuilder: false,
      lombokConstructors: false,
    });
    expect(code).toBe(`import lombok.Data;

@Data
public class Root {
    private int a;
}
`);
  });

  it('writes records, nested in the root record', () => {
    expect(emit('{"first_name": "L", "author": {"age": 30}}', { style: 'record' }))
      .toBe(`import com.fasterxml.jackson.annotation.JsonProperty;

public record Root(
    @JsonProperty("first_name") String firstName,
    Author author
) {

    public record Author(
        int age
    ) {
    }
}
`);
    expect(emit('{}', { style: 'record' })).toBe('public record Root() {\n}\n');
  });

  it('uses Gson names, or none', () => {
    expect(emit('{"first_name": "L"}', { annotations: 'gson', accessors: false }))
      .toBe(`import com.google.gson.annotations.SerializedName;

public class Root {
    @SerializedName("first_name")
    private String firstName;

    public Root() {
    }
}
`);
    expect(emit('{"first_name": "L"}', { annotations: 'none', accessors: false })).toBe(
      'public class Root {\n    private String firstName;\n\n    public Root() {\n    }\n}\n',
    );
  });

  it('keeps the size of integers and can write decimals as BigDecimal', () => {
    const code = emit(
      '{"small": 1, "large": 9007199254740993, "huge": 123456789012345678901234567890, "ratio": 0.5}',
      { accessors: false, noArgsConstructor: false },
    );
    expect(code).toContain('    private int small;');
    expect(code).toContain('    private long large;');
    expect(code).toContain('    private BigInteger huge;');
    expect(code).toContain('    private double ratio;');
    expect(code).toContain('import java.math.BigInteger;');
    expect(emit('{"ratio": 0.5}', { bigDecimal: true })).toContain('private BigDecimal ratio;');
  });

  it('boxes primitives that may be missing or null, and in generics', () => {
    const code = emit('[{"a": 1, "b": null, "c": [1.5]}, {"a": 2, "b": true}]', {
      accessors: false,
      noArgsConstructor: false,
    });
    expect(code).toContain('private int a;');
    expect(code).toContain('private Boolean b;');
    expect(code).toContain('private List<Double> c;');
  });

  it('writes arrays, dictionaries, dates as text and loose types', () => {
    const code = emit(
      '{"tags": ["a"], "scores": {"1": 2, "2": 3}, "at": "2026-12-05T10:00:00Z", "day": "2026-12-05", "any": null, "mixed": [1, "a"]}',
      { lists: 'array', dates: 'string', accessors: false, noArgsConstructor: false },
    );
    expect(code).toContain('    private String[] tags;');
    expect(code).toContain('    private Map<String, Integer> scores;');
    expect(code).toContain('    private String at;');
    expect(code).toContain('    private String day;');
    expect(code).toContain(
      '    private Object any; // No value in the sample to tell this type from.',
    );
    expect(code).toContain('    private Object[] mixed; // Values of several types in the sample.');
    expect(emit('{"at": "2026-12-05T10:00:00Z"}')).toContain('private OffsetDateTime at;');
  });

  it('writes the all-args constructor, the builder and the object methods', () => {
    const code = emit('{"name": "Zap", "count": 2, "ratio": 0.5, "tags": ["a"]}', {
      accessors: false,
      allArgsConstructor: true,
      builder: true,
      objectMethods: true,
      lists: 'array',
    });
    expect(code).toContain(`    public Root(String name, int count, double ratio, String[] tags) {
        this.name = name;
        this.count = count;
        this.ratio = ratio;
        this.tags = tags;
    }`);
    expect(code).toContain(`        return Objects.deepEquals(this.name, other.name)
            && this.count == other.count
            && Double.compare(this.ratio, other.ratio) == 0
            && Objects.deepEquals(this.tags, other.tags);`);
    expect(code).toContain(
      'return Arrays.deepHashCode(new Object[] {this.name, this.count, this.ratio, this.tags});',
    );
    expect(code).toContain(
      'return "Root{name=" + this.name + ", count=" + this.count + ", ratio=" + this.ratio + ", tags=" + Arrays.deepToString(this.tags) + "}";',
    );
    expect(code).toContain('    public static Builder builder() { return new Builder(); }');
    expect(code).toContain(
      '        public Builder name(String name) { this.name = name; return this; }',
    );
    expect(code).toContain(
      '            return new Root(this.name, this.count, this.ratio, this.tags);',
    );
    expect(code).toContain('import java.util.Arrays;');
    expect(code).toContain('import java.util.Objects;');
  });

  it('builds through the fields without the all-args constructor', () => {
    const code = emit('{"a": 1}', { accessors: false, builder: true, objectMethods: true });
    expect(code).toContain(`        public Root build() {
            Root result = new Root();
            result.a = this.a;
            return result;
        }`);
    expect(code).toContain('return Objects.hash(this.a);');
    expect(code).toContain('return "Root{a=" + this.a + "}";');
  });

  it('writes the object methods and the builder of a class without fields', () => {
    const code = emit('{}', { builder: true, objectMethods: true, allArgsConstructor: true });
    expect(code).toContain('        return true;\n    }');
    expect(code).toContain('return "Root{}";');
    expect(code).toContain('            return result;');
    expect(code.match(/public Root\(/g)).toEqual(['public Root(']);
  });

  it('reserves the names the chosen style uses', () => {
    const emitter = new JavaEmitter();
    expect(emitter.naming({ ...JAVA_DEFAULTS, style: 'lombok' }).reserved.has('Data')).toBe(true);
    expect(emitter.naming({ ...JAVA_DEFAULTS, builder: true }).reserved.has('Builder')).toBe(true);
    expect(emitter.naming(JAVA_DEFAULTS).reserved.has('Builder')).toBe(false);
    expect(emitter.naming(JAVA_DEFAULTS).inference).toEqual({
      rootItemTakesRootName: true,
      fileSafeNames: true,
    });
    const code = emit('{"builder": {"a": 1}}', { builder: true, accessors: false });
    expect(code).toContain('    private RootBuilder builder;');
    expect(code).toContain('    public static class RootBuilder {');
  });

  it('names a root array after the root', () => {
    expect(files('[{"id": 1}]', { accessors: false })[0]?.content).toContain('public class Root {');
    expect(files('[{"id": 1}]', { accessors: false }, 'Tool')[0]?.name).toBe('Tool.java');
  });

  it('writes a fixed comment when the JSON holds no object', () => {
    expect(files('[1, 2]', { packageName: 'a.b' })).toEqual([
      {
        name: 'a/b/Root.java',
        content: 'package a.b;\n\n// The JSON holds no object: there is no class to write.\n',
      },
    ]);
    expect(emit('"x"')).toBe('// The JSON holds no object: there is no class to write.\n');
  });

  it('turns hostile keys into valid fields and escapes their JSON names', () => {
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
    const code = emit(json, { accessors: true });
    expect(code).toMatch(/^[\n\x20-\x7e]*$/);
    const fields = [...code.matchAll(/^ {4}private int (\S+);$/gm)].map((match) => match[1] ?? '');
    expect(fields).toHaveLength(keys.length);
    for (const name of fields) expect(name).toMatch(/^[A-Za-z_][A-Za-z0-9_]*$/);
    expect(new Set(fields.map((name) => name.toLowerCase())).size).toBe(fields.length);
    expect(code).toContain('@JsonProperty("\\"")');
    expect(code).toContain('@JsonProperty("\\\\")');
    expect(code).toContain('@JsonProperty("\\n")');
    expect(code).toContain('@JsonProperty("\\r")');
    expect(code).toContain('@JsonProperty("a\\u2028b")');
    expect(code).toContain('@JsonProperty("a\\u202eb")');
    expect(code).toContain('@JsonProperty("${x}")');
    expect(code).toContain('@JsonProperty("")');
    expect(code).toContain('private int class_;');
  });

  it('turns a hostile package name into valid segments', () => {
    const [file] = files('{"a": 1}', { packageName: 'Fr.My-App/../class.9x' });
    expect(file?.name).toBe('Fr/MyApp/class_/_9x/Root.java');
    expect(file?.content.split('\n')[0]).toBe('package Fr.MyApp.class_._9x;');
  });

  it('never names a record component after a method of Object (JLS 8.10.1)', () => {
    const keys = [
      'hashCode',
      'toString',
      'getClass',
      'wait',
      'notify',
      'notifyAll',
      'clone',
      'finalize',
    ];
    const json = JSON.stringify(Object.fromEntries(keys.map((key) => [key, 1])));
    const code = emit(json, { style: 'record' });
    for (const key of keys) {
      expect(code).not.toMatch(new RegExp(`\bint ${key}[,\n]`));
      expect(code).toContain(`int ${key}_`);
      expect(code).toContain(`@JsonProperty("${key}")`);
    }
  });

  it('refers to its own fields with this., whatever the keys are called', () => {
    const code = emit('{"result": 1, "other": "a", "o": [1]}', {
      builder: true,
      objectMethods: true,
    });
    expect(code).toContain('result.result = this.result;');
    expect(code).toContain('result.other = this.other;');
    expect(code).toContain('this.result == other.result');
    expect(code).toContain('Objects.deepEquals(this.other, other.other)');
    expect(code).toContain('Objects.deepEquals(this.o, other.o)');
    expect(code).toContain('Objects.hash(this.result, this.other, this.o)');
    expect(code).toContain('"Root{result=" + this.result + ", other=" + this.other');
    expect(code).not.toMatch(/\bresult\.result = result;/);
  });

  it('builds with the constructor, its fields read through this.', () => {
    const code = emit('{"a": 1}', { builder: true, allArgsConstructor: true });
    expect(code).toContain('return new Root(this.a);');
  });

  it('never names a class after a type it imports', () => {
    const emitter = new JavaEmitter();
    const reserved = emitter.naming(JAVA_DEFAULTS).reserved;
    for (const name of [
      'Arrays',
      'Objects',
      'List',
      'Map',
      'BigInteger',
      'BigDecimal',
      'LocalDate',
      'OffsetDateTime',
      'JsonProperty',
      'JsonInclude',
      'JsonAutoDetect',
      'SerializedName',
      'Set',
      'Optional',
      'UUID',
      'URI',
    ]) {
      expect(reserved.has(name)).toBe(true);
    }
    const nested = emit('{"arrays": {"a": [1]}, "objects": {"b": 1}}', {
      objectMethods: true,
      lists: 'array',
    });
    expect(nested).not.toMatch(/class (Arrays|Objects) /);
    expect(nested).toContain('public static class RootArrays {');
    const separate = files('{"arrays": {"a": 1}}', { files: 'separate' }).map((file) => file.name);
    expect(separate).toEqual(['Root.java', 'RootArrays.java']);
  });

  it('tells Jackson to read and write the fields, not the accessors', () => {
    const autoDetect =
      '@JsonAutoDetect(fieldVisibility = JsonAutoDetect.Visibility.ANY, getterVisibility = JsonAutoDetect.Visibility.NONE, isGetterVisibility = JsonAutoDetect.Visibility.NONE, setterVisibility = JsonAutoDetect.Visibility.NONE)';
    const json = '{"eTag": "x", "xValue": 1, "aB": true, "isOpen": false}';
    for (const style of ['class', 'lombok'] as const) {
      const code = emit(json, { style });
      expect(code).toContain('import com.fasterxml.jackson.annotation.JsonAutoDetect;');
      expect(code).toContain(`${autoDetect}\npublic class Root {`);
      expect(code).not.toContain('@JsonProperty');
    }
    expect(emit(json, { style: 'record' })).not.toContain('JsonAutoDetect');
    expect(emit(json, { annotations: 'gson' })).not.toContain('JsonAutoDetect');
    expect(emit(json, { annotations: 'none' })).not.toContain('JsonAutoDetect');
  });

  it('boxes the items of an array that holds null, and prints nested arrays deeply', () => {
    const code = emit('{"a": [1, null], "b": [[1]], "c": [2], "d": ["x"]}', {
      lists: 'array',
      objectMethods: true,
    });
    expect(code).toContain('private Integer[] a;');
    expect(code).toContain('private int[][] b;');
    expect(code).toContain('private int[] c;');
    expect(code).toContain('a=" + Arrays.deepToString(this.a)');
    expect(code).toContain('b=" + Arrays.deepToString(this.b)');
    expect(code).toContain('c=" + Arrays.toString(this.c)');
    expect(code).toContain('d=" + Arrays.deepToString(this.d)');
  });
});
