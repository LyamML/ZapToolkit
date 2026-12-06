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
import { children, firstError, stringValue } from './SyntaxTree';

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
  private readonly taken = new Set<string>();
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
    for (const node of children(parser.parse(this.text).topNode)) {
      const declaration = this.declarationIn(node);
      if (declaration === undefined) {
        this.other(node);
      } else {
        nodes.push(declaration);
        const name =
          declaration.getChild('TypeDefinition') ?? declaration.getChild('VariableDefinition');
        if (name !== null) this.taken.add(clipped(this.source(name)));
      }
    }
    for (const node of nodes) this.declaration(node);
    if (this.objects === 0) {
      if (this.firstError !== undefined && /\b(?:interface|type|class)\b/.test(this.text)) {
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

  /** A statement that declares no type: skipped, said if broken. */
  private other(node: SyntaxNode): void {
    if (SKIPPED.has(node.name)) return;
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
    const name = clipped(this.source(definition));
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
        parents.push({ name: this.lastName(next) });
      } else if (next.name === 'ParameterizedType') {
        const list = next.getChild('TypeArgList');
        parents.push({ name: this.lastName(next), arguments: this.typeArguments(list, scope) });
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
    this.objects += 1;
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

  private classDeclaration(
    node: SyntaxNode,
    name: string,
    scope: ReadonlySet<string>,
    parameters: readonly string[],
  ): void {
    this.objects += 1;
    const fields: FieldDeclaration[] = [];
    const parentNode = node.getChild('extends')?.nextSibling ?? null;
    const parents: ParentDeclaration[] = [];
    if (parentNode !== null) {
      // `extends Base<T>`: the arguments follow the name.
      const list = parentNode.nextSibling?.name === 'TypeArgList' ? parentNode.nextSibling : null;
      parents.push(
        list === null
          ? { name: this.lastName(parentNode) }
          : { name: this.lastName(parentNode), arguments: this.typeArguments(list, scope) },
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
        if (methodName !== '' && methodName !== 'constructor') {
          this.losses.add({ kind: 'method', name: clipped(methodName) });
        }
      } else if (member.name !== 'ClassDeclaration') {
        this.other(member);
      }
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
    // A numeric enum is written as its numbers.
    this.declarations.push(
      numeric
        ? { kind: 'alias', name, type: type({ kind: 'number' }) }
        : { kind: 'enum', name, values },
    );
  }

  private property(
    member: SyntaxNode,
    scope: ReadonlySet<string>,
    fields: FieldDeclaration[],
    depth = 0,
  ): void {
    const error = firstError(member);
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
    fields.push({
      key,
      type: typeNode === undefined ? ANY : this.typeOf(typeNode, depth, scope, key),
      optional: member.getChild('Optional') !== null,
    });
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
      case 'TupleType':
        return {
          kind: 'array',
          item: { kind: 'union', members: this.members(node).map((member) => inner(member)) },
        };
      case 'UnionType': {
        const members = this.members(node);
        const values = this.literalStrings(members.filter((member) => !this.isNullish(member)));
        if (values === undefined) return { kind: 'union', members: members.map(inner) };
        const enumeration = this.inlineEnum(hint, values);
        return members.some((member) => this.isNullish(member))
          ? { kind: 'union', members: [enumeration, NULL] }
          : enumeration;
      }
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

  private named(name: string, scope: ReadonlySet<string>): TypeExpr {
    if (scope.has(name)) {
      this.losses.add({ kind: 'generic', name });
      return type({ kind: 'unknown', reason: { kind: 'parameter', name } });
    }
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
    if (LISTS.has(name)) return { kind: 'array', item: argument(0) };
    if (MAPS.has(name)) return { kind: 'map', value: argument(1) };
    if (SAME.has(name)) return argument(0);
    if (this.taken.has(name)) {
      // A generic declared in the input, with the types given to its parameters (spec A10).
      const given = typeArguments.map((_, index) => argument(index));
      return given.length === 0
        ? { kind: 'named', name }
        : { kind: 'named', name, arguments: given };
    }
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
    let name = clipped(base);
    for (let suffix = 2; this.taken.has(name); suffix += 1)
      name = `${clipped(base)}${String(suffix)}`;
    this.taken.add(name);
    return name;
  }

  /** `NS.Foo` is `Foo`. */
  private lastName(node: SyntaxNode): string {
    const full = this.source(node);
    const generic = full.indexOf('<');
    const text = generic === -1 ? full : full.slice(0, generic);
    return clipped(text.slice(text.lastIndexOf('.') + 1).trim());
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
