import { ZapError } from '../../shared/ZapError';
import type { TypeModel, TypeRef } from '../TypeModel';

/**
 * A type as a reader of code writes it, before the names are looked up: `Line` may be a
 * class, an enum, an alias, or a type the input does not declare. The builder resolves it.
 */
export type TypeExpr =
  /** Already known: a primitive, a date, an unknown type with its reason. */
  | { readonly kind: 'type'; readonly type: TypeRef }
  | { readonly kind: 'named'; readonly name: string }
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
}

/** What a reader found: classes and interfaces, enumerations, and aliases of a type. */
export type Declaration =
  | {
      readonly kind: 'class';
      readonly name: string;
      /** The class it extends, by name: its fields come first (inheritance flattened). */
      readonly parent?: string;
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
  /** A declaration that could not be read, by its first line (spec A12). */
  | { readonly kind: 'unreadable'; readonly line: number };

/** The kinds of declaration counted for the status line ("Java read · 2 records, 1 enum"). */
export type DeclarationKind = 'class' | 'record' | 'interface' | 'type' | 'enum';

export type DeclarationCounts = Readonly<Record<DeclarationKind, number>>;

/** "Reading the Java" (mockup): how nullable a field of an object type is. */
export interface SourceReadOptions {
  /** `Optional<T>` makes the field optional; unchecked, it may be `null`. */
  readonly optionalAsOptional: boolean;
  /** A field of an object type (`String`, `Integer`, a class) may be `null`. */
  readonly nullableObjects: boolean;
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
export interface SourcePosition {
  readonly line: number;
  readonly column: number;
}

export type SourceReadErrorCode =
  'no-declaration' | 'invalid-source' | 'too-deep' | 'too-many-classes' | 'too-many-fields';

/** Error raised by a reader of code; the converter turns it into its own. */
export class SourceReadError extends ZapError {
  declare readonly code: SourceReadErrorCode;

  constructor(
    code: SourceReadErrorCode,
    readonly details: { readonly count?: number; readonly position?: SourcePosition } = {},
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

/** Turns offsets into lines and columns; the line starts are found once. */
export class LineIndex {
  private readonly starts: number[] = [0];

  constructor(text: string) {
    for (let index = text.indexOf('\n'); index !== -1; index = text.indexOf('\n', index + 1)) {
      this.starts.push(index + 1);
    }
  }

  position(offset: number): SourcePosition {
    let low = 0;
    let high = this.starts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if ((this.starts[middle] ?? 0) <= offset) low = middle;
      else high = middle - 1;
    }
    return { line: low + 1, column: offset - (this.starts[low] ?? 0) + 1 };
  }
}
