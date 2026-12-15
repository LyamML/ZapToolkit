import type { CronExpression } from './CronExpression';
import type { CronField, FieldName } from './CronField';

/** The fields a builder picks: those of the five-field line. */
export type BuiltField = Exclude<FieldName, 'second'>;

/** How a field is picked: every value, every n from the first, some values, or as written. */
export type FieldChoice =
  | { readonly kind: 'every' }
  | { readonly kind: 'step'; readonly step: number }
  | { readonly kind: 'values'; readonly values: readonly number[] }
  /** Written by hand in a way the builder cannot pick (`L`, `5/15`): kept as it is. */
  | { readonly kind: 'custom'; readonly source: string };

const FIVE: readonly BuiltField[] = ['minute', 'hour', 'dayOfMonth', 'month', 'dayOfWeek'];

/** A field written from a choice: values as short ranges, `1-3,5,9,10`. */
export function writeChoice(choice: FieldChoice): string {
  switch (choice.kind) {
    case 'every':
      return '*';
    case 'step':
      return `*/${String(choice.step)}`;
    case 'custom':
      return choice.source;
    case 'values': {
      const sorted = [...new Set(choice.values)].sort((a, b) => a - b);
      if (sorted.length === 0) return '*';
      const parts: string[] = [];
      let start = 0;
      for (let index = 1; index <= sorted.length; index += 1) {
        if (index < sorted.length && sorted[index] === (sorted[index - 1] ?? 0) + 1) continue;
        const run = sorted.slice(start, index);
        if (run.length >= 3) parts.push(`${String(run[0])}-${String(run.at(-1))}`);
        else parts.push(...run.map(String));
        start = index;
      }
      return parts.join(',');
    }
  }
}

/** The choice a field of a line stands for. */
export function choiceOf(field: CronField): FieldChoice {
  if (field.isEvery) return { kind: 'every' };
  const [first, ...rest] = field.terms;
  if (rest.length === 0 && first?.kind === 'step' && first.star) {
    return { kind: 'step', step: first.step };
  }
  if (field.terms.every((term) => term.kind === 'value' || term.kind === 'range')) {
    return { kind: 'values', values: field.values };
  }
  return { kind: 'custom', source: field.source };
}

/**
 * The line with one field picked anew; the others stay as written (a macro is written out,
 * the seconds of a six-field line and the command of a crontab line are kept). Without a
 * schedule, the rest is every minute.
 */
export function withField(
  cron: CronExpression | undefined,
  name: BuiltField,
  choice: FieldChoice,
): string {
  const scheduled = cron !== undefined && !cron.isReboot;
  const texts = FIVE.map((field) =>
    field === name ? writeChoice(choice) : scheduled ? cron.field(field).source : '*',
  );
  const seconds = scheduled && cron.hasSeconds ? [cron.field('second').source] : [];
  const command = cron?.command === undefined ? [] : [cron.command];
  return [...seconds, ...texts, ...command].join(' ');
}
