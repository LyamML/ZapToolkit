import type { Locale } from '../../app/i18n/Locale';
import type { ImageSize } from '../../engines/image/ImageSignature';

const KB = 1024;
const MB = KB * 1024;

const UNITS: Readonly<Record<Locale, { readonly kb: string; readonly mb: string }>> = {
  en: { kb: 'KB', mb: 'MB' },
  fr: { kb: 'Ko', mb: 'Mo' },
};

/** Sizes, dimensions and gains in the way of one language: "3.2 MB" or "3,2 Mo". */
export class ImageNumbers {
  private readonly numbers: Intl.NumberFormat;
  private readonly oneDecimal: Intl.NumberFormat;

  constructor(private readonly locale: Locale) {
    this.numbers = new Intl.NumberFormat(locale);
    this.oneDecimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  }

  number(value: number): string {
    return this.numbers.format(value);
  }

  /** "412 KB", "3.2 MB": kilobytes under a megabyte, one decimal above. */
  bytes(value: number): string {
    const units = UNITS[this.locale];
    if (value < MB) {
      return `${this.numbers.format(Math.max(1, Math.round(value / KB)))}\u00a0${units.kb}`;
    }
    return `${this.oneDecimal.format(value / MB)}\u00a0${units.mb}`;
  }

  /** "4,032 × 3,024" */
  size(size: ImageSize): string {
    return `${this.number(size.width)} × ${this.number(size.height)}`;
  }

  /** "-87 %": what the result saves, with a real minus sign; "+12 %" when it weighs more. */
  gain(before: number, after: number): string {
    const percent = before === 0 ? 0 : Math.round(((after - before) / before) * 100);
    const sign = percent < 0 ? '\u2212' : percent > 0 ? '+' : '';
    const space = this.locale === 'fr' ? '\u00a0' : '';
    return `${sign}${this.number(Math.abs(percent))}${space}%`;
  }

  /** "80 %" in French, "80%" in English. */
  percent(value: number): string {
    return this.locale === 'fr' ? `${this.number(value)}\u00a0%` : `${this.number(value)}%`;
  }
}

const cache = new Map<Locale, ImageNumbers>();

export function numbersFor(locale: Locale): ImageNumbers {
  let numbers = cache.get(locale);
  if (numbers === undefined) {
    numbers = new ImageNumbers(locale);
    cache.set(locale, numbers);
  }
  return numbers;
}
