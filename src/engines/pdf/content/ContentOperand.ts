/** A value in a PDF content stream: what comes before an operator. */
export type ContentOperand =
  | NumberOperand
  | StringOperand
  | NameOperand
  | { readonly kind: 'bool'; readonly value: boolean }
  | { readonly kind: 'null' }
  | ArrayOperand
  | DictOperand;

export interface NumberOperand {
  readonly kind: 'number';
  readonly value: number;
  /** The number as written in the file, kept so an untouched operation is written back as is. */
  readonly raw?: string;
}

export interface StringOperand {
  readonly kind: 'string';
  /** The bytes of the string: character codes of the current font, for text operators. */
  readonly bytes: Uint8Array;
  /** Written as `<hex>` rather than `(literal)`. */
  readonly hex: boolean;
}

export interface NameOperand {
  readonly kind: 'name';
  /** The name without its slash, `#xx` escapes decoded. */
  readonly value: string;
}

export interface ArrayOperand {
  readonly kind: 'array';
  readonly items: readonly ContentOperand[];
}

export interface DictOperand {
  readonly kind: 'dict';
  readonly entries: readonly (readonly [string, ContentOperand])[];
}

/** One operator and its operands, in the order of the stream. */
export interface ContentOperation {
  readonly operator: string;
  readonly operands: readonly ContentOperand[];
  /** The raw data of an inline image (`BI … ID data EI`), only on `BI`. */
  readonly inlineData?: Uint8Array;
}

export function num(value: number): NumberOperand {
  return { kind: 'number', value };
}

export function name(value: string): NameOperand {
  return { kind: 'name', value };
}

export function str(bytes: Uint8Array, hex = true): StringOperand {
  return { kind: 'string', bytes, hex };
}

export function arr(items: readonly ContentOperand[]): ArrayOperand {
  return { kind: 'array', items };
}

export function op(operator: string, ...operands: ContentOperand[]): ContentOperation {
  return { operator, operands };
}

/** The number of an operand, or `undefined` when it is not a number. */
export function numberOf(operand: ContentOperand | undefined): number | undefined {
  return operand?.kind === 'number' ? operand.value : undefined;
}
