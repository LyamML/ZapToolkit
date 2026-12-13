import { useId } from 'react';

import type { Locale } from '../../app/i18n/Locale';
import type { ColumnProfile } from '../../engines/csv/profile/ColumnProfiler';
import { classifyValue } from '../../engines/csv/profile/ValueClassifier';
import { CellText } from './CellText';
import { formatColumnValue, formatCount, formatDate, formatShare } from './format';
import type { CsvTexts } from './texts';

/** The small bars of a column of numbers or dates: drawn, its numbers said in text. */
function Histogram({
  counts,
  label,
}: {
  readonly counts: readonly number[];
  readonly label: string;
}): React.JSX.Element {
  const top = Math.max(1, ...counts);
  return (
    <div className="csv-histogram" role="img" aria-label={label}>
      {counts.map((count, index) => (
        <span
          key={index}
          style={{ height: `${String(Math.max(count === 0 ? 0 : 4, (100 * count) / top))}%` }}
        />
      ))}
    </div>
  );
}

/**
 * The values out of a column of dates written in the other form of date (« 1 au format
 * jj/mm/aaaa »), as the examples kept show; any other column says « 1 hors type ».
 */
function outOfTypeNote(
  profile: ColumnProfile,
  t: CsvTexts,
  count: (value: number) => string,
): string {
  const other =
    profile.family === 'date-iso'
      ? 'date-fr'
      : profile.family === 'date-fr'
        ? 'date-iso'
        : undefined;
  const format = other === undefined ? undefined : t.dateFormats[other];
  const allOther =
    other !== undefined &&
    profile.outOfTypeExamples.length === profile.outOfType &&
    profile.outOfTypeExamples.every((example) => classifyValue(example.value).kind === other);
  return allOther && format !== undefined
    ? t.otherDateFormat(count(profile.outOfType), format)
    : t.outOfTypeCount(count(profile.outOfType));
}

function ColumnCard({
  profile,
  rows,
  t,
  locale,
  onOpen,
  onSeeEmpty,
}: {
  readonly profile: ColumnProfile;
  readonly rows: number;
  readonly t: CsvTexts;
  readonly locale: Locale;
  readonly onOpen: () => void;
  readonly onSeeEmpty: () => void;
}): React.JSX.Element {
  const title = useId();
  const count = (value: number) => formatCount(value, locale);
  const filled = rows === 0 ? 0 : (100 * profile.filled) / rows;
  const notes: string[] = [];
  const repeated = profile.filled - profile.distinct;
  notes.push(
    profile.distinctCapped
      ? t.distinctMore(count(profile.distinct))
      : profile.distinct === rows
        ? t.distinctOf(count(profile.distinct), count(rows))
        : // Nearly all different (an id): the few repeated values are what matters.
          repeated > 0 && repeated * 10 <= profile.filled
          ? t.inDouble(count(repeated))
          : t.distinctCount(count(profile.distinct)),
  );
  if (profile.outOfType > 0) notes.push(outOfTypeNote(profile, t, count));
  if (profile.edgeSpaces > 0)
    notes.push(t.edgeCount(count(profile.edgeSpaces), profile.edgeSpaces));
  const { numbers, dates, histogram } = profile;
  let range: [string, string, string] | undefined;
  if (numbers !== undefined) {
    const written = (value: number) => formatColumnValue(value, numbers.decimals, locale);
    range = [written(numbers.min), written(numbers.median), written(numbers.max)];
  } else if (dates !== undefined) {
    range = [formatDate(dates.min, locale), '', formatDate(dates.max, locale)];
  }
  return (
    <article className="csv-card" aria-labelledby={title}>
      <div className="csv-card-head">
        <h3 id={title}>
          <button type="button" className="csv-card-name" onClick={onOpen}>
            <span className="cell-text">{profile.name}</span>
          </button>
        </h3>
        <span className={`csv-type is-${profile.type}`}>{t.types[profile.type]}</span>
      </div>
      <div className="csv-card-fill">
        <span className="grid-fill" aria-hidden="true">
          <span style={{ width: `${String(filled)}%` }} />
        </span>
        <strong>
          {profile.empty === 0
            ? t.noEmpty
            : t.emptyCount(
                count(profile.empty),
                formatShare(profile.empty, rows, locale),
                profile.empty,
              )}
        </strong>
      </div>
      <p className="csv-card-notes">{notes.join(' · ')}</p>
      {histogram !== undefined && range !== undefined ? (
        <>
          <Histogram counts={histogram.counts} label={t.histogram(profile.name)} />
          <p className="csv-card-range">
            {range[1] === '' ? (
              <>
                <span>{range[0]}</span>
                <span>{range[2]}</span>
              </>
            ) : (
              t.minMedianMax(range[0], range[1], range[2])
            )}
          </p>
        </>
      ) : (
        <ul className="csv-card-top">
          {profile.top.slice(0, 3).map((entry) => (
            <li key={entry.value}>
              <span className="csv-facet-text">
                <CellText text={entry.value} t={t} />
              </span>
              <span>{count(entry.count)}</span>
              <span className="csv-facet-bar" aria-hidden="true">
                <span
                  style={{
                    width: `${String((100 * entry.count) / Math.max(1, profile.top[0]?.count ?? 1))}%`,
                  }}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="csv-card-links">
        <button type="button" className="csv-link" onClick={onOpen}>
          {t.seeInTable}
        </button>
        {profile.empty > 0 && (
          <button type="button" className="csv-link" onClick={onSeeEmpty}>
            {t.seeEmpty}
          </button>
        )}
      </div>
    </article>
  );
}

/** The Columns tab (spec § 2.5): one card per column. */
export function ColumnsView({
  profiles,
  rows,
  t,
  locale,
  onOpen,
  onSeeEmpty,
}: {
  readonly profiles: readonly ColumnProfile[];
  readonly rows: number;
  readonly t: CsvTexts;
  readonly locale: Locale;
  readonly onOpen: (column: number) => void;
  readonly onSeeEmpty: (column: number) => void;
}): React.JSX.Element {
  return (
    <div className="csv-cards">
      {profiles.map((profile) => (
        <ColumnCard
          key={profile.column}
          profile={profile}
          rows={rows}
          t={t}
          locale={locale}
          onOpen={() => {
            onOpen(profile.column);
          }}
          onSeeEmpty={() => {
            onSeeEmpty(profile.column);
          }}
        />
      ))}
    </div>
  );
}
