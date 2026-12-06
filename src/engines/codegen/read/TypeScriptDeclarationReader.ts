import type { SyntaxNode } from '@lezer/common';
import { parser as javascript } from '@lezer/javascript';

import { LineIndex } from '../../json/LineIndex';
import { clipped, pascalCase } from '../NameResolver';
import type { TypeRef } from '../TypeModel';
import { DeclarationModelBuilder } from './DeclarationModelBuilder';
import {
  LossLog,
  SourceReadError,
  type Declaration,
  type DeclarationKind,
  type DeclarationReader,
  type FieldDeclaration,
  type ParentDeclaration,
  type SourceRead,
  type SourceReadLimits,
  type SourceReadOptions,
  type TypeExpr,
} from './Declarations';
import { children, firstError, stringValue, withoutComments } from './SyntaxTree';
import { UniqueNames } from './UniqueNames';

const parser = javascript.configure({ dialect: 'ts' });

const type = (ref: TypeRef): TypeExpr => ({ kind: 'type', type: ref });
const NULL = type({ kind: 'null' });
const ANY = type({ kind: 'unknown', reason: { kind: 'any' } });
const UNSUPPORTED = type({ kind: 'unknown', reason: { kind: 'unsupported' } });

/** Names TypeScript gives its own types. */
const BUILT_IN: ReadonlyMap<string, TypeExpr> = new Map([
  ['string', type({ kind: 'string' })],
  ['String', type({ kind: 'string' })],
  ['number', type({ kind: 'number' })],
  ['Number', type({ kind: 'number' })],
  ['bigint', type({ kind: 'integer', range: 'big' })],
  ['boolean', type({ kind: 'boolean' })],
  ['Boolean', type({ kind: 'boolean' })],
  // `JSON.stringify` writes a `Date` as an ISO date-time.
  ['Date', type({ kind: 'string', format: 'date-time' })],
  ['null', NULL],
  ['undefined', NULL],
  ['any', ANY],
  ['unknown', ANY],
  ['object', ANY],
  ['Object', ANY],
  ['never', UNSUPPORTED],
]);

const LISTS = new Set(['Array', 'ReadonlyArray', 'Set', 'ReadonlySet']);
const MAPS = new Set(['Record', 'Map', 'ReadonlyMap']);
/** `Readonly<T>`, `NonNullable<T>`: the type itself, as far as JSON goes. */
const SAME = new Set(['Readonly', 'NonNullable', 'Required']);

const DECLARATIONS = new Set([
  'InterfaceDeclaration',
  'TypeAliasDeclaration',
  'EnumDeclaration',
  'ClassDeclaration',
]);
const SKIPPED = new Set(['ImportDeclaration', 'LineComment', 'BlockComment', ';', '{', '}', ',']);
/** Nodes of a type made of others: `A | B`, `(A)`. */
const PUNCTUATION = new Set(['LogicOp', '(', ')', '[', ']', '<', '>', ',', '.']);

const OBJECT_PUNCTUATION = new Set(['{', '}', ';', ',']);
/** Parts of a tuple the grammar reads with an error, and that are right. */
const TUPLE_PARTS = new Set(['Label', 'TypeName']);

/**
 * Reads TypeScript declarations (interfaces, `type` aliases, enums, classes) with the Lezer
 * grammar, which builds a syntax tree and runs nothing. Computed types (`Partial`, `keyof`,
 * conditional types, functions) become unknown types, said in the losses (spec A11).
 */
export class TypeScriptDeclarationReader implements DeclarationReader {
  read(text: string, _options: SourceReadOptions, limits: SourceReadLimits): SourceRead {
    return new TypeScriptReading(text, limits).read();
  }
}

class TypeScriptReading {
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
  /** Names declared in the input, and those Zap gave inline objects and unions. */
  private readonly names = new UniqueNames();
  /** The name given to each type the input declares, by its name as written. */
  private readonly declared = new Map<string, string>();
  private firstError: number | undefined;
  private objects = 0;

  constructor(
    private readonly text: string,
    private readonly limits: SourceReadLimits,
  ) {
    this.lines = new LineIndex(text);
  }

  read(): SourceRead {
    const nodes: SyntaxNode[] = [];
    for (const node of children(parser.parse(withoutDefault(this.text)).topNode)) {
      const declaration = this.declarationIn(node);
      if (declaration === undefined) {
        this.other(node);
      } else {
        nodes.push(declaration);
        const name =
          declaration.getChild('TypeDefinition') ?? declaration.getChild('VariableDefinition');
        const written = name === null ? undefined : this.source(name);
        if (written !== undefined && !this.declared.has(written)) {
          this.declared.set(written, this.names.give(written));
        }
      }
    }
    for (const node of nodes) this.declaration(node);
    if (this.objects === 0) {
      const code = withoutComments(this.text);
      if (this.firstError !== undefined && /\b(?:interface|type|class)\b/.test(code)) {
        throw new SourceReadError('invalid-source', {
          position: this.lines.at(this.firstError),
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

  /** The declaration of a statement, through `export` and `declare`. */
  private declarationIn(node: SyntaxNode): SyntaxNode | undefined {
    if (DECLARATIONS.has(node.name)) return node;
    if (node.name !== 'ExportDeclaration' && node.name !== 'AmbientDeclaration') return undefined;
    for (const child of children(node)) if (DECLARATIONS.has(child.name)) return child;
    return undefined;
  }

  /** A statement that declares no type: skipped, said if broken or if a namespace. */
  private other(node: SyntaxNode): void {
    if (SKIPPED.has(node.name)) return;
    const namespace =
      node.name === 'NamespaceDeclaration' ? node : node.getChild('NamespaceDeclaration');
    if (namespace !== null) {
      // `namespace NS { … }`, `declare module "m" { … }`: their types are not read.
      const [keyword, name] = [namespace.firstChild, namespace.firstChild?.nextSibling];
      const words = [keyword, name].map((item) => (item == null ? '' : this.source(item)));
      this.losses.add({ kind: 'unsupported', name: clipped(words.join(' ').trim()) });
      return;
    }
    const error = firstError(node);
    if (error !== undefined) this.unreadable(error);
  }

  private unreadable(offset: number): void {
    this.firstError ??= offset;
    this.losses.add({ kind: 'unreadable', line: this.lines.at(offset).line });
  }

  private declaration(node: SyntaxNode): void {
    const definition = node.getChild('TypeDefinition') ?? node.getChild('VariableDefinition');
    if (definition === null) {
      this.unreadable(firstError(node) ?? node.from);
      return;
    }
    const name = this.declared.get(this.source(definition)) ?? clipped(this.source(definition));
    const parameters = this.parameters(node);
    const scope = new Set(parameters);
    switch (node.name) {
      case 'InterfaceDeclaration': {
        this.counts.interface += 1;
        const body = node.getChild('ObjectType');
        this.objectType(name, body, scope, this.interfaceParents(node, scope), parameters);
        break;
      }
      case 'ClassDeclaration':
        this.counts.class += 1;
        this.classDeclaration(node, name, scope, parameters);
        break;
      case 'EnumDeclaration':
        this.counts.enum += 1;
        this.enumeration(node, name);
        break;
      default:
        this.counts.type += 1;
        this.alias(node, name, scope, parameters);
    }
  }

  /** The names of `<T, U>`, in their order: unknown types inside the declaration. */
  private parameters(node: SyntaxNode): string[] {
    const list = node.getChild('TypeParamList');
    return list?.getChildren('TypeDefinition').map((item) => this.source(item)) ?? [];
  }

  /** `extends Base<string>, NS.Other`: each parent, by its last name, with its arguments. */
  private interfaceParents(node: SyntaxNode, scope: ReadonlySet<string>): ParentDeclaration[] {
    const parents: ParentDeclaration[] = [];
    for (let next = node.getChild('extends')?.nextSibling ?? null; next !== null;) {
      if (next.name === 'ObjectType') break;
      if (next.name === 'TypeName' || next.name === 'IndexedType') {
        parents.push({ name: this.parentName(next) });
      } else if (next.name === 'ParameterizedType') {
        const list = next.getChild('TypeArgList');
        parents.push({ name: this.parentName(next), arguments: this.typeArguments(list, scope) });
      } else if (next.name !== ',') {
        this.losses.add({ kind: 'unsupported', name: this.excerpt(next) });
      }
      next = next.nextSibling;
    }
    return parents;
  }

  /** The types of `<User, number>`. */
  private typeArguments(
    list: SyntaxNode | null,
    scope: ReadonlySet<string>,
    depth = 0,
  ): TypeExpr[] {
    if (list === null) return [];
    return this.members(list).map((child) => this.typeOf(child, depth + 1, scope, 'Item'));
  }

  private alias(
    node: SyntaxNode,
    name: string,
    scope: ReadonlySet<string>,
    parameters: readonly string[],
  ): void {
    const value = this.typeNodeAfter(node.getChild('Equals'));
    if (value === undefined) {
      this.unreadable(firstError(node) ?? node.from);
      return;
    }
    if (value.name === 'ObjectType' && !this.isDictionary(value)) {
      this.objectType(name, value, scope, [], parameters);
      return;
    }
    const values = this.literalStrings(value.name === 'UnionType' ? this.members(value) : []);
    if (values !== undefined) {
      this.declarations.push({ kind: 'enum', name, values });
      return;
    }
    this.declarations.push({ kind: 'alias', name, type: this.typeOf(value, 0, scope, name) });
  }

  private typeNodeAfter(node: SyntaxNode | null): SyntaxNode | undefined {
    for (let next = node?.nextSibling ?? null; next !== null; next = next.nextSibling) {
      if (next.name !== ';' && !next.type.isError) return next;
    }
    return undefined;
  }

  /** An interface, an object `type`, or an object written inline in a field. */
  private objectType(
    name: string,
    body: SyntaxNode | null,
    scope: ReadonlySet<string>,
    parents: readonly ParentDeclaration[],
    parameters: readonly string[],
    depth = 0,
  ): void {
    if (depth > this.limits.maxDepth) throw new SourceReadError('too-deep');
    this.countObject();
    const fields: FieldDeclaration[] = [];
    this.declarations.push(classOf(name, fields, parents, parameters));
    for (const member of body === null ? [] : children(body)) {
      switch (member.name) {
        case 'PropertyType':
          this.property(member, scope, fields, depth);
          break;
        case 'MethodType': {
          const method = member.getChild('PropertyDefinition');
          if (method !== null)
            this.losses.add({ kind: 'method', name: clipped(this.source(method)) });
          break;
        }
        case 'IndexSignature':
        case 'CallSignature':
        case 'ConstructSignature':
          this.losses.add({ kind: 'unsupported', name: this.excerpt(member) });
          break;
        default:
          this.other(member);
      }
    }
  }

  /** One more class or object, within the limit: said as soon as it is passed. */
  private countObject(): void {
    this.objects += 1;
    if (this.objects > this.limits.maxClasses) {
      throw new SourceReadError('too-many-classes', { count: this.objects });
    }
  }

  private classDeclaration(
    node: SyntaxNode,
    name: string,
    scope: ReadonlySet<string>,
    parameters: readonly string[],
  ): void {
    this.countObject();
    const fields: FieldDeclaration[] = [];
    const parentNode = node.getChild('extends')?.nextSibling ?? null;
    const parents: ParentDeclaration[] = [];
    if (parentNode !== null) {
      // `extends Base<T>`: the arguments follow the name.
      const list = parentNode.nextSibling?.name === 'TypeArgList' ? parentNode.nextSibling : null;
      parents.push(
        list === null
          ? { name: this.parentName(parentNode) }
          : { name: this.parentName(parentNode), arguments: this.typeArguments(list, scope) },
      );
    }
    this.declarations.push(classOf(name, fields, parents, parameters));
    for (const member of children(node.getChild('ClassBody') ?? node)) {
      if (member.name === 'PropertyDeclaration') {
        // A static or `#private` field is not written by `JSON.stringify`.
        if (
          member.getChild('static') !== null ||
          member.getChild('PrivatePropertyDefinition') !== null
        ) {
          continue;
        }
        this.property(member, scope, fields);
      } else if (member.name === 'MethodDeclaration') {
        const method = member.getChild('PropertyDefinition');
        const methodName = method === null ? '' : this.source(method);
        if (methodName === 'constructor') {
          this.parameterProperties(member.getChild('ParamList'), scope, fields);
        } else if (methodName !== '') {
          this.losses.add({ kind: 'method', name: clipped(methodName) });
        }
      } else if (member.name !== 'ClassDeclaration') {
        this.other(member);
      }
    }
  }

  /**
   * `constructor(public id: number, readonly name?: string)`: each parameter with `public`,
   * `private`, `protected` or `readonly` is a field.
   */
  private parameterProperties(
    list: SyntaxNode | null,
    scope: ReadonlySet<string>,
    fields: FieldDeclaration[],
  ): void {
    let declares = false;
    let field: { key: string; optional: boolean; type?: TypeExpr } | undefined;
    for (const child of list === null ? [] : children(list)) {
      if (child.name === 'Privacy' || child.name === 'readonly') {
        declares = true;
      } else if (child.name === 'VariableDefinition') {
        if (declares) field = { key: this.source(child), optional: false };
      } else if (child.name === 'Optional') {
        if (field !== undefined) field.optional = true;
      } else if (child.name === 'TypeAnnotation') {
        const typeNode = this.typeNodeAfter(child.firstChild);
        if (field !== undefined && typeNode !== undefined) {
          field.type = this.typeOf(typeNode, 0, scope, field.key);
        }
      } else if (child.prevSibling?.name === 'Equals') {
        if (field !== undefined) field.type ??= this.literalValue(child);
      } else if (child.name === ',' || child.name === ')') {
        if (field !== undefined) {
          fields.push({ key: field.key, type: field.type ?? ANY, optional: field.optional });
        }
        declares = false;
        field = undefined;
      }
    }
  }

  /** The type of a value a field starts with: `0`, `0.5`, `"a"`, `true`; unknown otherwise. */
  private literalValue(node: SyntaxNode): TypeExpr {
    switch (node.name) {
      case 'Number':
        return type(/^[\d_]+$/.test(this.source(node)) ? { kind: 'integer' } : { kind: 'number' });
      case 'String':
      case 'TemplateString':
        return type({ kind: 'string' });
      case 'BooleanLiteral':
        return type({ kind: 'boolean' });
      default:
        return ANY;
    }
  }

  private enumeration(node: SyntaxNode, name: string): void {
    const values: string[] = [];
    let numeric = false;
    for (const member of children(node.getChild('EnumBody') ?? node)) {
      // A name, not the string that gives a value (`A = "a"`).
      const isName = member.name === 'PropertyName' || member.name === 'String';
      if (isName && member.prevSibling?.name !== 'Equals') {
        const equals = member.nextSibling;
        const initializer = equals?.name === 'Equals' ? equals.nextSibling : null;
        if (initializer?.name === 'String') values.push(stringValue(this.source(initializer)));
        else numeric = true;
      }
    }
    // A numeric enum is written as its numbers; a mixed one as strings or numbers.
    const number = type({ kind: 'number' });
    this.declarations.push(
      !numeric
        ? { kind: 'enum', name, values }
        : values.length === 0
          ? { kind: 'alias', name, type: number }
          : {
              kind: 'alias',
              name,
              type: { kind: 'union', members: [type({ kind: 'string' }), number] },
            },
    );
  }

  private property(
    member: SyntaxNode,
    scope: ReadonlySet<string>,
    fields: FieldDeclaration[],
    depth = 0,
  ): void {
    // `[x: number, y?: number]`: a label or an element with `?` is no error.
    const error = firstError(member, TUPLE_PARTS);
    const keyNode =
      member.getChild('PropertyDefinition') ??
      member.getChild('String') ??
      member.getChild('Number');
    const annotation = member.getChild('TypeAnnotation');
    const typeNode = annotation === null ? undefined : this.typeNodeAfter(annotation.firstChild);
    if (error !== undefined || keyNode === null) {
      this.unreadable(error ?? member.from);
      return;
    }
    const key =
      keyNode.name === 'String' ? stringValue(this.source(keyNode)) : this.source(keyNode);
    const optional = member.getChild('Optional') !== null;
    if (typeNode === undefined) {
      // `count = 0`: the type of the value.
      const equals = member.getChild('Equals');
      const value = equals?.nextSibling ?? null;
      fields.push({ key, type: value === null ? ANY : this.literalValue(value), optional });
      return;
    }
    // `a: string | undefined` may be missing: optional, not `null`.
    const members = typeNode.name === 'UnionType' ? this.members(typeNode) : [typeNode];
    const defined = members.filter((item) => !this.isUndefined(item));
    if (defined.length === members.length) {
      fields.push({ key, type: this.typeOf(typeNode, depth, scope, key), optional });
      return;
    }
    const [only] = defined;
    fields.push({
      key,
      type:
        only === undefined
          ? ANY
          : defined.length === 1
            ? this.typeOf(only, depth, scope, key)
            : this.unionOf(defined, depth, scope, key),
      optional: true,
    });
  }

  private isUndefined(node: SyntaxNode): boolean {
    return node.name === 'TypeName' && this.source(node) === 'undefined';
  }

  /** `{ [key: string]: T }` alone: a dictionary. */
  private isDictionary(node: SyntaxNode): boolean {
    const members = [...children(node)].filter((child) => !OBJECT_PUNCTUATION.has(child.name));
    return members.length === 1 && members[0]?.name === 'IndexSignature';
  }

  /** `"a" | "b"`: the values of an enumeration; anything else gives nothing. */
  private literalStrings(members: readonly SyntaxNode[]): string[] | undefined {
    if (members.length < 2) return undefined;
    const values: string[] = [];
    for (const member of members) {
      const literal = member.name === 'LiteralType' ? member.firstChild : null;
      if (literal?.name !== 'String') return undefined;
      values.push(stringValue(this.source(literal)));
    }
    return values;
  }

  private isNullish(node: SyntaxNode): boolean {
    if (node.name === 'NullType') return true;
    return node.name === 'TypeName' && this.source(node) === 'undefined';
  }

  private members(node: SyntaxNode): SyntaxNode[] {
    return [...children(node)].filter((child) => !PUNCTUATION.has(child.name));
  }

  private typeOf(
    node: SyntaxNode,
    depth: number,
    scope: ReadonlySet<string>,
    hint: string,
  ): TypeExpr {
    if (depth > this.limits.maxDepth) throw new SourceReadError('too-deep');
    const inner = (child: SyntaxNode | undefined): TypeExpr =>
      child === undefined ? ANY : this.typeOf(child, depth + 1, scope, hint);
    switch (node.name) {
      case 'TypeName':
        return this.named(this.source(node), scope);
      case 'NullType':
        return NULL;
      case 'LiteralType':
        return this.literal(node);
      case 'TemplateType':
        return type({ kind: 'string' });
      case 'ParenthesizedType':
        return inner(this.members(node)[0]);
      case 'ArrayType':
        return { kind: 'array', item: inner(this.members(node)[0]) };
      case 'ReadonlyType':
        // `readonly string[]`: the array itself, as far as JSON goes.
        return inner(this.members(node).find((child) => child.name !== 'readonly'));
      case 'TupleType':
        return {
          kind: 'array',
          item: { kind: 'union', members: this.tupleTypes(node, depth, scope, hint) },
        };
      case 'UnionType':
        return this.unionOf(this.members(node), depth, scope, hint);
      case 'ParameterizedType':
        return this.parameterized(node, depth, scope, hint);
      case 'ObjectType':
        return this.inlineObject(node, depth, scope, hint);
      case 'IndexedType':
        // `Shapes.Circle`: a type of a namespace, by its last name.
        if (node.getChild('.') !== null && node.getChild('[') === null) {
          return this.named(this.lastName(node), scope);
        }
        break;
    }
    this.losses.add({ kind: 'unsupported', name: this.excerpt(node) });
    return UNSUPPORTED;
  }

  /** `"a" | "b"` is an enum named after the field; any other union is a union. */
  private unionOf(
    members: readonly SyntaxNode[],
    depth: number,
    scope: ReadonlySet<string>,
    hint: string,
  ): TypeExpr {
    const values = this.literalStrings(members.filter((member) => !this.isNullish(member)));
    if (values === undefined) {
      return {
        kind: 'union',
        members: members.map((member) => this.typeOf(member, depth + 1, scope, hint)),
      };
    }
    const enumeration = this.inlineEnum(hint, values);
    return members.some((member) => this.isNullish(member))
      ? { kind: 'union', members: [enumeration, NULL] }
      : enumeration;
  }

  /**
   * The types of the elements of a tuple, labels (`[x: number]`), optional elements
   * (`number?`) and a rest (`...boolean[]`) included: its items are any of them.
   */
  private tupleTypes(
    node: SyntaxNode,
    depth: number,
    scope: ReadonlySet<string>,
    hint: string,
  ): TypeExpr[] {
    const types: TypeExpr[] = [];
    let rest = false;
    for (const child of this.members(node)) {
      if (child.name === 'Label' || child.name === ':') continue;
      if (child.name === 'Spread') {
        rest = true;
        continue;
      }
      const element = this.typeOf(child, depth + 1, scope, hint);
      types.push(rest && element.kind === 'array' ? element.item : element);
      rest = false;
    }
    return types;
  }

  private named(written: string, scope: ReadonlySet<string>): TypeExpr {
    // `number?` of a tuple: the type itself.
    const name = written.endsWith('?') ? written.slice(0, -1).trim() : written;
    if (scope.has(name)) {
      this.losses.add({ kind: 'generic', name });
      return type({ kind: 'unknown', reason: { kind: 'parameter', name } });
    }
    // A type of the input is read before a type of TypeScript of the same name.
    const declared = this.declared.get(name);
    if (declared !== undefined) return { kind: 'named', name: declared };
    return BUILT_IN.get(name) ?? { kind: 'named', name: clipped(name) };
  }

  private literal(node: SyntaxNode): TypeExpr {
    switch (node.lastChild?.name) {
      case 'String':
        return type({ kind: 'string' });
      case 'BooleanLiteral':
        return type({ kind: 'boolean' });
      case 'Number':
        return type(
          /^[\d_]+$/.test(this.source(node.lastChild)) ? { kind: 'integer' } : { kind: 'number' },
        );
      default:
        return UNSUPPORTED;
    }
  }

  private parameterized(
    node: SyntaxNode,
    depth: number,
    scope: ReadonlySet<string>,
    hint: string,
  ): TypeExpr {
    const base = node.getChild('TypeName');
    const name = base === null ? '' : this.source(base);
    const list = node.getChild('TypeArgList');
    const typeArguments = list === null ? [] : this.members(list);
    const argument = (index: number): TypeExpr => {
      const child = typeArguments[index];
      return child === undefined ? ANY : this.typeOf(child, depth + 1, scope, hint);
    };
    const declared = this.declared.get(name);
    if (declared !== undefined) {
      // A generic declared in the input, with the types given to its parameters (spec A10).
      const given = typeArguments.map((_, index) => argument(index));
      return given.length === 0
        ? { kind: 'named', name: declared }
        : { kind: 'named', name: declared, arguments: given };
    }
    if (LISTS.has(name)) return { kind: 'array', item: argument(0) };
    if (MAPS.has(name)) return { kind: 'map', value: argument(1) };
    if (SAME.has(name)) return argument(0);
    this.losses.add({ kind: 'unsupported', name: this.excerpt(node) });
    return UNSUPPORTED;
  }

  /** `{ a: string }` in a field: a type named after the field (`Address` for `address`). */
  private inlineObject(
    node: SyntaxNode,
    depth: number,
    scope: ReadonlySet<string>,
    hint: string,
  ): TypeExpr {
    if (this.isDictionary(node)) {
      const signature = node.getChild('IndexSignature');
      const annotations = signature?.getChildren('TypeAnnotation') ?? [];
      const value = annotations[annotations.length - 1];
      const valueType = value === undefined ? undefined : this.typeNodeAfter(value.firstChild);
      return {
        kind: 'map',
        value: valueType === undefined ? ANY : this.typeOf(valueType, depth + 1, scope, hint),
      };
    }
    const name = this.freeName(pascalCase(hint, 'Item'));
    this.objectType(name, node, scope, [], [], depth + 1);
    return { kind: 'named', name };
  }

  private inlineEnum(hint: string, values: readonly string[]): TypeExpr {
    const name = this.freeName(pascalCase(hint, 'Value'));
    this.declarations.push({ kind: 'enum', name, values });
    return { kind: 'named', name };
  }

  private freeName(base: string): string {
    return this.names.give(base);
  }

  /** `NS.Foo` is `Foo`. */
  private lastName(node: SyntaxNode): string {
    const full = this.source(node);
    const generic = full.indexOf('<');
    const text = generic === -1 ? full : full.slice(0, generic);
    return text.slice(text.lastIndexOf('.') + 1).trim();
  }

  /** A parent's name: that of a type of the input, or as written. */
  private parentName(node: SyntaxNode): string {
    const written = this.lastName(node);
    return this.declared.get(written) ?? clipped(written);
  }

  /** A short excerpt of a type Zap does not read, for the losses. */
  private excerpt(node: SyntaxNode): string {
    const text = this.text
      .slice(node.from, Math.min(node.to, node.from + 200))
      .replace(/\s+/g, ' ')
      .trim();
    return text.length > 40 ? `${text.slice(0, 39)}…` : text;
  }
}

/**
 * `export default interface R` is TypeScript the grammar does not read: `default` is
 * blanked out, so that every place in the text stays where it is.
 */
function withoutDefault(text: string): string {
  return text.replace(/\bexport(\s+)default(?=\s+interface\b)/g, 'export$1       ');
}

/** A class or an interface, its parents and parameters only when it has some. */
function classOf(
  name: string,
  fields: FieldDeclaration[],
  parents: readonly ParentDeclaration[],
  parameters: readonly string[],
): Declaration {
  return {
    kind: 'class',
    name,
    ...(parents.length === 0 ? {} : { parents }),
    ...(parameters.length === 0 ? {} : { parameters }),
    fields,
  };
}
