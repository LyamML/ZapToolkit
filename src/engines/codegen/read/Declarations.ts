import type { JsonIssue } from '../../json/JsonParser';
import type { LineColumn } from '../../json/LineIndex';
import { ZapError } from '../../shared/ZapError';
import type { Sample } from '../Sample';
import type { TypeModel, TypeRef } from '../TypeModel';

/**
 * A type as a reader of code writes it, before the names are looked up: `Line` may be a
 * class, an enum, an alias, or a type the input does not declare. The builder resolves it.
 */
export type TypeExpr =
  /** Already known: a primitive, a date, an unknown type with its reason. */
  | { readonly kind: 'type'; readonly type: TypeRef }
  /** `arguments`: those of a generic (`Page<User>`), in the order of its parameters. */
  | { readonly kind: 'named'; readonly name: string; readonly arguments?: readonly TypeExpr[] }
  | { readonly kind: 'array'; readonly item: TypeExpr }
  | { readonly kind: 'map'; readonly value: TypeExpr }
  /** `null` is a member like any other (`{ kind: 'type', type: { kind: 'null' } }`). */
  | { readonly kind: 'union'; readonly members: readonly TypeExpr[] };

export interface FieldDeclaration {
  /** The key as the JSON writes it (`@JsonProperty`), or the field's own name. */
  readonly key: string;
  /** The field's own name, when the key differs. */
  readonly sourceName?: string;
  readonly type: TypeExpr;
  readonly optional: boolean;
  /** The value a JSON Schema gives the field, for the example JSON. */
  readonly example?: Sample;
}

/** A class extended, by name, with the types given to its parameters. */
export interface ParentDeclaration {
  readonly name: string;
  readonly arguments?: readonly TypeExpr[];
}

/** What a reader found: classes and interfaces, enumerations, and aliases of a type. */
export type Declaration =
  | {
      readonly kind: 'class';
      readonly name: string;
      /**
       * The classes it extends, with their arguments (`extends Base<String>`): their fields
       * come first (inheritance flattened), parameters replaced by the arguments.
       */
      readonly parents?: readonly ParentDeclaration[];
      /** Its type parameters (`T` of `Page<T>`), in their order. */
      readonly parameters?: readonly string[];
      readonly fields: readonly FieldDeclaration[];
    }
  | { readonly kind: 'enum'; readonly name: string; readonly values: readonly string[] }
  /** `type Id = string`: replaced by its type wherever it is used. */
  | { readonly kind: 'alias'; readonly name: string; readonly type: TypeExpr };

/**
 * What the conversion leaves out, said in one line under the result (spec 2.2, point 4).
 * Names only: the page writes the sentence in its own language.
 */
export type ReadLoss =
  /** A method, by name; accessors of a field and `equals` / `hashCode` / `toString` are not. */
  | { readonly kind: 'method'; readonly name: string }
  /** An annotation Zap does not use (`@Data`, `@Column`), with its `@`. */
  | { readonly kind: 'annotation'; readonly name: string }
  /** A type named but not declared in the input (spec A9). */
  | { readonly kind: 'unknown-type'; readonly name: string }
  /** A type parameter, written as an unknown type (spec A10). */
  | { readonly kind: 'generic'; readonly name: string }
  /** A declaration or a type Zap does not read: a Java interface, `Partial<User>` (A11). */
  | { readonly kind: 'unsupported'; readonly name: string }
  /**
   * A union the code declares (`string | number`), by its text, that the target language
   * writes as a loose type: the converter adds it for such a target only.
   */
  | { readonly kind: 'union'; readonly name: string }
  /** A declaration that could not be read, by its first line (spec A12). */
  | { readonly kind: 'unreadable'; readonly line: number }
  /** A keyword of a JSON Schema converted without it (`allOf`, `if`; spec E11). */
  | { readonly kind: 'keyword'; readonly name: string }
  /**
   * A `$ref` not followed: to another file or an address, never loaded (spec E12), or to an
   * anchor (`#node`), which Zap does not look up.
   */
  | { readonly kind: 'unfollowed-ref'; readonly name: string }
  /** A `$ref` inside the schema that points at nothing (`#/$defs/Nope`). */
  | { readonly kind: 'missing-ref'; readonly name: string };

/** The kinds of declaration counted for the status line ("Java read · 2 records, 1 enum"). */
export type DeclarationKind = 'class' | 'record' | 'interface' | 'type' | 'enum';

export type DeclarationCounts = Readonly<Record<DeclarationKind, number>>;

/** "Reading the Java" (mockup): how nullable a field of an object type is. */
export interface SourceReadOptions {
  /** `Optional<T>` makes the field optional; unchecked, it may be `null`. */
  readonly optionalAsOptional: boolean;
  /** A field of an object type (`String`, `Integer`, a class) may be `null`. */
  readonly nullableObjects: boolean;
  /** The name of a main type the input does not name itself (a JSON Schema without `title`). */
  readonly rootName?: string;
}

export const SOURCE_READ_DEFAULTS: SourceReadOptions = {
  optionalAsOptional: true,
  nullableObjects: false,
};

/** The limits a reader keeps to (D-055 § 3): the same as for a JSON. */
export interface SourceReadLimits {
  readonly maxDepth: number;
  readonly maxClasses: number;
  readonly maxFields: number;
}

export interface SourceRead {
  readonly model: TypeModel;
  readonly losses: readonly ReadLoss[];
  readonly counts: DeclarationCounts;
}

/** A place in the text, both counted from 1. */
export type SourcePosition = LineColumn;

export type SourceReadErrorCode =
  | 'no-declaration'
  | 'invalid-source'
  | 'too-deep'
  | 'too-many-classes'
  | 'too-many-fields'
  /** A JSON Schema whose JSON is broken: the fault, as for a JSON. */
  | 'invalid-json'
  /** A JSON Schema that is not one: no object, a `type` no schema has. */
  | 'invalid-schema'
  /** References that unfold into types too large to write (a "bomb" of `$ref`). */
  | 'too-complex';

/** Error raised by a reader of code; the converter turns it into its own. */
export class SourceReadError extends ZapError {
  declare readonly code: SourceReadErrorCode;

  constructor(
    code: SourceReadErrorCode,
    readonly details: {
      readonly count?: number;
      readonly position?: SourcePosition;
      readonly issue?: JsonIssue;
      /** The `type` no schema has, as written. */
      readonly name?: string;
    } = {},
  ) {
    super(`Source reader: ${code}`, code);
  }
}

/** A reader of one language, loaded with its grammar only when that language is pasted. */
export interface DeclarationReader {
  read(text: string, options: SourceReadOptions, limits: SourceReadLimits): SourceRead;
}

/** Most losses kept: the page shows three names and a count. */
const MAX_LOSSES = 1_000;

/** The losses of one reading, each said once, in the order met. */
export class LossLog {
  private readonly seen = new Set<string>();
  private readonly list: ReadLoss[] = [];

  add(loss: ReadLoss): void {
    const key =
      loss.kind === 'unreadable' ? `line:${String(loss.line)}` : `${loss.kind}:${loss.name}`;
    if (this.seen.has(key) || this.list.length >= MAX_LOSSES) return;
    this.seen.add(key);
    this.list.push(loss);
  }

  get losses(): readonly ReadLoss[] {
    return this.list;
  }
}
