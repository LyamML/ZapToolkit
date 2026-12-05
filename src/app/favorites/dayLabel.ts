import type { Locale } from '../i18n/Locale';

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const WORDS: Readonly<Record<Locale, { readonly today: string; readonly yesterday: string }>> = {
  en: { today: 'today', yesterday: 'yesterday' },
  fr: { today: 'aujourd’hui', yesterday: 'hier' },
};

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * A short label for a past day, as shown next to a favourite: "today", "yesterday", the
 * weekday within the current week (from Monday), then the date ("11/28" in English,
 * "28/11" in French), with the year when it is not this one.
 */
export function dayLabel(date: Date, now: Date, locale: Locale): string {
  const today = startOfDay(now);
  const day = startOfDay(date);
  const daysAgo = Math.round((today.getTime() - day.getTime()) / MS_PER_DAY);
  if (daysAgo <= 0) {
    return WORDS[locale].today;
  }
  if (daysAgo === 1) {
    return WORDS[locale].yesterday;
  }
  const daysSinceMonday = (today.getDay() + 6) % 7;
  if (daysAgo <= daysSinceMonday) {
    return new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(day);
  }
  const thisYear = day.getFullYear() === today.getFullYear();
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    ...(thisYear ? {} : { year: 'numeric' }),
  }).format(day);
}
