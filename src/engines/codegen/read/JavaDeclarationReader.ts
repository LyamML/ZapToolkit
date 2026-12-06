import type { SyntaxNode } from '@lezer/common';
import { parser } from '@lezer/java';

import { clipped } from '../NameResolver';
import type { TypeRef } from '../TypeModel';
import { DeclarationModelBuilder } from './DeclarationModelBuilder';
import {
  LineIndex,
  LossLog,
  SourceReadError,
  type Declaration,
  type DeclarationKind,
  type DeclarationReader,
  type FieldDeclaration,
  type SourceRead,
  type SourceReadLimits,
  type SourceReadOptions,
  type TypeExpr,
} from './Declarations';

const type = (ref: TypeRef): TypeExpr => ({ kind: 'type', type: ref });
const NULL = type({ kind: 'null' });
const ANY = type({ kind: 'unknown', reason: { kind: 'any' } });
const nullable = (expression: TypeExpr): TypeExpr => ({
  kind: 'union',
  members: [expression, NULL],
});

/** Primitive types: never `null`. */
const PRIMITIVES: Readonly<Record<string, TypeRef>> = {
  byte: { kind: 'integer', range: 'int8' },
  short: { kind: 'integer', range: 'int16' },
  int: { kind: 'integer' },
  long: { kind: 'integer', range: 'int64' },
  float: { kind: 'number', precision: 'single' },
  double: { kind: 'number' },
  boolean: { kind: 'boolean' },
  char: { kind: 'string' },
};

/** Classes of the JDK (and of Jackson / Gson for raw JSON) a value of a JSON maps to. */
const KNOWN: ReadonlyMap<string, TypeRef> = new Map<string, TypeRef>([
  ['String', { kind: 'string' }],
  ['CharSequence', { kind: 'string' }],
  ['Character', { kind: 'string' }],
  ['Byte', { kind: 'integer', range: 'int8' }],
  ['Short', { kind: 'integer', range: 'int16' }],
  ['Integer', { kind: 'integer' }],
  ['Long', { kind: 'integer', range: 'int64' }],
  ['BigInteger', { kind: 'integer', range: 'big' }],
  ['Float', { kind: 'number', precision: 'single' }],
  ['Double', { kind: 'number' }],
  ['Number', { kind: 'number' }],
  ['BigDecimal', { kind: 'number', precision: 'decimal' }],
  ['Boolean', { kind: 'boolean' }],
  ['UUID', { kind: 'string', format: 'uuid' }],
  ['URI', { kind: 'string', format: 'uri' }],
  ['URL', { kind: 'string', format: 'uri' }],
  ['LocalDate', { kind: 'string', format: 'date' }],
  // Written with their offset (or in UTC): a full date-time.
  ['Instant', { kind: 'string', format: 'date-time' }],
  ['OffsetDateTime', { kind: 'string', format: 'date-time' }],
  ['ZonedDateTime', { kind: 'string', format: 'date-time' }],
  ['Date', { kind: 'string', format: 'date-time' }],
  ['Timestamp', { kind: 'string', format: 'date-time' }],
  // No offset: not a `date-time` of JSON Schema, so a plain string.
  ['LocalDateTime', { kind: 'string' }],
  ['LocalTime', { kind: 'string' }],
  ['Duration', { kind: 'string' }],
  ['Period', { kind: 'string' }],
  ['Object', { kind: 'unknown', reason: { kind: 'any' } }],
  ['JsonNode', { kind: 'unknown', reason: { kind: 'any' } }],
  ['ObjectNode', { kind: 'unknown', reason: { kind: 'any' } }],
  ['JsonElement', { kind: 'unknown', reason: { kind: 'any' } }],
  ['JsonObject', { kind: 'unknown', reason: { kind: 'any' } }],
]);

const LISTS = new Set([
  'List',
  'ArrayList',
  'LinkedList',
  'Collection',
  'Iterable',
  'Set',
  'HashSet',
  'LinkedHashSet',
  'TreeSet',
  'SortedSet',
  'Queue',
  'Deque',
  'ArrayDeque',
]);

const MAPS = new Set([
  'Map',
  'HashMap',
  'LinkedHashMap',
  'TreeMap',
  'SortedMap',
  'ConcurrentMap',
  'ConcurrentHashMap',
  'Hashtable',
  'EnumMap',
]);

const OPTIONAL_PRIMITIVES: Readonly<Record<string, TypeRef>> = {
  OptionalInt: { kind: 'integer' },
  OptionalLong: { kind: 'integer', range: 'int64' },
  OptionalDouble: { kind: 'number' },
};

/** Annotations that say a value may be `null`, whatever their package. */
const NULLABLE = new Set(['Nullable', 'CheckForNull']);

/** Annotations read, or that change nothing to the JSON: not said in the losses. */
const SILENT = new Set([
  'JsonProperty',
  'SerializedName',
  'JsonIgnore',
  'Expose',
  'Since',
  'Until',
  'NonNull',
  'Nonnull',
  'NotNull',
  'Override',
  'Deprecated',
  'SuppressWarnings',
  'FunctionalInterface',
  'SafeVarargs',
  ...NULLABLE,
]);

const OBJECT_METHODS = new Set(['equals', 'hashCode', 'toString']);

const TYPE_NODES = new Set([
  'PrimitiveType',
  'TypeName',
  'ScopedTypeName',
  'GenericType',
  'ArrayType',
  'Wildcard',
  'AnnotatedType',
]);

const DECLARATIONS = new Set(['ClassDeclaration', 'RecordDeclaration', 'EnumDeclaration']);
const NOT_READ = new Set(['InterfaceDeclaration', 'AnnotationTypeDeclaration']);
const SKIPPED = new Set([
  'PackageDeclaration',
  'ImportDeclaration',
  'LineComment',
  'BlockComment',
  ';',
  '{',
  '}',
  ',',
  'ConstructorDeclaration',
  'StaticInitializer',
  'Block',
]);

/** A Java type with what the field it is written on needs to know. */
interface JavaType {
  readonly expression: TypeExpr;
  /** `int`, `boolean`…: never `null`. */
  readonly primitive: boolean;
  /** `Optional<T>`: the field may be missing. */
  readonly optional: boolean;
}

function* children(node: SyntaxNode): Generator<SyntaxNode> {
  for (let child = node.firstChild; child !== null; child = child.nextSibling) yield child;
}

/** The text of a Java string literal: quotes taken off, escapes read. */
export function javaString(literal: string): string {
  const body = literal.slice(1, -1);
  return body.replace(/\\(u+[0-9a-fA-F]{4}|[0-7]{1,3}|.)/g, (_match, escape: string) => {
    if (escape.startsWith('u')) return String.fromCharCode(parseInt(escape.slice(-4), 16));
    if (/^[0-7]/.test(escape)) return String.fromCharCode(parseInt(escape, 8));
    const simple: Readonly<Record<string, string>> = {
      n: '\n',
      t: '\t',
      r: '\r',
      b: '\b',
      f: '\f',
      s: ' ',
    };
    return simple[escape] ?? escape;
  });
}

/**
 * Reads Java declarations (classes, records, enums, Lombok, Jackson and Gson annotations)
 * with the Lezer grammar, which builds a syntax tree and runs nothing. A member it cannot
 * read is left out and said in the losses; methods are named, never translated.
 */
export class JavaDeclarationReader implements DeclarationReader {
  read(text: string, options: SourceReadOptions, limits: SourceReadLimits): SourceRead {
    return new JavaReading(text, options, limits).read();
  }
}

class JavaReading {
  private readonly losses = new LossLog();
  private readonly lines: LineIndex;
  private readonly declarations: Declaration[] = [];
  private readonly counts: Record<DeclarationKind, number> = {
    class: 0,
    record: 0,
    interface: 0,
    type: 0,
    enum: 0,
  };
  private firstError: number | undefined;

  constructor(
    private readonly text: string,
    private readonly options: SourceReadOptions,
    private readonly limits: SourceReadLimits,
  ) {
    this.lines = new LineIndex(text);
  }

  read(): SourceRead {
    const program = parser.parse(this.text).topNode;
    for (const node of children(program)) {
      if (DECLARATIONS.has(node.name)) this.declaration(node, 0, new Set());
      else this.other(node);
    }
    if (this.counts.class + this.counts.record === 0) {
      // Something that looks like a declaration but could not be read: say where.
      if (this.firstError !== undefined && /\b(?:class|record|enum)\b/.test(this.text)) {
        throw new SourceReadError('invalid-source', {
          position: this.lines.position(this.firstError),
        });
      }
      throw new SourceReadError('no-declaration');
    }
    const model = new DeclarationModelBuilder(this.losses, this.limits).build(this.declarations);
    return { model, losses: this.losses.losses, counts: { ...this.counts } };
  }

  private source(node: SyntaxNode): string {
    return this.text.slice(node.from, node.to);
  }

  /** Something that is no declaration: skipped, said if Zap does not read it or if broken. */
  private other(node: SyntaxNode): void {
    if (SKIPPED.has(node.name)) return;
    if (NOT_READ.has(node.name)) {
      const name = node.getChild('Definition') ?? node.getChild('Identifier');
      this.losses.add({
        kind: 'unsupported',
        name: name === null ? node.name : clipped(this.source(name)),
      });
      return;
    }
    const error = this.errorIn(node);
    if (error !== undefined) this.unreadable(error);
  }

  private unreadable(offset: number): void {
    this.firstError ??= offset;
    this.losses.add({ kind: 'unreadable', line: this.lines.position(offset).line });
  }

  /**
   * Where the first syntax error of a node is, if any. `>>` closing two generics is read
   * as a shift by the grammar, with an error inside the type arguments, but the types are
   * right: an error inside type arguments does not count.
   */
  private errorIn(node: SyntaxNode): number | undefined {
    const stack: SyntaxNode[] = [node];
    for (let current = stack.pop(); current !== undefined; current = stack.pop()) {
      if (current.type.isError) return current.from;
      if (current.name === 'TypeArguments') continue;
      for (let child = current.lastChild; child !== null; child = child.prevSibling) {
        stack.push(child);
      }
    }
    return undefined;
  }

  private declaration(node: SyntaxNode, depth: number, outer: ReadonlySet<string>): void {
    if (depth > this.limits.maxDepth) throw new SourceReadError('too-deep');
    const definition = node.getChild('Definition');
    if (definition === null) {
      this.unreadable(this.errorIn(node) ?? node.from);
      return;
    }
    const name = clipped(this.source(definition));
    this.classAnnotations(node.getChild('Modifiers'));
    if (node.name === 'EnumDeclaration') {
      this.enumeration(node, name, depth, outer);
      return;
    }
    const scope = new Set(outer);
    const parameters = node.getChild('TypeParameters');
    for (const parameter of parameters?.getChildren('TypeParameter') ?? []) {
      const parameterName = parameter.getChild('Definition');
      if (parameterName !== null) scope.add(this.source(parameterName));
    }
    const fields: FieldDeclaration[] = [];
    if (node.name === 'RecordDeclaration') {
      this.counts.record += 1;
      for (const component of node.getChild('RecordHeader')?.getChildren('RecordComponent') ?? []) {
        this.field(component, component.getChildren('Definition'), depth, scope, fields);
      }
    } else {
      this.counts.class += 1;
    }
    const superclass = node.getChild('Superclass');
    const parentNode = superclass === null ? undefined : this.typeNodeIn(superclass);
    const parent = parentNode === undefined ? undefined : this.simpleName(parentNode);
    // Declared before the classes it holds, so that it comes first in the model.
    const declaration: Declaration =
      parent === undefined
        ? { kind: 'class', name, fields }
        : { kind: 'class', name, parent, fields };
    this.declarations.push(declaration);
    const body = node.getChild('ClassBody') ?? node.getChild('RecordBody');
    if (body !== null) this.members(body, depth, scope, fields);
  }

  private enumeration(
    node: SyntaxNode,
    name: string,
    depth: number,
    scope: ReadonlySet<string>,
  ): void {
    this.counts.enum += 1;
    const body = node.getChild('EnumBody');
    const values: string[] = [];
    for (const constant of body?.getChildren('EnumConstant') ?? []) {
      const definition = constant.getChild('Definition');
      if (definition === null) continue;
      const renamed = this.annotations(constant.getChild('Modifiers')).key;
      values.push(renamed ?? this.source(definition));
    }
    this.declarations.push({ kind: 'enum', name, values });
    const declarations = body?.getChild('EnumBodyDeclarations');
    if (declarations !== null && declarations !== undefined) {
      this.members(declarations, depth, scope, []);
    }
  }

  private members(
    body: SyntaxNode,
    depth: number,
    scope: ReadonlySet<string>,
    fields: FieldDeclaration[],
  ): void {
    const methods: string[] = [];
    for (const member of children(body)) {
      if (member.name === 'FieldDeclaration') {
        const error = this.errorIn(member);
        if (error === undefined) {
          const declarators = member
            .getChildren('VariableDeclarator')
            .map((declarator) => declarator.getChild('Definition'))
            .filter((definition) => definition !== null);
          this.field(member, declarators, depth, scope, fields);
        } else {
          this.unreadable(error);
        }
      } else if (member.name === 'MethodDeclaration') {
        const definition = member.getChild('Definition');
        if (definition !== null) methods.push(this.source(definition));
      } else if (DECLARATIONS.has(member.name)) {
        this.declaration(member, depth + 1, scope);
      } else {
        this.other(member);
      }
    }
    const names = new Set(fields.map((field) => field.sourceName ?? field.key));
    for (const method of methods) {
      if (!OBJECT_METHODS.has(method) && !isAccessor(method, names)) {
        this.losses.add({ kind: 'method', name: clipped(method) });
      }
    }
  }

  /** The fields of a field declaration (`int a, b;`) or of a record component. */
  private field(
    node: SyntaxNode,
    definitions: readonly SyntaxNode[],
    depth: number,
    scope: ReadonlySet<string>,
    fields: FieldDeclaration[],
  ): void {
    const modifiers = node.getChild('Modifiers');
    if (modifiers?.getChild('static') != null || modifiers?.getChild('transient') != null) {
      return;
    }
    const annotations = this.annotations(modifiers);
    if (annotations.ignored) return;
    const typeNode = this.typeNodeIn(node);
    if (typeNode === undefined) {
      this.unreadable(node.from);
      return;
    }
    const javaType = this.javaType(typeNode, depth, scope);
    for (const definition of definitions) {
      const name = this.source(definition);
      let expression = javaType.expression;
      // `int values[]`: the brackets after the name.
      const dimensions = definition.parent?.getChildren('Dimension').length ?? 0;
      for (let index = 0; index < dimensions; index += 1) {
        expression = { kind: 'array', item: expression };
      }
      const optional = javaType.optional && this.options.optionalAsOptional;
      const mayBeNull =
        annotations.nullable ||
        (javaType.optional && !this.options.optionalAsOptional) ||
        (!javaType.primitive && !javaType.optional && this.options.nullableObjects);
      if (mayBeNull) expression = nullable(expression);
      const key = annotations.key ?? name;
      fields.push(
        key === name
          ? { key, type: expression, optional }
          : { key, sourceName: name, type: expression, optional },
      );
    }
  }

  /** The annotations of a member: its JSON name, ignored, nullable; others said lost. */
  private annotations(modifiers: SyntaxNode | null): {
    key?: string;
    ignored: boolean;
    nullable: boolean;
  } {
    let key: string | undefined;
    let ignored = false;
    let nullable = false;
    for (const annotation of this.annotationNodes(modifiers)) {
      const name = this.annotationName(annotation);
      const argument = this.annotationValue(annotation);
      if (name === 'JsonProperty' || name === 'SerializedName') {
        if (argument !== undefined && argument !== '') key = argument;
      } else if (name === 'JsonIgnore') {
        ignored = !/\bfalse\b/.test(this.source(annotation));
      } else if (NULLABLE.has(name)) {
        nullable = true;
      } else if (!SILENT.has(name) && !name.startsWith('Json')) {
        this.losses.add({ kind: 'annotation', name: `@${clipped(name)}` });
      }
    }
    return key === undefined ? { ignored, nullable } : { key, ignored, nullable };
  }

  /** Lombok, JPA…: said lost. Jackson's and Gson's change nothing Zap writes. */
  private classAnnotations(modifiers: SyntaxNode | null): void {
    for (const annotation of this.annotationNodes(modifiers)) {
      const name = this.annotationName(annotation);
      if (!SILENT.has(name) && !name.startsWith('Json')) {
        this.losses.add({ kind: 'annotation', name: `@${clipped(name)}` });
      }
    }
  }

  private annotationNodes(modifiers: SyntaxNode | null): SyntaxNode[] {
    if (modifiers === null) return [];
    return [...children(modifiers)].filter(
      (node) => node.name === 'Annotation' || node.name === 'MarkerAnnotation',
    );
  }

  /** `@javax.annotation.Nullable` is `Nullable`. */
  private annotationName(annotation: SyntaxNode): string {
    const name = annotation.getChild('Identifier') ?? annotation.getChild('ScopedIdentifier');
    if (name === null) return '';
    const text = this.source(name);
    return text.slice(text.lastIndexOf('.') + 1);
  }

  /** The string of `@X("a")` or `@X(value = "a")`. */
  private annotationValue(annotation: SyntaxNode): string | undefined {
    const list = annotation.getChild('AnnotationArgumentList');
    if (list === null) return undefined;
    let literal = list.getChild('StringLiteral');
    for (const pair of list.getChildren('ElementValuePair')) {
      const key = pair.getChild('Identifier');
      if (key !== null && this.source(key) === 'value') literal = pair.getChild('StringLiteral');
    }
    return literal === null ? undefined : javaString(this.source(literal));
  }

  private typeNodeIn(node: SyntaxNode): SyntaxNode | undefined {
    for (const child of children(node)) if (TYPE_NODES.has(child.name)) return child;
    return undefined;
  }

  /** `java.util.List` is `List`; `Map<K, V>` is `Map`. */
  private simpleName(node: SyntaxNode): string {
    const base = node.name === 'GenericType' ? (node.firstChild ?? node) : node;
    const text = this.source(base);
    return clipped(text.slice(text.lastIndexOf('.') + 1).trim());
  }

  private javaType(node: SyntaxNode, depth: number, scope: ReadonlySet<string>): JavaType {
    if (depth > this.limits.maxDepth) throw new SourceReadError('too-deep');
    const plain = (expression: TypeExpr): JavaType => ({
      expression,
      primitive: false,
      optional: false,
    });
    switch (node.name) {
      case 'PrimitiveType': {
        const primitive = PRIMITIVES[this.source(node)];
        return primitive === undefined
          ? plain(ANY)
          : { expression: type(primitive), primitive: true, optional: false };
      }
      case 'ArrayType':
        return plain(this.arrayType(node, depth, scope));
      case 'Wildcard':
      case 'AnnotatedType': {
        const inner = this.typeNodeIn(node);
        return inner === undefined ? plain(ANY) : this.javaType(inner, depth + 1, scope);
      }
      default:
        return this.namedType(node, depth, scope);
    }
  }

  private arrayType(node: SyntaxNode, depth: number, scope: ReadonlySet<string>): TypeExpr {
    const element = this.typeNodeIn(node);
    const dimensions = node.getChildren('Dimension').length;
    if (element === undefined) return ANY;
    // `byte[]` is written as a Base64 string by Jackson and Gson.
    if (element.name === 'PrimitiveType' && this.source(element) === 'byte' && dimensions === 1) {
      return type({ kind: 'string' });
    }
    let expression = this.javaType(element, depth + 1, scope).expression;
    for (let index = 0; index < dimensions; index += 1) {
      expression = { kind: 'array', item: expression };
    }
    return expression;
  }

  private namedType(node: SyntaxNode, depth: number, scope: ReadonlySet<string>): JavaType {
    const name = this.simpleName(node);
    const parts = node.getChild('TypeArguments');
    const typeArguments =
      parts === null ? [] : [...children(parts)].filter((child) => TYPE_NODES.has(child.name));
    const argument = (index: number): TypeExpr => {
      const child = typeArguments[index];
      if (child === undefined) return ANY;
      const inner = this.javaType(child, depth + 1, scope);
      // `Optional` inside a list: a value that may be `null`.
      return inner.optional ? nullable(inner.expression) : inner.expression;
    };
    const plain = (expression: TypeExpr): JavaType => ({
      expression,
      primitive: false,
      optional: false,
    });
    if (scope.has(name)) {
      this.losses.add({ kind: 'generic', name });
      return plain(type({ kind: 'unknown', reason: { kind: 'parameter', name } }));
    }
    const known = KNOWN.get(name);
    if (known !== undefined) return plain(type(known));
    if (LISTS.has(name)) return plain({ kind: 'array', item: argument(0) });
    if (MAPS.has(name)) return plain({ kind: 'map', value: argument(1) });
    if (name === 'Optional') return { expression: argument(0), primitive: false, optional: true };
    const optionalPrimitive = OPTIONAL_PRIMITIVES[name];
    if (optionalPrimitive !== undefined) {
      return { expression: type(optionalPrimitive), primitive: false, optional: true };
    }
    return plain({ kind: 'named', name });
  }
}

/** `getName`, `setName`, `isActive` of a field `name` or `active`. */
function isAccessor(method: string, fields: ReadonlySet<string>): boolean {
  const match = /^(?:get|set|is)([A-Z].*)$/.exec(method);
  const property = match?.[1];
  if (property === undefined) return false;
  return fields.has(property.charAt(0).toLowerCase() + property.slice(1));
}
