import { SIGNIFICANT_DIGITS, toSignificant } from './precision';

/** The languages numbers are written in (D-042). */
export type NumberLocale = 'en' | 'fr';

/** A number ready to show: plain, or as a power of ten (spec A7). */
export type DisplayedNumber =
  | { readonly kind: 'plain'; readonly text: string }
  | { readonly kind: 'scientific'; readonly mantissa: string; readonly exponent: number };

/** From here, or below the small limit, a number is written as a power of ten (spec A7). */
const LARGE = 1e15;
const SMALL = 1e-6;

const TAGS: Readonly<Record<NumberLocale, string>> = { en: 'en-US', fr: 'fr-FR' };
const MINUS = '\u2212';
const SUPERSCRIPTS = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** Writes `exponent` in superscript digits: 26 → ²⁶, -9 → ⁻⁹. */
export function superscript(exponent: number): string {
  let text = exponent < 0 ? '⁻' : '';
  for (const digit of String(Math.abs(exponent))) text += SUPERSCRIPTS.charAt(Number(digit));
  return text;
}

/**
 * Writes numbers the way the language of the page does (spec 2.5): 12 significant digits,
 * thousands grouped, the decimal sign of the language; and the same number for the
 * clipboard, without grouping or unit.
 */
export class NumberDisplay {
  private readonly shown: Intl.NumberFormat;
  private readonly bare: Intl.NumberFormat;

  constructor(private readonly locale: NumberLocale) {
    this.shown = new Intl.NumberFormat(TAGS[locale], {
      maximumSignificantDigits: SIGNIFICANT_DIGITS,
    });
    this.bare = new Intl.NumberFormat(TAGS[locale], {
      maximumSignificantDigits: SIGNIFICANT_DIGITS,
      useGrouping: false,
    });
  }

  display(value: number): DisplayedNumber {
    const rounded = toSignificant(value);
    if (!NumberDisplay.isScientific(rounded)) {
      return { kind: 'plain', text: NumberDisplay.minus(this.shown.format(rounded), MINUS) };
    }
    const { mantissa, exponent } = NumberDisplay.powerOfTen(rounded);
    return { kind: 'scientific', mantissa: this.mantissa(mantissa, MINUS), exponent };
  }

  /** The text of a field: `1609,344`, or `6,21371192237 × 10²⁶` (the reader reads it back). */
  field(value: number): string {
    const shown = this.display(value);
    if (shown.kind === 'scientific') return `${shown.mantissa} × 10${superscript(shown.exponent)}`;
    return NumberDisplay.minus(this.bare.format(toSignificant(value)), MINUS);
  }

  /** What « Copier » puts in the clipboard: `1609,344`, `6,21371192237E26`. */
  copy(value: number): string {
    const rounded = toSignificant(value);
    if (!NumberDisplay.isScientific(rounded)) {
      return NumberDisplay.minus(this.bare.format(rounded), '-');
    }
    const { mantissa, exponent } = NumberDisplay.powerOfTen(rounded);
    return `${this.mantissa(mantissa, '-')}E${String(exponent)}`;
  }

  /** `6.21371192237e+26` → mantissa `6.21371192237000`, exponent 26. */
  private static powerOfTen(rounded: number): { mantissa: string; exponent: number } {
    const [mantissa = '', exponent = '0'] = rounded
      .toExponential(SIGNIFICANT_DIGITS - 1)
      .split('e');
    return { mantissa, exponent: Number(exponent) };
  }

  private static isScientific(value: number): boolean {
    const size = Math.abs(value);
    return size !== 0 && (size >= LARGE || size < SMALL);
  }

  /** `6.21371192237000` → `6,21371192237` in French. */
  private mantissa(text: string, minus: string): string {
    let digits = text;
    if (digits.includes('.')) {
      while (digits.endsWith('0')) digits = digits.slice(0, -1);
      if (digits.endsWith('.')) digits = digits.slice(0, -1);
    }
    const localised = this.locale === 'fr' ? digits.replace('.', ',') : digits;
    return NumberDisplay.minus(localised, minus);
  }

  /** The sign of a negative number: a true minus on screen, a hyphen in the clipboard. */
  private static minus(text: string, sign: string): string {
    return text.replace(/^[-\u2212]/u, sign);
  }
}
