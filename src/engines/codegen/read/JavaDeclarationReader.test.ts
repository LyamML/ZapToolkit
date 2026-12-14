import { describe, expect, it } from 'vitest';

import { ExampleEmitter, EXAMPLE_DEFAULTS } from '../ExampleEmitter';
import { TypeInferrer } from '../TypeInferrer';
import type { ObjectShape, TypeModel, TypeRef } from '../TypeModel';
import { TYPESCRIPT_DEFAULTS, TypeScriptEmitter } from '../TypeScriptEmitter';
import { SOURCE_READ_DEFAULTS, SourceReadError, type SourceReadOptions } from './Declarations';
import { JavaDeclarationReader } from './JavaDeclarationReader';
import { analyzeJson } from '../../json/JsonParser';
import { timeLimit } from '../../../test-timing';

const LIMITS = { maxDepth: 64, maxClasses: 500, maxFields: 2_000 };

function read(text: string, options: Partial<SourceReadOptions> = {}) {
  return new JavaDeclarationReader().read(text, { ...SOURCE_READ_DEFAULTS, ...options }, LIMITS);
}

function shape(model: TypeModel, name: string): ObjectShape {
  const found = model.shapes.find((candidate) => candidate.name === name);
  if (found === undefined) throw new Error(`no ${name}`);
  return found;
}

function fieldType(model: TypeModel, shapeName: string, key: string): TypeRef | undefined {
  return shape(model, shapeName).fields.find((field) => field.key === key)?.type;
}

function readError(text: string): SourceReadError {
  try {
    read(text);
  } catch (error) {
    if (error instanceof SourceReadError) return error;
    throw error;
  }
  throw new Error('no error');
}

/** The Java of the mockup, screen "Java to example JSON". */
const ORDER_JAVA = `import com.fasterxml.jackson.annotation.JsonProperty;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;

public record Order(
    long id,
    @JsonProperty("created_at") OffsetDateTime createdAt,
    String customerEmail,
    Status status,
    BigDecimal total,
    List<Line> lines,
    @Nullable String note
) {}

public record Line(String sku, int quantity, BigDecimal unitPrice) {}

public enum Status { PENDING, PAID, SHIPPED }
`;

/** The Java of the mockup, screen "Java to TypeScript". */
const CUSTOMER_JAVA = `@Data
public class Customer {
    private Long id;
    @NotNull
    private String email;
    @JsonProperty("full_name")
    private String fullName;
    private Optional<String> phone;
    private Set<String> tags;
    private Map<String, Integer> points;
    private Address address;

    public boolean isVip() {
        return points.values().stream()
            .mapToInt(Integer::intValue).sum() > 1000;
    }

    public String displayName() {
        return fullName.trim();
    }
}
`;

describe('JavaDeclarationReader (spec 2.2)', () => {
  it('reads the records and the enum of the mockup, and writes its example', () => {
    const result = read(ORDER_JAVA);
    expect(result.counts).toEqual({ class: 0, record: 2, interface: 0, type: 0, enum: 1 });
    expect(result.losses).toEqual([]);
    expect(result.model.rootName).toBe('Order');
    expect(result.model.shapes.map((item) => item.name)).toEqual(['Order', 'Line']);
    const created = shape(result.model, 'Order').fields[1];
    expect(created).toEqual({
      key: 'created_at',
      sourceName: 'createdAt',
      type: { kind: 'string', format: 'date-time' },
      optional: false,
    });
    const [file] = new ExampleEmitter().emitFiles(result.model, EXAMPLE_DEFAULTS);
    expect(file?.content).toBe(`{
  "id": 1,
  "created_at": "2026-01-15T09:30:00Z",
  "customerEmail": "jeanne@example.com",
  "status": "PENDING",
  "total": 19.9,
  "lines": [
    {
      "sku": "ABC-123",
      "quantity": 1,
      "unitPrice": 19.9
    }
  ],
  "note": "text"
}
`);
  });

  it('reads the class of the mockup into its TypeScript, and says what is lost', () => {
    const result = read(CUSTOMER_JAVA);
    expect(result.counts.class).toBe(1);
    expect(result.losses).toEqual([
      { kind: 'annotation', name: '@Data' },
      { kind: 'method', name: 'isVip' },
      { kind: 'method', name: 'displayName' },
      { kind: 'unknown-type', name: 'Address' },
    ]);
    expect(new TypeScriptEmitter().emit(result.model, TYPESCRIPT_DEFAULTS)).toBe(
      `export interface Customer {
  id: number;
  email: string;
  full_name: string;
  phone?: string;
  tags: string[];
  points: Record<string, number>;
  /** "Address" not found in the input. */
  address: unknown;
}
`,
    );
  });

  it('maps the types of the JDK', () => {
    const { model } = read(`class All {
      byte a; short b; int c; long d; float e; double f; boolean g; char h;
      Byte i; BigInteger j; BigDecimal k; UUID l; LocalDate m; LocalDateTime n; Instant o;
      java.net.URI p; Object q; byte[] r; int[][] s; int t[]; List<?> u;
      List<? extends Number> v; java.util.Map<String, List<Integer>> w;
      OptionalLong x; Collection<@Valid String> y;
    }`);
    const types = Object.fromEntries(shape(model, 'All').fields.map((f) => [f.key, f.type]));
    expect(types).toEqual({
      a: { kind: 'integer', range: 'int8' },
      b: { kind: 'integer', range: 'int16' },
      c: { kind: 'integer' },
      d: { kind: 'integer', range: 'int64' },
      e: { kind: 'number', precision: 'single' },
      f: { kind: 'number' },
      g: { kind: 'boolean' },
      h: { kind: 'string' },
      i: { kind: 'integer', range: 'int8' },
      j: { kind: 'integer', range: 'big' },
      k: { kind: 'number', precision: 'decimal' },
      l: { kind: 'string', format: 'uuid' },
      m: { kind: 'string', format: 'date' },
      n: { kind: 'string' },
      o: { kind: 'string', format: 'date-time' },
      p: { kind: 'string', format: 'uri' },
      q: { kind: 'unknown', reason: { kind: 'any' } },
      r: { kind: 'string' },
      s: { kind: 'array', item: { kind: 'array', item: { kind: 'integer' } } },
      t: { kind: 'array', item: { kind: 'integer' } },
      u: { kind: 'array', item: { kind: 'unknown', reason: { kind: 'any' } } },
      v: { kind: 'array', item: { kind: 'number' } },
      w: { kind: 'map', value: { kind: 'array', item: { kind: 'integer' } } },
      x: { kind: 'integer', range: 'int64' },
      y: { kind: 'array', item: { kind: 'string' } },
    });
    expect(shape(model, 'All').fields.find((f) => f.key === 'x')?.optional).toBe(true);
  });

  it('follows "Reading the Java": Optional, @Nullable and object types (D-055 § 3)', () => {
    const text = `class A { Optional<String> a; @Nullable String b; String c; int d;
      @javax.annotation.Nullable Integer e; List<Optional<String>> f; }`;
    const byDefault = read(text).model;
    const fields = shape(byDefault, 'A').fields;
    expect(fields.map((f) => [f.key, f.optional])).toEqual([
      ['a', true],
      ['b', false],
      ['c', false],
      ['d', false],
      ['e', false],
      ['f', false],
    ]);
    const NULLABLE_STRING = {
      kind: 'union',
      members: [{ kind: 'string' }, { kind: 'null' }],
      declared: true,
    };
    expect(fieldType(byDefault, 'A', 'a')).toEqual({ kind: 'string' });
    expect(fieldType(byDefault, 'A', 'b')).toEqual(NULLABLE_STRING);
    expect(fieldType(byDefault, 'A', 'c')).toEqual({ kind: 'string' });
    expect(fieldType(byDefault, 'A', 'f')).toEqual({ kind: 'array', item: NULLABLE_STRING });

    const other = read(text, { optionalAsOptional: false, nullableObjects: true }).model;
    expect(shape(other, 'A').fields.every((f) => !f.optional)).toBe(true);
    expect(fieldType(other, 'A', 'a')).toEqual(NULLABLE_STRING);
    expect(fieldType(other, 'A', 'c')).toEqual(NULLABLE_STRING);
    expect(fieldType(other, 'A', 'd')).toEqual({ kind: 'integer' });
  });

  it('reads Jackson and Gson names, and leaves out ignored, static and transient fields', () => {
    const { model, losses } = read(`class A {
      @JsonProperty(value = "first_name", required = true) String firstName;
      @SerializedName("last_name") String lastName;
      @JsonProperty("") String same;
      @JsonIgnore String secret;
      @JsonIgnore(false) String shown;
      static final int MAX = 3;
      transient String cache;
      @Column(name = "x") @Expose String column;
    }`);
    expect(shape(model, 'A').fields.map((f) => [f.key, f.sourceName])).toEqual([
      ['first_name', 'firstName'],
      ['last_name', 'lastName'],
      ['same', undefined],
      ['shown', undefined],
      ['column', undefined],
    ]);
    expect(losses).toEqual([{ kind: 'annotation', name: '@Column' }]);
  });

  it('keeps quiet about the Jackson annotations that change nothing, and says the others', () => {
    const { losses } = read(`@JsonInclude(JsonInclude.Include.NON_NULL)
    @JsonIgnoreProperties(ignoreUnknown = true)
    @JsonPropertyOrder({"a"})
    @JsonTypeInfo(use = JsonTypeInfo.Id.NAME)
    @JsonSubTypes({})
    class A {
      @JsonFormat(pattern = "yyyy") @JsonAlias("b") @JsonDeserialize(using = X.class) String a;
      @JsonUnwrapped Inner inner;
      @JsonValue String value;
      @JsonAnySetter Map<String, Object> rest;
    }
    class Inner { int x; }`);
    expect(losses).toEqual([
      { kind: 'annotation', name: '@JsonTypeInfo' },
      { kind: 'annotation', name: '@JsonSubTypes' },
      { kind: 'annotation', name: '@JsonUnwrapped' },
      { kind: 'annotation', name: '@JsonValue' },
      { kind: 'annotation', name: '@JsonAnySetter' },
    ]);
  });

  it('writes the keys in snake case under @JsonNaming(SnakeCaseStrategy)', () => {
    const { model, losses } = read(`@JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    class A { String firstName; @JsonProperty("Last") String lastName; int age; }
    @JsonNaming(PropertyNamingStrategies.KebabCaseStrategy.class)
    class B { String firstName; }`);
    expect(shape(model, 'A').fields.map((f) => [f.key, f.sourceName])).toEqual([
      ['first_name', 'firstName'],
      ['Last', 'lastName'],
      ['age', undefined],
    ]);
    expect(losses).toEqual([{ kind: 'annotation', name: '@JsonNaming' }]);
  });

  it('does not count the accessors of a record as lost methods', () => {
    const { losses } = read(
      'record Point(int x, int y) { public int x() { return x; } double norm() { return 0; } }',
    );
    expect(losses).toEqual([{ kind: 'method', name: 'norm' }]);
  });

  it('reads enums with their JSON names, and skips their methods and fields', () => {
    const { model, losses } = read(`class A { Kind kind; }
      enum Kind { @JsonProperty("first") FIRST, SECOND("x");
        private final String label;
        Kind() { this.label = ""; }
        Kind(String label) { this.label = label; }
        public String label() { return label; }
      }`);
    expect(model.enums).toEqual([{ name: 'Kind', values: ['first', 'SECOND'] }]);
    expect(fieldType(model, 'A', 'kind')).toEqual({
      kind: 'enum',
      enumeration: { name: 'Kind', values: ['first', 'SECOND'] },
    });
    expect(losses).toEqual([{ kind: 'method', name: 'label' }]);
  });

  it('flattens inheritance, reads nested classes, and keeps a class that holds itself', () => {
    const { model } = read(`class Base { long id; String name; }
      class Node extends Base {
        String name;
        List<Node> children;
        Node parent;
        Meta meta;
        static class Meta { String note; }
      }`);
    expect(model.rootName).toBe('Node');
    expect(shape(model, 'Node').fields.map((f) => f.key)).toEqual([
      'id',
      'name',
      'children',
      'parent',
      'meta',
    ]);
    const node = shape(model, 'Node');
    expect(fieldType(model, 'Node', 'parent')).toEqual({ kind: 'object', shape: node });
    expect(model.shapes.map((item) => item.name)).toEqual(['Node', 'Base', 'Meta']);
  });

  it('keeps a parent that is not in the input as an unknown type', () => {
    const { model, losses } = read('class A extends Missing { int a; }');
    expect(shape(model, 'A').fields.map((f) => f.key)).toEqual(['a']);
    expect(losses).toEqual([{ kind: 'unknown-type', name: 'Missing' }]);
  });

  it('stops on a loop of inheritance', () => {
    const { model } = read('class A extends B { int a; } class B extends A { int b; }');
    expect(shape(model, 'A').fields.map((f) => f.key)).toEqual(['b', 'a']);
  });

  it('reads a generic with its parameters, and the types given to them (spec A10)', () => {
    const { model, losses } = read(
      [
        'class Users { Page<User> page; Page<List<Integer>> counts; Page raw; }',
        'class Page<T extends Base> { List<T> items; int total; }',
        'class User { String name; }',
      ].join('\n'),
    );
    const page = shape(model, 'Page');
    expect(page.parameters).toEqual(['T']);
    expect(fieldType(model, 'Page', 'items')).toEqual({
      kind: 'array',
      item: { kind: 'unknown', reason: { kind: 'parameter', name: 'T', bound: true } },
    });
    expect(fieldType(model, 'Users', 'page')).toEqual({
      kind: 'object',
      shape: page,
      arguments: [{ kind: 'object', shape: shape(model, 'User') }],
    });
    expect(fieldType(model, 'Users', 'counts')).toEqual({
      kind: 'object',
      shape: page,
      arguments: [{ kind: 'array', item: { kind: 'integer' } }],
    });
    // A generic without its arguments: each one unknown.
    expect(fieldType(model, 'Users', 'raw')).toEqual({
      kind: 'object',
      shape: page,
      arguments: [{ kind: 'unknown', reason: { kind: 'any' } }],
    });
    expect(losses).toEqual([{ kind: 'generic', name: 'T' }]);
  });

  it('gives the fields of a generic parent the types its child gives it', () => {
    const { model } = read(
      [
        'class Base<K, V> { K id; List<V> values; }',
        'class Mid<V> extends Base<Long, V> { V first; }',
        'class Leaf extends Mid<String> { int n; }',
      ].join('\n'),
    );
    expect(shape(model, 'Leaf').fields.map((item) => [item.key, item.type])).toEqual([
      ['id', { kind: 'integer', range: 'int64' }],
      ['values', { kind: 'array', item: { kind: 'string' } }],
      ['first', { kind: 'string' }],
      ['n', { kind: 'integer' }],
    ]);
    expect(fieldType(model, 'Mid', 'values')).toEqual({
      kind: 'array',
      item: { kind: 'unknown', reason: { kind: 'parameter', name: 'V', bound: true } },
    });
  });

  it('reads `>>` closing two generics', () => {
    const { model, losses } = read(
      'class A { Map<String, List<Line>> a; Map<String, Map<String, List<Integer>>> b; int c; }',
    );
    expect(losses).toEqual([{ kind: 'unknown-type', name: 'Line' }]);
    expect(fieldType(model, 'A', 'b')).toEqual({
      kind: 'map',
      value: { kind: 'map', value: { kind: 'array', item: { kind: 'integer' } } },
    });
    expect(fieldType(model, 'A', 'c')).toEqual({ kind: 'integer' });
  });

  it('reads five or six `>` in a row, and the fields after them', () => {
    for (const count of [5, 6]) {
      const type = `${'List<'.repeat(count)}Integer${'>'.repeat(count)}`;
      const { model, losses } = read(`class A {\n  ${type} a; int b;\n  int c;\n}`);
      expect(losses, String(count)).toEqual([]);
      let expected: TypeRef = { kind: 'integer' };
      for (let level = 0; level < count; level += 1) expected = { kind: 'array', item: expected };
      expect(fieldType(model, 'A', 'a')).toEqual(expected);
      expect(shape(model, 'A').fields.map((field) => field.key)).toEqual(['a', 'b', 'c']);
    }
  });

  it('keeps shifts of a field value and the place of an error after `>>>`', () => {
    const { model } = read('class A { int a = 1 >> 2; List<List<String>> b; }');
    expect(shape(model, 'A').fields.map((field) => field.key)).toEqual(['a', 'b']);
    const broken = read('class A {\n  List<List<List<String>>> a;\n  int b = ;\n}');
    expect(broken.losses).toEqual([{ kind: 'unreadable', line: 3 }]);
  });

  it('keeps two nested classes of the same name apart, each found from its own class', () => {
    const { model } = read(
      [
        'class Order { List<Item> items; static class Item { String sku; } }',
        'class Basket { Item first; Order.Item last; static class Item { int count; } }',
      ].join('\n'),
    );
    expect(model.shapes.map((item) => item.name)).toEqual([
      'Order',
      'OrderItem',
      'Basket',
      'BasketItem',
    ]);
    const orderItem = shape(model, 'OrderItem');
    const basketItem = shape(model, 'BasketItem');
    expect(fieldType(model, 'Order', 'items')).toEqual({
      kind: 'array',
      item: { kind: 'object', shape: orderItem },
    });
    expect(fieldType(model, 'Basket', 'first')).toEqual({ kind: 'object', shape: basketItem });
    expect(fieldType(model, 'Basket', 'last')).toEqual({ kind: 'object', shape: orderItem });
  });

  it('reads a class of the input before a class of the JDK of the same name', () => {
    const { model, losses } = read(
      'class Booking { Period period; List<Date> dates; }\nclass Period { LocalDate start; }\nclass Date { int day; }',
    );
    expect(losses).toEqual([]);
    expect(fieldType(model, 'Booking', 'period')).toEqual({
      kind: 'object',
      shape: shape(model, 'Period'),
    });
    expect(fieldType(model, 'Booking', 'dates')).toEqual({
      kind: 'array',
      item: { kind: 'object', shape: shape(model, 'Date') },
    });
  });

  it('keeps apart two classes whose names only differ after 64 characters', () => {
    const long = 'A'.repeat(64);
    const { model } = read(
      `class Root { ${long}One one; ${long}Two two; }\nclass ${long}One { int a; }\nclass ${long}Two { String b; }`,
    );
    expect(model.shapes).toHaveLength(3);
    const [one, two] = [model.shapes[1], model.shapes[2]];
    expect(one?.name).not.toBe(two?.name);
    expect(fieldType(model, 'Root', 'one')).toEqual({ kind: 'object', shape: one });
    expect(fieldType(model, 'Root', 'two')).toEqual({ kind: 'object', shape: two });
    for (const item of model.shapes) expect(item.name.length).toBeLessThanOrEqual(64);
  });

  it('leaves a broken line out and reads the rest (spec A12)', () => {
    const { model, losses } = read('class A {\n  int a;\n  int b = ;\n  String c\n  int d;\n}');
    expect(losses).toContainEqual({ kind: 'unreadable', line: 3 });
    expect(shape(model, 'A').fields.map((f) => f.key)).toContain('a');
  });

  it('says what it does not read: interfaces, annotation types', () => {
    const { losses } = read('class A { int a; } interface Shape { int area(); } @interface Tag {}');
    expect(losses).toEqual([
      { kind: 'unsupported', name: 'Shape' },
      { kind: 'unsupported', name: 'Tag' },
    ]);
  });

  it('finds no declaration in methods alone, or in enums alone (E8)', () => {
    expect(readError('public void run() { }').code).toBe('no-declaration');
    // The word `class` in a comment changes nothing.
    expect(readError('// one class\nint a = ;').code).toBe('no-declaration');
    expect(readError('enum A { X }').code).toBe('no-declaration');
    expect(readError('').code).toBe('no-declaration');
  });

  it('says where a declaration it cannot read is broken', () => {
    const error = readError('package a;\n\nclass {\n  int a;\n');
    expect(error.code).toBe('invalid-source');
    expect(error.details.position?.line).toBeGreaterThanOrEqual(3);
  });

  it('keeps to the limits: depth, classes, fields', () => {
    const deep = `class A { ${'List<'.repeat(200)}String${' >'.repeat(200)} a; }`;
    expect(readError(deep).code).toBe('too-deep');
    // Written `>>>>`, the same limit is met, not a line left out.
    const shifts = `class A { ${'List<'.repeat(200)}String${'>'.repeat(200)} a; int b; }`;
    expect(readError(shifts).code).toBe('too-deep');
    const classes = Array.from({ length: 501 }, (_, index) => `class C${String(index)} {}`);
    expect(readError(classes.join('\n')).code).toBe('too-many-classes');
    const fields = Array.from({ length: 2_001 }, (_, index) => `int f${String(index)};`);
    expect(readError(`class A { ${fields.join(' ')} }`).code).toBe('too-many-fields');
    let nested = 'int a;';
    for (let level = 0; level < 100; level += 1) nested = `class N${String(level)} { ${nested} }`;
    expect(readError(nested).code).toBe('too-deep');
  });

  it('reads a large input in linear time', () => {
    const classes = Array.from(
      { length: 400 },
      (_, index) => `class C${String(index)} { int a; String b; List<C${String(index)}> c; }`,
    );
    const start = performance.now();
    expect(read(classes.join('\n')).model.shapes).toHaveLength(400);
    expect(performance.now() - start).toBeLessThan(timeLimit(2_000));
  });

  it('goes there and back: Java, example JSON, then types again', () => {
    const first = read(ORDER_JAVA).model;
    const [file] = new ExampleEmitter().emitFiles(first, EXAMPLE_DEFAULTS);
    const analysis = analyzeJson(file?.content ?? '');
    if (analysis.status !== 'valid') throw new Error('invalid example');
    const again = new TypeInferrer(new Set(), {}).infer(analysis.root, 'Order');
    expect(again.shapes.map((item) => item.fields.map((f) => f.key))).toEqual([
      ['id', 'created_at', 'customerEmail', 'status', 'total', 'lines', 'note'],
      ['sku', 'quantity', 'unitPrice'],
    ]);
  });
});
