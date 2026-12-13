import { superscript, type DisplayedNumber } from '../../engines/units/NumberDisplay';
import type { UnitTexts } from './texts';

/** A number inside a sentence (formula, « Lu : »), powers of ten in superscript digits. */
export function inline(shown: DisplayedNumber): string {
  return shown.kind === 'plain'
    ? shown.text
    : `${shown.mantissa} × 10${superscript(shown.exponent)}`;
}

/** A number and its symbol as a screen reader says it: « 160 934,4 cm », « … fois dix puissance 26 m ». */
export function spoken(shown: DisplayedNumber, symbol: string, t: UnitTexts): string {
  const number =
    shown.kind === 'plain' ? shown.text : t.timesTenToThe(shown.mantissa, shown.exponent);
  return `${number}\u00a0${symbol}`;
}
