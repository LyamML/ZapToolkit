import type { Locale } from '../../app/i18n/Locale';

const KB = 1024;
const MB = KB * 1024;

const UNITS: Readonly<Record<Locale, { readonly kb: string; readonly mb: string }>> = {
  en: { kb: 'KB', mb: 'MB' },
  fr: { kb: 'Ko', mb: 'Mo' },
};

/** Numbers, counts and sizes in the way of one language: "1,000" or "1 000", "1.4 MB" or "1,4 Mo". */
export class OrganizerFormat {
  private readonly numbers: Intl.NumberFormat;
  private readonly oneDecimal: Intl.NumberFormat;
  private readonly plurals: Intl.PluralRules;

  constructor(private readonly locale: Locale) {
    this.numbers = new Intl.NumberFormat(locale);
    this.oneDecimal = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
    this.plurals = new Intl.PluralRules(locale);
  }

  number(value: number): string {
    return this.numbers.format(value);
  }

  /**
   * "1 page", "12 pages": the count, then the singular or the plural word, by the rules of
   * the language (0 is plural in English, singular in French).
   */
  plural(count: number, singular: string, pluralForm: string): string {
    const word = this.plurals.select(count) === 'one' ? singular : pluralForm;
    return `${this.numbers.format(count)} ${word}`;
  }

  /** "820 KB", "1.4 MB": kilobytes under a megabyte, one decimal above. */
  bytes(value: number): string {
    const units = UNITS[this.locale];
    if (value < MB) {
      return `${this.numbers.format(Math.max(1, Math.round(value / KB)))} ${units.kb}`;
    }
    return `${this.oneDecimal.format(value / MB)} ${units.mb}`;
  }
}

const formats = new Map<Locale, OrganizerFormat>();

/** The formats of a language, built once. */
export function formatFor(locale: Locale): OrganizerFormat {
  let format = formats.get(locale);
  if (format === undefined) {
    format = new OrganizerFormat(locale);
    formats.set(locale, format);
  }
  return format;
}

/** "A", "B"… "Z", then "AA": the badge that tells the files apart. */
export function sourceLetter(index: number): string {
  const letter = String.fromCharCode(65 + (index % 26));
  return index < 26 ? letter : `${sourceLetter(Math.floor(index / 26) - 1)}${letter}`;
}

/** The colours of the file badges, in the order of the files (A coral, B blue…). */
const TINTS = ['coral', 'blue', 'green', 'violet', 'yellow'] as const;

export type FileTint = (typeof TINTS)[number];

export function tintOf(index: number): FileTint {
  return TINTS[index % TINTS.length] ?? 'coral';
}
