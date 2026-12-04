const MS_PER_DAY = 24 * 60 * 60 * 1000;
const WEEKDAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * A short French label for a past day, as shown next to a favourite:
 * "aujourd’hui", "hier", the weekday within the current week (from Monday), then "28/11".
 */
export function dayLabel(date: Date, now: Date): string {
  const today = startOfDay(now);
  const day = startOfDay(date);
  const daysAgo = Math.round((today.getTime() - day.getTime()) / MS_PER_DAY);
  if (daysAgo <= 0) {
    return 'aujourd’hui';
  }
  if (daysAgo === 1) {
    return 'hier';
  }
  const daysSinceMonday = (today.getDay() + 6) % 7;
  if (daysAgo <= daysSinceMonday) {
    return WEEKDAYS[day.getDay()] ?? '';
  }
  const label = `${twoDigits(day.getDate())}/${twoDigits(day.getMonth() + 1)}`;
  return day.getFullYear() === today.getFullYear()
    ? label
    : `${label}/${String(day.getFullYear())}`;
}
