import type { CronExpression } from './CronExpression';
import type { CronField, DaySpecial, FieldName } from './CronField';

export type CronLocale = 'en' | 'fr';

export interface FieldMeaning {
  readonly name: FieldName;
  /** The field as written. */
  readonly source: string;
  /** What it means, as a phrase that fits in the sentence. */
  readonly meaning: string;
}

export interface CronDescription {
  /** The whole line in plain words: « At 08:30, Monday to Friday ». */
  readonly sentence: string;
  /** Each field written, and what it means; none for `@reboot`. */
  readonly fields: readonly FieldMeaning[];
}

/** Up to this many times of day are listed one by one (« At 08:00 and 18:00 »). */
const MAX_LISTED_TIMES = 6;

const WORDS = {
  en: {
    and: 'and',
    reboot: 'At startup',
    at: 'At',
    months: [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ],
    days: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
    ordinals: ['first', 'second', 'third', 'fourth', 'fifth'],
    or: (dom: string, dow: string) => `${dom}, or ${dow}`,
    but: (dom: string, dow: string) => `${dom}, but only ${dow}`,
  },
  fr: {
    and: 'et',
    reboot: 'Au démarrage',
    at: 'À',
    months: [
      'janvier',
      'février',
      'mars',
      'avril',
      'mai',
      'juin',
      'juillet',
      'août',
      'septembre',
      'octobre',
      'novembre',
      'décembre',
    ],
    days: ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
    ordinals: ['premier', 'deuxième', 'troisième', 'quatrième', 'cinquième'],
    or: (dom: string, dow: string) => `${dom}, ou ${dow}`,
    but: (dom: string, dow: string) => `${dom}, mais seulement ${dow}`,
  },
} as const;

type Words = (typeof WORDS)[CronLocale];

/** A run of following values: [from, to], from = to for a single one. */
type Run = readonly [number, number];

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function list(items: readonly string[], words: Words): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} ${words.and} ${items.at(-1) ?? ''}`;
}

/** Following values grouped; two in a row stay apart (« 1 and 2 », not « 1 to 2 »). */
function runsOf(values: readonly number[]): Run[] {
  const runs: [number, number][] = [];
  for (const value of values) {
    const last = runs.at(-1);
    if (last !== undefined && last[1] === value - 1) last[1] = value;
    else runs.push([value, value]);
  }
  return runs.flatMap(([from, to]): Run[] =>
    to === from + 1
      ? [
          [from, from],
          [to, to],
        ]
      : [[from, to]],
  );
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The field, when it is a single step such as `*\/15` or `5/15`. */
function stepOf(
  field: CronField,
): { from: number; to: number; step: number; star: boolean } | undefined {
  const [term, ...rest] = field.terms;
  if (rest.length > 0 || term?.kind !== 'step' || term.step === 1) return undefined;
  return term;
}

function frDay(day: number): string {
  return day === 1 ? '1er' : String(day);
}

/** Phrases of each field, in one language. */
class Phrases {
  constructor(
    private readonly locale: CronLocale,
    private readonly words: Words,
  ) {}

  private get fr(): boolean {
    return this.locale === 'fr';
  }

  /** Seconds or minutes. */
  sixty(field: CronField, unit: 'second' | 'minute'): string {
    const fr = this.fr;
    const plural = fr ? (unit === 'second' ? 'secondes' : 'minutes') : `${unit}s`;
    if (field.isEvery) {
      return fr ? `toutes les ${plural}` : `every ${unit}`;
    }
    const step = stepOf(field);
    if (step !== undefined) {
      const every = fr
        ? `toutes les ${String(step.step)} ${plural}`
        : `every ${String(step.step)} ${plural}`;
      if (step.star) return every;
      const unitFr = unit === 'second' ? 'seconde' : 'minute';
      if (step.to === field.spec.max) {
        return fr
          ? `${every} à partir de la ${unitFr} ${String(step.from)}`
          : `${every}, starting at ${unit} ${String(step.from)}`;
      }
      return fr
        ? `${every}, de la ${unitFr} ${String(step.from)} à ${String(step.to)}`
        : `${every} from ${unit} ${String(step.from)} to ${String(step.to)}`;
    }
    const items = runsOf(field.values).map(([from, to]) =>
      from === to ? String(from) : `${String(from)} ${fr ? 'à' : 'to'} ${String(to)}`,
    );
    const single = field.values.length === 1;
    if (fr) {
      const unitFr = unit === 'second' ? 'seconde' : 'minute';
      return single
        ? `à la ${unitFr} ${items[0] ?? ''}`
        : `aux ${unitFr}s ${list(items, this.words)}`;
    }
    return `at ${single ? unit : plural} ${list(items, this.words)}`;
  }

  hour(field: CronField): string {
    const fr = this.fr;
    if (field.isEvery) return fr ? 'toutes les heures' : 'every hour';
    const step = stepOf(field);
    if (step !== undefined) {
      const every = fr
        ? `toutes les ${String(step.step)} heures`
        : `every ${String(step.step)} hours`;
      if (step.star) return every;
      if (step.to === field.spec.max) {
        return fr
          ? `${every} à partir de ${pad(step.from)}:00`
          : `${every}, starting at ${pad(step.from)}:00`;
      }
      return fr
        ? `${every}, de ${pad(step.from)}:00 à ${pad(step.to)}:00`
        : `${every} from ${pad(step.from)}:00 to ${pad(step.to)}:00`;
    }
    const runs = runsOf(field.values);
    const [only] = runs;
    if (runs.length === 1 && only !== undefined) {
      const from = `${pad(only[0])}:00`;
      const to = `${pad(only[1])}:59`;
      return fr ? `entre ${from} et ${to}` : `between ${from} and ${to}`;
    }
    const items = runs.map(([from, to]) =>
      from === to ? String(from) : `${String(from)} ${fr ? 'à' : 'to'} ${String(to)}`,
    );
    return fr ? `aux heures ${list(items, this.words)}` : `in hours ${list(items, this.words)}`;
  }

  dayOfMonth(field: CronField): string {
    const fr = this.fr;
    if (field.isEvery) return fr ? 'tous les jours du mois' : 'every day of the month';
    const step = stepOf(field);
    if (step?.star === true) {
      const first = field.values.slice(0, 3).join(', ');
      return fr
        ? `tous les ${String(step.step)} jours du mois (${first}…)`
        : `every ${String(step.step)} days of the month (${first}…)`;
    }
    const parts: string[] = [];
    if (field.values.length > 0) parts.push(this.daysOfMonth(field.values));
    for (const special of field.specials) parts.push(this.special(special));
    return list(parts, this.words);
  }

  private daysOfMonth(values: readonly number[]): string {
    const runs = runsOf(values);
    const [only] = runs;
    if (this.fr) {
      if (runs.length === 1 && only !== undefined) {
        return only[0] === only[1]
          ? `le ${frDay(only[0])} du mois`
          : `du ${frDay(only[0])} au ${String(only[1])} du mois`;
      }
      const items = runs.map(([from, to]) =>
        from === to ? frDay(from) : `${frDay(from)} à ${String(to)}`,
      );
      return `les ${list(items, this.words)} du mois`;
    }
    const items = runs.map(([from, to]) =>
      from === to ? String(from) : `${String(from)} to ${String(to)}`,
    );
    return `on ${values.length === 1 ? 'day' : 'days'} ${list(items, this.words)} of the month`;
  }

  private special(special: DaySpecial): string {
    const fr = this.fr;
    const days = this.words.days;
    switch (special.kind) {
      case 'last':
        if (special.offset === 0)
          return fr ? 'le dernier jour du mois' : 'on the last day of the month';
        return fr
          ? `${String(special.offset)} ${special.offset === 1 ? 'jour' : 'jours'} avant le dernier jour du mois`
          : `${String(special.offset)} ${special.offset === 1 ? 'day' : 'days'} before the last day of the month`;
      case 'last-weekday':
        return fr ? 'le dernier jour ouvré du mois' : 'on the last weekday of the month';
      case 'nearest-weekday':
        return fr
          ? `le jour ouvré le plus proche du ${frDay(special.day)}`
          : `on the weekday nearest day ${String(special.day)}`;
      case 'nth': {
        const ordinal = this.words.ordinals[special.nth - 1] ?? '';
        const day = days[special.weekday] ?? '';
        return fr ? `le ${ordinal} ${day} du mois` : `on the ${ordinal} ${day} of the month`;
      }
      case 'last-of': {
        const day = days[special.weekday] ?? '';
        return fr ? `le dernier ${day} du mois` : `on the last ${day} of the month`;
      }
    }
  }

  month(field: CronField): string {
    const fr = this.fr;
    if (field.isEvery) return fr ? 'tous les mois' : 'every month';
    const name = (month: number) => this.words.months[month - 1] ?? '';
    const items = runsOf(field.values).map(([from, to]) => {
      if (from === to) return `${fr ? 'en' : 'in'} ${name(from)}`;
      if (!fr) return `from ${name(from)} to ${name(to)}`;
      const start = name(from);
      return `${/^[aeiou]/.test(start) ? 'd’' : 'de '}${start} à ${name(to)}`;
    });
    return list(items, this.words);
  }

  dayOfWeek(field: CronField): string {
    const fr = this.fr;
    if (field.isEvery) return fr ? 'tous les jours de la semaine' : 'every day of the week';
    const days = this.words.days;
    // Monday first: Saturday and Sunday follow each other.
    const ordered = field.values.map((day) => (day === 0 ? 7 : day)).sort((a, b) => a - b);
    const name = (day: number) => days[day % 7] ?? '';
    const runs = runsOf(ordered);
    const parts: string[] = [];
    if (runs.length > 0) {
      const [only] = runs;
      if (runs.length === 1 && only !== undefined && only[0] !== only[1]) {
        parts.push(
          fr ? `du ${name(only[0])} au ${name(only[1])}` : `${name(only[0])} to ${name(only[1])}`,
        );
      } else {
        const items = runs.map(([from, to]) => {
          if (from === to) return fr ? `le ${name(from)}` : name(from);
          return fr ? `du ${name(from)} au ${name(to)}` : `${name(from)} to ${name(to)}`;
        });
        parts.push(fr ? list(items, this.words) : `on ${list(items, this.words)}`);
      }
    }
    for (const special of field.specials) parts.push(this.special(special));
    return list(parts, this.words);
  }

  /** « At 08:30 and 18:30 », when the line runs at a few set times of the day. */
  times(cron: CronExpression): string | undefined {
    const second = cron.field('second');
    const minute = cron.field('minute');
    const hour = cron.field('hour');
    if (second.isEvery || minute.isEvery || hour.isEvery) return undefined;
    const count = second.values.length * minute.values.length * hour.values.length;
    if (count > MAX_LISTED_TIMES) return undefined;
    const withSeconds = second.values.some((value) => value !== 0);
    const times: string[] = [];
    for (const h of hour.values) {
      for (const m of minute.values) {
        for (const s of second.values) {
          times.push(`${pad(h)}:${pad(m)}${withSeconds ? `:${pad(s)}` : ''}`);
        }
      }
    }
    return `${this.words.at} ${list(times, this.words)}`;
  }
}

/** A cron line in plain English or French, as a sentence and field by field. */
export function describeCron(cron: CronExpression, locale: CronLocale): CronDescription {
  const words = WORDS[locale];
  if (cron.isReboot) return { sentence: words.reboot, fields: [] };
  const phrases = new Phrases(locale, words);
  const meaningOf = (field: CronField): string => {
    switch (field.name) {
      case 'second':
        return phrases.sixty(field, 'second');
      case 'minute':
        return phrases.sixty(field, 'minute');
      case 'hour':
        return phrases.hour(field);
      case 'dayOfMonth':
        return phrases.dayOfMonth(field);
      case 'month':
        return phrases.month(field);
      case 'dayOfWeek':
        return phrases.dayOfWeek(field);
    }
  };
  const names: readonly FieldName[] = cron.hasSeconds
    ? ['second', 'minute', 'hour', 'dayOfMonth', 'month', 'dayOfWeek']
    : ['minute', 'hour', 'dayOfMonth', 'month', 'dayOfWeek'];
  const fields = names.map((name) => {
    const field = cron.field(name);
    return { name, source: field.source, meaning: meaningOf(field) };
  });

  const parts: string[] = [];
  const times = phrases.times(cron);
  if (times !== undefined) {
    parts.push(times);
  } else {
    // The time of day, from the finest field: a coarser field that allows everything adds
    // nothing after a finer one that runs several times (« every 15 minutes »).
    const second = cron.field('second');
    const showSecond = !(second.values.length === 1 && second.values[0] === 0);
    if (showSecond) parts.push(meaningOf(second));
    const minute = cron.field('minute');
    if (!(minute.isEvery && showSecond && second.values.length > 1)) parts.push(meaningOf(minute));
    const hour = cron.field('hour');
    if (!(hour.isEvery && minute.values.length > 1)) parts.push(meaningOf(hour));
  }
  const dom = cron.field('dayOfMonth');
  const dow = cron.field('dayOfWeek');
  switch (cron.dayRule) {
    case 'any':
      break;
    case 'day-of-month':
      parts.push(meaningOf(dom));
      break;
    case 'day-of-week':
      parts.push(meaningOf(dow));
      break;
    case 'or':
      parts.push(words.or(meaningOf(dom), meaningOf(dow)));
      break;
    case 'and':
      parts.push(words.but(meaningOf(dom), meaningOf(dow)));
      break;
  }
  const month = cron.field('month');
  if (!month.isEvery) parts.push(meaningOf(month));
  return { sentence: capitalize(parts.join(', ')), fields };
}
