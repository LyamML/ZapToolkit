import type { Sample } from './Sample';

/** String formats recognised when every value of a field has them (spec 2.5). */
export type StringFormat = 'date-time' | 'date' | 'email' | 'uri' | 'uuid';

/**
 * How large an integer gets: missing for 32 bits, `int64` up to 2^63 − 1, `big` beyond.
 * The data only ever gives these three; a reader of code also gives the narrower Java
 * `short` (`int16`) and `byte` (`int8`), so that Java to Kotlin or C# keeps them.
 */
export type IntegerRange = 'int8' | 'int16' | 'int64' | 'big';

/**
 * How exact a decimal is: missing for a double, `single` for a Java or C# `float`,
 * `decimal` for an exact decimal (`BigDecimal`). Only a reader of code gives the last two.
 */
export type NumberPrecision = 'single' | 'decimal';

/**
 * Why a type is unknown when a reader of code wrote it. A type learnt from data has no
 * reason: the sample had no value to tell it from.
 */
export type UnknownReason =
  /** Declared as such: `Object`, `any`, `unknown`. Nothing to say. */
  | { readonly kind: 'any' }
  /** A type the input names but does not declare (`Address` not pasted, spec A9). */
  | { readonly kind: 'missing'; readonly name: string }
  /**
   * A type parameter of a generic declaration (`T` of `Page<T>`, spec A10). `bound` when the
   * shape that holds the field declares it: a language with generics writes it as is.
   */
  | { readonly kind: 'parameter'; readonly name: string; readonly bound?: true }
  /** A type Zap does not read: computed types, functions, intersections (spec A11). */
  | { readonly kind: 'unsupported' };

/** A set of text values: a Java or TypeScript `enum`, or a union of string literals. */
export interface EnumType {
  readonly name: string;
  /** The values as the JSON writes them, in their order; never empty. */
  readonly values: readonly string[];
}

/**
 * The type of a value, independent of any language. Emitters (TypeScript, JSON Schema,
 * Java, Kotlin…) turn it into code.
 */
export type TypeRef =
  | { readonly kind: 'string'; readonly format?: StringFormat }
  | { readonly kind: 'integer'; readonly range?: IntegerRange }
  | { readonly kind: 'number'; readonly precision?: NumberPrecision }
  | { readonly kind: 'boolean' }
  | { readonly kind: 'null' }
  /** Nothing to learn from (an empty array's items), or a type a reader could not tell. */
  | { readonly kind: 'unknown'; readonly reason?: UnknownReason }
  | { readonly kind: 'array'; readonly item: TypeRef }
  /** An object whose keys are data (ids, dates): a dictionary of one type of value. */
  | { readonly kind: 'map'; readonly value: TypeRef }
  /**
   * `arguments`: the types given to a generic shape (`Page<User>`), one per parameter, in
   * their order. Only a reader of code gives them.
   */
  | {
      readonly kind: 'object';
      readonly shape: ObjectShape;
      readonly arguments?: readonly TypeRef[];
    }
  | { readonly kind: 'enum'; readonly enumeration: EnumType }
  /**
   * Two or more different types, never nested; `null` comes last. `declared` when the code
   * read wrote it (`string | number`): the data did not mix values, nothing to note.
   */
  | { readonly kind: 'union'; readonly members: readonly TypeRef[]; readonly declared?: true };

export interface Field {
  /** The key as the JSON writes it: found in the data, or given by an annotation. */
  readonly key: string;
  /**
   * The name of the field in the code read, when it differs from the key
   * (`fullName` for `@JsonProperty("full_name")`): "Field names: those of the Java".
   */
  readonly sourceName?: string;
  readonly type: TypeRef;
  /** Missing from some of the objects merged into this shape, or declared optional. */
  readonly optional: boolean;
  /**
   * The value a JSON Schema gives the field (`examples[0]`, `default`, `const`, a first
   * `enum` value): the example JSON writes it instead of a guess (spec 2.3, point 3).
   */
  readonly example?: Sample;
}

/**
 * One object type, named; shapes of the same structure are one shape. A reader of code may
 * build shapes that refer to themselves, or to each other: emitters never walk into a
 * shape they are already writing, and refer to shapes by name.
 */
/** The name of a type parameter its shape declares (`T` of `Page<T>`), if the type is one. */
export function boundParameter(type: TypeRef): string | undefined {
  return type.kind === 'unknown' && type.reason?.kind === 'parameter' && type.reason.bound === true
    ? type.reason.name
    : undefined;
}

export interface ObjectShape {
  readonly name: string;
  readonly fields: readonly Field[];
  /**
   * The type parameters of a generic declaration read from code (`T` of `Page<T>`, spec
   * A10); its fields name them as unknown types of reason `parameter`.
   */
  readonly parameters?: readonly string[];
}

export interface TypeModel {
  readonly root: TypeRef;
  /** Every shape: the root's first, then in the order they are met (data) or written (code). */
  readonly shapes: readonly ObjectShape[];
  /** Every enumeration, in the order they are written. Data never gives one. */
  readonly enums: readonly EnumType[];
  /** The name chosen for the root type. */
  readonly rootName: string;
  /** The value the input gives for the whole example (a JSON Schema's `examples`, spec 2.3). */
  readonly example?: Sample;
}
