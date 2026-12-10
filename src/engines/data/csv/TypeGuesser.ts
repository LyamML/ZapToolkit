import {
  booleanValue,
  nullValue,
  numberValue,
  stringValue,
  type ValueNode,
} from '../model/ValueTree';

/** A number exactly as JSON writes it, without exponent, sign `+` nor leading zero. */
const PLAIN_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/;

/** Past 15 digits a double may round: such a value stays text (identifiers, SIRET…). */
const MAX_DIGITS = 15;

export type GuessedType = 'number' | 'boolean' | 'null';

/**
 * The value a text of a CSV cell or of an XML element stands for (spec § 2.2): a number,
 * `true`, `false` or `null` only when it has exactly the JSON form; `007`, `+33612345678`,
 * `1e3`, `TRUE` and identifiers of more than 15 digits stay text. Dates stay text.
 */
export function guessValue(text: string): {
  readonly value: ValueNode;
  readonly type?: GuessedType;
} {
  if (text === 'true' || text === 'false') {
    return { value: booleanValue(text === 'true'), type: 'boolean' };
  }
  if (text === 'null') {
    return { value: nullValue(), type: 'null' };
  }
  if (PLAIN_NUMBER.test(text) && countDigits(text) <= MAX_DIGITS) {
    return { value: numberValue(text), type: 'number' };
  }
  return { value: stringValue(text) };
}

function countDigits(text: string): number {
  let digits = 0;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code >= 0x30 && code <= 0x39) digits += 1;
  }
  return digits;
}
