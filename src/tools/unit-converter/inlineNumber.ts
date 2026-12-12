import { superscript, type DisplayedNumber } from '../../engines/units/NumberDisplay';

/** A number inside a sentence (formula, « Lu : »), powers of ten in superscript digits. */
export function inline(shown: DisplayedNumber): string {
  return shown.kind === 'plain'
    ? shown.text
    : `${shown.mantissa} × 10${superscript(shown.exponent)}`;
}
