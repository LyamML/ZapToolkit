import type { RelativeUnit } from '../Reading';

/**
 * The words the readers understand, in French and in English whatever the page's
 * language (spec § 2.6, point 4). Written without accents: the text is folded first.
 */

/**
 * Lower case, accents and case removed, typographic apostrophes and spaces made plain,
 * runs of spaces made one. « Vendredi 11 Déc. » → « vendredi 11 dec. ».
 */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[\u2019\u02bc]/g, "'")
    .replace(/[\s\u00a0\u202f]+/g, ' ')
    .trim();
}

export const MONTHS: Readonly<Record<string, number>> = {
  janvier: 1,
  janv: 1,
  january: 1,
  jan: 1,
  fevrier: 2,
  fevr: 2,
  fev: 2,
  february: 2,
  feb: 2,
  mars: 3,
  march: 3,
  mar: 3,
  avril: 4,
  avr: 4,
  april: 4,
  apr: 4,
  mai: 5,
  may: 5,
  juin: 6,
  june: 6,
  jun: 6,
  juillet: 7,
  juil: 7,
  july: 7,
  jul: 7,
  aout: 8,
  august: 8,
  aug: 8,
  septembre: 9,
  september: 9,
  sept: 9,
  sep: 9,
  octobre: 10,
  october: 10,
  oct: 10,
  novembre: 11,
  november: 11,
  nov: 11,
  decembre: 12,
  december: 12,
  dec: 12,
};

/** Day of the week, from 1 (Monday) as Temporal counts. */
export const WEEKDAYS: Readonly<Record<string, number>> = {
  lundi: 1,
  lun: 1,
  monday: 1,
  mon: 1,
  mardi: 2,
  tuesday: 2,
  tues: 2,
  tue: 2,
  mercredi: 3,
  mer: 3,
  wednesday: 3,
  wed: 3,
  jeudi: 4,
  jeu: 4,
  thursday: 4,
  thurs: 4,
  thur: 4,
  thu: 4,
  vendredi: 5,
  ven: 5,
  friday: 5,
  fri: 5,
  samedi: 6,
  sam: 6,
  saturday: 6,
  sat: 6,
  dimanche: 7,
  dim: 7,
  sunday: 7,
  sun: 7,
};

/** `mar` is March as a month and Tuesday (« mar. ») as a weekday: both lists have it. */
export const WEEKDAY_EXTRA: Readonly<Record<string, number>> = { mar: 2 };

export const RELATIVE_UNITS: Readonly<Record<string, RelativeUnit>> = {
  secondes: 'seconds',
  seconde: 'seconds',
  seconds: 'seconds',
  second: 'seconds',
  secs: 'seconds',
  sec: 'seconds',
  s: 'seconds',
  minutes: 'minutes',
  minute: 'minutes',
  mins: 'minutes',
  min: 'minutes',
  mn: 'minutes',
  heures: 'hours',
  heure: 'hours',
  hours: 'hours',
  hour: 'hours',
  hrs: 'hours',
  hr: 'hours',
  h: 'hours',
  jours: 'days',
  jour: 'days',
  days: 'days',
  day: 'days',
  j: 'days',
  d: 'days',
  semaines: 'weeks',
  semaine: 'weeks',
  sem: 'weeks',
  weeks: 'weeks',
  week: 'weeks',
  wks: 'weeks',
  wk: 'weeks',
  w: 'weeks',
  mois: 'months',
  months: 'months',
  month: 'months',
  mo: 'months',
  annees: 'years',
  annee: 'years',
  ans: 'years',
  an: 'years',
  years: 'years',
  year: 'years',
  yrs: 'years',
  yr: 'years',
  y: 'years',
};

/** « un », « a »… in « dans une semaine », « in an hour ». */
export const ONE_WORDS: readonly string[] = ['un', 'une', 'a', 'an'];

/** The words that need no number: the day they name (midnight) or now. */
export const RELATIVE_WORDS: Readonly<Record<string, { days: number; midnight: boolean }>> = {
  maintenant: { days: 0, midnight: false },
  now: { days: 0, midnight: false },
  "aujourd'hui": { days: 0, midnight: true },
  aujourdhui: { days: 0, midnight: true },
  today: { days: 0, midnight: true },
  hier: { days: -1, midnight: true },
  yesterday: { days: -1, midnight: true },
  demain: { days: 1, midnight: true },
  tomorrow: { days: 1, midnight: true },
  'avant-hier': { days: -2, midnight: true },
  'apres-demain': { days: 2, midnight: true },
};

/**
 * A word of one of the tables, own keys only: `constructor` or `__proto__` are not words,
 * whatever `Object.prototype` holds.
 */
export function own<T>(table: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(table, key) ? table[key] : undefined;
}

/** An alternation of the keys, longest first, so that `janvier` wins over `jan`. */
export function alternation(...lists: readonly Readonly<Record<string, unknown>>[]): string {
  const words = new Set<string>();
  for (const list of lists) for (const word of Object.keys(list)) words.add(word);
  return [...words]
    .sort((a, b) => b.length - a.length)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\-]/g, '\\$&'))
    .join('|');
}
