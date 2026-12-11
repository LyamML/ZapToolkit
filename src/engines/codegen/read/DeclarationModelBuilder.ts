import type { Sample } from '../Sample';
import type { EnumType, Field, ObjectShape, TypeModel, TypeRef } from '../TypeModel';
import {
  SourceReadError,
  type Declaration,
  type FieldDeclaration,
  type LossLog,
  type SourceReadLimits,
  type TypeExpr,
} from './Declarations';

type ClassDeclaration = Extract<Declaration, { kind: 'class' }>;

/** The main type a reader names itself, with the name of a main type that is no class. */
export interface MainType {
  readonly type: TypeExpr;
  readonly name: string;
  /** The value the input gives for the whole example. */
  readonly example?: Sample;
}
type AliasDeclaration = Extract<Declaration, { kind: 'alias' }>;

interface OpenShape extends ObjectShape {
  readonly fields: Field[];
}

/** The types given to the parameters of a class, by parameter name. */
type Bindings = ReadonlyMap<string, TypeExpr>;

const ANY: TypeRef = { kind: 'unknown', reason: { kind: 'any' } };

/**
 * The parameters of a parent bound to the arguments the child gives it, themselves written
 * with the child's own bindings (`class A<T> extends B<List<T>>`, `C extends A<String>`).
 */
function bind(
  parameters: readonly string[],
  given: readonly TypeExpr[],
  outer: Bindings,
): Bindings {
  const bindings = new Map<string, TypeExpr>();
  parameters.forEach((parameter, index) => {
    const argument = given[index];
    if (argument !== undefined) bindings.set(parameter, substitute(argument, outer));
  });
  return bindings;
}

/** A type with each bound parameter replaced by its argument. */
function substitute(expression: TypeExpr, bindings: Bindings): TypeExpr {
  if (bindings.size === 0) return expression;
  switch (expression.kind) {
    case 'type': {
      const { type } = expression;
      if (type.kind !== 'unknown' || type.reason?.kind !== 'parameter') return expression;
      return bindings.get(type.reason.name) ?? expression;
    }
    case 'named':
      return expression.arguments === undefined
        ? expression
        : {
            ...expression,
            arguments: expression.arguments.map((item) => substitute(item, bindings)),
          };
    case 'array':
      return { kind: 'array', item: substitute(expression.item, bindings) };
    case 'map':
      return { kind: 'map', value: substitute(expression.value, bindings) };
    case 'union':
      return {
        kind: 'union',
        members: expression.members.map((item) => substitute(item, bindings)),
      };
  }
}

/**
 * Aliases resolved inside each other at most (`A` is `B`, `B` is `C`…): an alias adds no
 * nesting to the type, but each one is a step of the walk.
 */
const MAX_ALIAS_CHAIN = 1_000;

/** An alias met again while it is being resolved (`type A = B; type B = A`). */
const UNSUPPORTED: TypeRef = { kind: 'unknown', reason: { kind: 'unsupported' } };

/**
 * Builds the type model of declarations read from code (Java, TypeScript): one shape per
 * class, the fields of the classes it extends first, names looked up among the
 * declarations, a type the input does not declare kept as unknown and said in the losses.
 * Shapes may hold themselves or each other. The main type is the first class no other one
 * uses, or the first class (spec 2.3, point 2).
 */
export class DeclarationModelBuilder {
  private readonly classes = new Map<string, ClassDeclaration>();
  private readonly aliases = new Map<string, AliasDeclaration>();
  private readonly shapes = new Map<ClassDeclaration, OpenShape>();
  private readonly enums = new Map<string, EnumType>();
  private readonly resolvedAliases = new Map<AliasDeclaration, TypeRef>();
  private readonly resolving = new Set<AliasDeclaration>();
  /** Shapes another class uses: not the main type. */
  private readonly used = new Set<ObjectShape>();
  private fields = 0;

  constructor(
    private readonly losses: LossLog,
    private readonly limits: SourceReadLimits,
  ) {}

  /**
   * @param main the main type, when the input says it (the root of a JSON Schema); it may
   *   be no class at all (an array, a text). Missing, it is the first class no other uses.
   */
  build(declarations: readonly Declaration[], main?: MainType): TypeModel {
    const order: ClassDeclaration[] = [];
    const enums: EnumType[] = [];
    for (const declaration of declarations) {
      switch (declaration.kind) {
        case 'class':
          if (this.classes.has(declaration.name)) break;
          this.classes.set(declaration.name, declaration);
          order.push(declaration);
          if (order.length > this.limits.maxClasses) {
            throw new SourceReadError('too-many-classes', { count: order.length });
          }
          this.shapes.set(
            declaration,
            declaration.parameters === undefined || declaration.parameters.length === 0
              ? { name: declaration.name, fields: [] }
              : { name: declaration.name, fields: [], parameters: declaration.parameters },
          );
          break;
        case 'enum': {
          if (this.enums.has(declaration.name)) break;
          const enumeration = { name: declaration.name, values: declaration.values };
          this.enums.set(declaration.name, enumeration);
          if (enumeration.values.length > 0) enums.push(enumeration);
          break;
        }
        case 'alias':
          if (!this.aliases.has(declaration.name)) this.aliases.set(declaration.name, declaration);
          break;
      }
    }
    if (order.length === 0 && main === undefined) throw new SourceReadError('no-declaration');
    for (const declaration of order) this.fill(declaration);
    const shapes = order.map((declaration) => this.shapeOf(declaration));
    if (main !== undefined) {
      const type = this.resolve(main.type, 0);
      const example = main.example === undefined ? {} : { example: main.example };
      if (type.kind !== 'object') {
        return { root: type, shapes, enums, rootName: main.name, ...example };
      }
      return {
        root: type,
        shapes: [type.shape, ...shapes.filter((shape) => shape !== type.shape)],
        enums,
        rootName: type.shape.name,
        ...example,
      };
    }
    const root = shapes.find((shape) => !this.used.has(shape)) ?? shapes[0];
    if (root === undefined) throw new SourceReadError('no-declaration');
    return {
      root: { kind: 'object', shape: root },
      shapes: [root, ...shapes.filter((shape) => shape !== root)],
      enums,
      rootName: root.name,
    };
  }

  private shapeOf(declaration: ClassDeclaration): OpenShape {
    const shape = this.shapes.get(declaration);
    if (shape === undefined) throw new Error(`No shape for ${declaration.name}`);
    return shape;
  }

  /**
   * The fields of the class and of the classes it extends, those first; a key once. The
   * parameters of a generic parent are replaced by the arguments it is given
   * (`extends Base<String>`).
   */
  private fill(declaration: ClassDeclaration): void {
    const byKey = new Map<string, FieldDeclaration>();
    const met = new Set<ClassDeclaration>();
    // Each class after the classes it extends; at most one level per class (500).
    const visit = (current: ClassDeclaration, bindings: Bindings): void => {
      if (met.has(current)) return;
      met.add(current);
      for (const parent of current.parents ?? []) {
        const found = this.classes.get(parent.name);
        if (found === undefined) {
          this.losses.add({ kind: 'unknown-type', name: parent.name });
          continue;
        }
        visit(found, bind(found.parameters ?? [], parent.arguments ?? [], bindings));
      }
      // A class others extend is no main type either.
      if (current !== declaration) this.used.add(this.shapeOf(current));
      for (const field of current.fields) {
        byKey.set(
          field.key,
          bindings.size === 0 ? field : { ...field, type: substitute(field.type, bindings) },
        );
      }
    };
    visit(declaration, new Map());
    const shape = this.shapeOf(declaration);
    for (const field of byKey.values()) {
      this.fields += 1;
      if (this.fields > this.limits.maxFields) {
        throw new SourceReadError('too-many-fields', { count: this.fields });
      }
      const type = this.resolve(field.type, 0, shape);
      shape.fields.push({
        key: field.key,
        ...(field.sourceName === undefined ? {} : { sourceName: field.sourceName }),
        type,
        optional: field.optional,
        ...(field.example === undefined ? {} : { example: field.example }),
      });
    }
  }

  private resolve(expression: TypeExpr, depth: number, owner?: ObjectShape): TypeRef {
    if (depth > this.limits.maxDepth) throw new SourceReadError('too-deep');
    switch (expression.kind) {
      case 'type': {
        const { type } = expression;
        // A parameter of the class that holds the field: a target with generics keeps it.
        const parameter = type.kind === 'unknown' ? type.reason : undefined;
        return parameter?.kind === 'parameter' &&
          owner?.parameters?.includes(parameter.name) === true
          ? { kind: 'unknown', reason: { ...parameter, bound: true } }
          : type;
      }
      case 'array':
        return { kind: 'array', item: this.resolve(expression.item, depth + 1, owner) };
      case 'map':
        return { kind: 'map', value: this.resolve(expression.value, depth + 1, owner) };
      case 'union':
        return union(expression.members.map((member) => this.resolve(member, depth + 1, owner)));
      case 'named':
        return this.named(expression, depth, owner);
    }
  }

  private named(
    expression: Extract<TypeExpr, { kind: 'named' }>,
    depth: number,
    owner?: ObjectShape,
  ): TypeRef {
    const { name } = expression;
    const declaration = this.classes.get(name);
    if (declaration !== undefined) {
      const shape = this.shapeOf(declaration);
      if (shape !== owner) this.used.add(shape);
      const parameters = shape.parameters ?? [];
      if (parameters.length === 0) return { kind: 'object', shape };
      // `Page` without arguments: each parameter is an unknown type.
      const given = expression.arguments ?? [];
      const types = parameters.map((_, index) => {
        const argument = given[index];
        return argument === undefined ? ANY : this.resolve(argument, depth + 1, owner);
      });
      return { kind: 'object', shape, arguments: types };
    }
    const enumeration = this.enums.get(name);
    if (enumeration !== undefined) {
      return enumeration.values.length > 0 ? { kind: 'enum', enumeration } : { kind: 'string' };
    }
    const alias = this.aliases.get(name);
    if (alias !== undefined) return this.aliasType(alias, depth);
    this.losses.add({ kind: 'unknown-type', name });
    return { kind: 'unknown', reason: { kind: 'missing', name } };
  }

  private aliasType(alias: AliasDeclaration, depth: number): TypeRef {
    const known = this.resolvedAliases.get(alias);
    if (known !== undefined) return known;
    if (this.resolving.has(alias)) {
      this.losses.add({ kind: 'unsupported', name: alias.name });
      return UNSUPPORTED;
    }
    if (this.resolving.size >= MAX_ALIAS_CHAIN) throw new SourceReadError('too-complex');
    this.resolving.add(alias);
    // Shared by every class that uses it: a shape it names counts as used. An alias is no
    // level of nesting: only the types it holds are.
    const type = this.resolve(alias.type, depth);
    this.resolving.delete(alias);
    this.resolvedAliases.set(alias, type);
    return type;
  }
}

/** A declared union: flat, each type once, `null` last; one member is that member. */
export function union(members: readonly TypeRef[]): TypeRef {
  const flat: TypeRef[] = [];
  const seen = new Set<unknown>();
  const add = (member: TypeRef): void => {
    if (member.kind === 'union') {
      for (const inner of member.members) add(inner);
      return;
    }
    if (member.kind === 'null') {
      seen.add('null');
      return;
    }
    const key = identity(member);
    if (seen.has(key)) return;
    seen.add(key);
    flat.push(member);
  };
  for (const member of members) add(member);
  if (seen.has('null')) flat.push({ kind: 'null' });
  const [only] = flat;
  if (flat.length === 1 && only !== undefined) return only;
  if (flat.length === 0) return { kind: 'unknown', reason: { kind: 'unsupported' } };
  return { kind: 'union', members: flat, declared: true };
}

/** What makes two members the same: the shape or enum itself, or the scalar and its detail. */
function identity(type: TypeRef): unknown {
  switch (type.kind) {
    case 'object':
      // `Page<User> | Page<Order>` are two members.
      return type.arguments === undefined ? type.shape : type;
    case 'enum':
      return type.enumeration;
    case 'string':
      return `string:${type.format ?? ''}`;
    case 'integer':
      return `integer:${type.range ?? ''}`;
    case 'number':
      return `number:${type.precision ?? ''}`;
    case 'boolean':
    case 'null':
      return type.kind;
    default:
      // Arrays, dictionaries and unknown types are kept each time they appear.
      return type;
  }
}
