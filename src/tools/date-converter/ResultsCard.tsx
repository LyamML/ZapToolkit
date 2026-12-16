import { useId } from 'react';

import type { DateLocale, Reading } from '../../engines/dates/Reading';
import type { DatePreset } from './aliases';
import type { DateConverterSession, DateState } from './DateConverterSession';
import { CopyButton } from './CopyButton';
import { Integrations } from './Integrations';
import { resultRows } from './rows';
import type { DateTexts } from './texts';

interface ResultsCardProps {
  readonly reading: Reading;
  readonly session: DateConverterSession;
  readonly state: DateState;
  readonly preset: DatePreset;
  readonly t: DateTexts;
  readonly locale: DateLocale;
  readonly copied: string | undefined;
  readonly onCopy: (key: string, text: string) => void;
  /** The last results, kept greyed while an error waits to be shown (11). */
  readonly stale: boolean;
}

/** The result lines (spec 2.4), then « Intégrations » (D-072 § 1). */
export function ResultsCard({
  reading,
  session,
  state,
  preset,
  t,
  locale,
  copied,
  onCopy,
  stale,
}: ResultsCardProps): React.JSX.Element {
  const titleId = useId();
  const context = { zone: state.zone, locale, now: state.tick };
  const rows = resultRows(reading, preset, { ...context, t });
  return (
    <section
      className={stale ? 'dates-card is-stale' : 'dates-card'}
      aria-labelledby={`${titleId}-title`}
    >
      <h2 className="dates-head" id={`${titleId}-title`}>
        {t.results}
      </h2>
      <dl className="dates-list">
        {rows.map((row, index) => (
          <div
            key={row.id}
            className={`dates-item${index === 0 ? ' is-lead' : ''}${row.words ? ' is-text' : ''}`}
          >
            <dt>{row.label}</dt>
            <dd>
              {row.value}
              {row.sub === undefined ? null : <span className="dates-sub">{row.sub}</span>}
            </dd>
            <CopyButton
              label={t.copy(row.label)}
              done={copied === row.id}
              onClick={() => {
                onCopy(row.id, row.copy);
              }}
            />
          </div>
        ))}
      </dl>
      <Integrations
        reading={reading}
        session={session}
        state={state}
        t={t}
        locale={locale}
        copied={copied}
        onCopy={onCopy}
      />
    </section>
  );
}
