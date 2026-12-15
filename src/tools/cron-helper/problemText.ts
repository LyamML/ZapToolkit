import type { CronProblem } from '../../engines/cron/CronExpression';
import { FIELD_SPECS } from '../../engines/cron/CronField';
import type { texts } from './texts';

type Texts = (typeof texts)['en'];

/** A problem of the line in words: the field at fault, its place, and what it allows. */
export function problemText(problem: CronProblem, t: Texts): string {
  const spec = problem.field === undefined ? undefined : FIELD_SPECS[problem.field];
  const range =
    spec === undefined
      ? ''
      : spec.name === 'month'
        ? t.ranges.month
        : spec.name === 'dayOfWeek'
          ? t.ranges.dayOfWeek
          : t.ranges.to(spec.min, spec.max);
  return t.problems[problem.code]({
    field: problem.field === undefined ? '' : t.fieldNames[problem.field],
    position: (problem.index ?? 0) + 1,
    token: problem.token,
    range,
  });
}
