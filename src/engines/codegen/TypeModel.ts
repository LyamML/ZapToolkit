/** String formats recognised when every value of a field has them (spec 2.5). */
export type StringFormat = 'date-time' | 'date' | 'email' | 'uri' | 'uuid';

/**
 * The type of a value, independent of any language. Emitters (TypeScript, JSON Schema,
 * later Java or Kotlin) turn it into code.
 */
export type TypeRef =
  | { readonly kind: 'string'; readonly format?: StringFormat }
  | { readonly kind: 'integer' }
  | { readonly kind: 'number' }
  | { readonly kind: 'boolean' }
  | { readonly kind: 'null' }
  /** Nothing to learn from: an empty array's items. */
  | { readonly kind: 'unknown' }
  | { readonly kind: 'array'; readonly item: TypeRef }
  | { readonly kind: 'object'; readonly shape: ObjectShape }
  /** Two or more different types, never nested; `null` comes last. */
  | { readonly kind: 'union'; readonly members: readonly TypeRef[] };

export interface Field {
  /** The key as found in the data. */
  readonly key: string;
  readonly type: TypeRef;
  /** Missing from some of the objects merged into this shape. */
  readonly optional: boolean;
}

/** One object type, named; shapes of the same structure are one shape. */
export interface ObjectShape {
  readonly name: string;
  readonly fields: readonly Field[];
}

export interface TypeModel {
  readonly root: TypeRef;
  /** Every shape, in the order they are first met from the root. */
  readonly shapes: readonly ObjectShape[];
  /** The name chosen for the root type. */
  readonly rootName: string;
}
