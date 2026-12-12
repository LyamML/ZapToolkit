import { useId } from 'react';

import type { Locale } from '../../app/i18n/Locale';
import type { ProblemSummary } from '../../engines/csv/CsvWorkshop';
import { Icon } from '../../ui/icons';
import { formatCount, problemDetail, problemTitle } from './format';
import { actionOf, type ProblemAction } from './rules';
import type { CsvTexts } from './texts';

/** The Check tab (spec § 2.4): the faults of form found while reading, each with its way there. */
export function CheckView({
  problems,
  t,
  locale,
  onAction,
}: {
  readonly problems: readonly ProblemSummary[];
  readonly t: CsvTexts;
  readonly locale: Locale;
  readonly onAction: (action: ProblemAction) => void;
}): React.JSX.Element {
  const title = useId();
  return (
    <section className="csv-check" aria-labelledby={title}>
      <h2 id={title} className="csv-check-title">
        {t.shapeTitle}
        <small>
          {problems.length === 0
            ? t.noShapeProblem
            : t.shapeCount(formatCount(problems.length, locale), problems.length)}
        </small>
      </h2>
      <ul className="csv-problems">
        {problems.map((problem) => {
          const action = actionOf(problem);
          return (
            <li key={problem.kind} className={`csv-problem is-${problem.severity}`}>
              <Icon name="alert" size={18} />
              <div className="csv-problem-text">
                <strong>{problemTitle(problem, locale)}</strong>
                <span className="visually-hidden"> ({t.severity[problem.severity]})</span>
                <p>{problemDetail(problem, locale)}</p>
              </div>
              {action !== undefined && (
                <button
                  type="button"
                  className="btn btn-ghost btn-small"
                  onClick={() => {
                    onAction(action);
                  }}
                >
                  {action.kind === 'line'
                    ? t.goToLine(formatCount(problem.first?.line ?? 0, locale))
                    : action.kind === 'rows'
                      ? t.seeRows
                      : t.seeColumn}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
