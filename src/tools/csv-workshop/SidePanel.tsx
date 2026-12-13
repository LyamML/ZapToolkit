import { useId, useState } from 'react';

import type { Locale } from '../../app/i18n/Locale';
import type { ReadSettings, TableSummary } from '../../engines/csv/CsvWorkshop';
import type { ColumnProfile } from '../../engines/csv/profile/ColumnProfiler';
import {
  ORDERED,
  VALUELESS,
  type FilterOperator,
  type TableFilter,
} from '../../engines/csv/query/TableQuery';
import { Icon } from '../../ui/icons';
import { Check } from '../json-workshop/parts';
import { CellText } from './CellText';
import { delimiterShown, formatColumnValue, formatCount, formatDate, formatValue } from './format';
import type { CsvTexts } from './texts';

const OPERATORS: readonly FilterOperator[] = [
  'contains',
  'equals',
  'not-equals',
  'starts-with',
  'gt',
  'gte',
  'lt',
  'lte',
  'empty',
  'not-empty',
  'out-of-type',
];

/** The operators a column offers: the comparisons for numbers and dates only. */
function operatorsFor(profile: ColumnProfile): readonly FilterOperator[] {
  const ordered = profile.type === 'number' || profile.type === 'date';
  return OPERATORS.filter(
    (operator) =>
      (ordered || !ORDERED.has(operator)) &&
      (operator !== 'out-of-type' || profile.type !== 'text'),
  );
}

interface ColumnDetailProps {
  readonly profile: ColumnProfile;
  readonly filters: readonly TableFilter[];
  readonly t: CsvTexts;
  readonly locale: Locale;
  readonly onClose: () => void;
  readonly onFilter: (filter: TableFilter) => void;
}

/** The detail of a column (spec § 2.3): its numbers, its frequent values, a filter form. */
export function ColumnDetail({
  profile,
  filters,
  t,
  locale,
  onClose,
  onFilter,
}: ColumnDetailProps): React.JSX.Element {
  const title = useId();
  const count = (value: number) => formatCount(value, locale);
  const operators = operatorsFor(profile);
  const [operator, setOperator] = useState<FilterOperator>('contains');
  const [value, setValue] = useState('');
  const chosen = operators.includes(operator) ? operator : 'contains';
  const valueless = VALUELESS.has(chosen);
  const top = profile.top[0]?.count ?? 1;
  const column = profile.column;
  const facet = (text: string) =>
    filters.some(
      (filter) =>
        filter.kind === 'column' &&
        filter.column === column &&
        filter.operator === 'equals' &&
        filter.value === text &&
        filter.invert !== true,
    );
  const seeRows = (operator: FilterOperator) => (
    <button
      type="button"
      className="csv-link"
      onClick={() => {
        onFilter({ kind: 'column', column, operator, value: '' });
      }}
    >
      {t.seeRows}
    </button>
  );

  const stats: [string, string][] = [];
  if (profile.numbers !== undefined) {
    const { min, max, mean, median, sum, decimals } = profile.numbers;
    const written = (value: number) => formatColumnValue(value, decimals, locale);
    stats.push(
      [t.min, written(min)],
      [t.max, written(max)],
      [t.mean, formatValue(mean, locale)],
      [t.median, written(median)],
      [t.sum, written(sum)],
    );
  } else if (profile.dates !== undefined) {
    stats.push(
      [t.oldest, formatDate(profile.dates.min, locale)],
      [t.newest, formatDate(profile.dates.max, locale)],
    );
  } else if (profile.lengths !== undefined) {
    stats.push(
      [t.shortest, t.lengthOf(count(profile.lengths.min))],
      [t.longest, t.lengthOf(count(profile.lengths.max))],
    );
  }

  return (
    <section className="json-side-section csv-detail" aria-labelledby={title}>
      <div className="csv-side-head">
        <h2 id={title} className="csv-side-title">
          {t.columnTitle(profile.name)}
        </h2>
        <button type="button" className="icon-button" aria-label={t.closeColumn} onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </div>
      <dl className="csv-facts">
        <div>
          <dt>{t.type}</dt>
          <dd>{t.types[profile.type]}</dd>
        </div>
        <div>
          <dt>{t.values}</dt>
          <dd>{count(profile.filled)}</dd>
        </div>
        <div>
          <dt>{t.empty}</dt>
          <dd>{count(profile.empty)}</dd>
          {profile.empty > 0 && seeRows('empty')}
        </div>
        {profile.outOfType > 0 && (
          <div>
            <dt>{t.outOfTypeLabel}</dt>
            <dd>
              {count(profile.outOfType)}
              {profile.outOfTypeExamples[0] !== undefined && (
                <>
                  {' · '}
                  <code>
                    <CellText text={profile.outOfTypeExamples[0].value} t={t} />
                  </code>
                </>
              )}
            </dd>
            {seeRows('out-of-type')}
          </div>
        )}
        <div>
          <dt>{t.distinct}</dt>
          <dd>
            {profile.distinctCapped
              ? t.distinctMore(count(profile.distinct))
              : count(profile.distinct)}
          </dd>
        </div>
        <div>
          <dt>{t.edgeSpaces}</dt>
          <dd>{count(profile.edgeSpaces)}</dd>
          {profile.edgeSpaces > 0 && seeRows('edge-spaces')}
        </div>
        {stats.map(([name, shown]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{shown}</dd>
          </div>
        ))}
      </dl>
      {profile.top.length > 0 && (
        <>
          <h3 className="json-side-label">{t.topValues}</h3>
          <ul className="csv-facets">
            {profile.top.map((entry) => (
              <li key={entry.value}>
                <button
                  type="button"
                  className={`csv-facet${facet(entry.value) ? ' is-on' : ''}`}
                  aria-pressed={facet(entry.value)}
                  aria-label={t.filterValue(
                    entry.value === '' ? t.emptyCell : entry.value,
                    count(entry.count),
                    entry.count,
                  )}
                  onClick={() => {
                    onFilter({ kind: 'column', column, operator: 'equals', value: entry.value });
                  }}
                >
                  <span className="csv-facet-text">
                    <CellText text={entry.value} t={t} />
                  </span>
                  <span className="csv-facet-count">{count(entry.count)}</span>
                  <span className="csv-facet-bar" aria-hidden="true">
                    <span style={{ width: `${String((100 * entry.count) / Math.max(top, 1))}%` }} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <form
        className="csv-filter-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!valueless && value.trim() === '') return;
          onFilter({ kind: 'column', column, operator: chosen, value: valueless ? '' : value });
          setValue('');
        }}
      >
        <h3 className="csv-form-title">{t.filterColumn}</h3>
        <div className="csv-filter-fields">
          <span className="json-select">
            <select
              aria-label={t.operator}
              value={chosen}
              onChange={(event) => {
                setOperator(event.target.value as FilterOperator);
              }}
            >
              {operators.map((option) => (
                <option key={option} value={option}>
                  {t.operators[option]}
                </option>
              ))}
            </select>
            <Icon name="chevron-down" size={16} />
          </span>
          {!valueless && (
            <input
              className="json-input"
              aria-label={t.value}
              value={value}
              onChange={(event) => {
                setValue(event.target.value);
              }}
            />
          )}
        </div>
        <button type="submit" className="btn btn-ghost csv-wide">
          <Icon name="filter" size={18} />
          {t.addFilter}
        </button>
      </form>
    </section>
  );
}

const DELIMITERS = [',', ';', '\t', '|'] as const;

/** « Lecture » (A2): the settings of the reading; changing one reads the file again. */
export function ReadingSection({
  summary,
  settings,
  fromFile,
  t,
  onChange,
}: {
  readonly summary: TableSummary;
  readonly settings: ReadSettings;
  readonly fromFile: boolean;
  readonly t: CsvTexts;
  readonly onChange: (settings: ReadSettings) => void;
}): React.JSX.Element {
  const title = useId();
  const known =
    settings.delimiter === 'auto' || (DELIMITERS as readonly string[]).includes(settings.delimiter);
  const [other, setOther] = useState(known ? '' : settings.delimiter);
  const [otherShown, setOtherShown] = useState(!known);
  const detected = delimiterShown(summary.delimiter, t);
  const encodingName =
    summary.encoding === 'windows-1252'
      ? 'Windows-1252'
      : summary.encoding?.startsWith('utf-16') === true
        ? 'UTF-16'
        : 'UTF-8';
  const selectValue = otherShown ? 'other' : settings.delimiter;
  return (
    <section className="json-side-section csv-reading" aria-labelledby={title}>
      <h2 id={title} className="csv-side-title">
        <Icon name="sliders" size={18} />
        {t.reading}
        <small>
          <span aria-hidden="true">{detected}</span>
          <span className="visually-hidden">
            {t.delimiterNames[summary.delimiter] ?? detected},
          </span>{' '}
          · {encodingName}
        </small>
      </h2>
      <label className="json-field">
        <span>{t.delimiter}</span>
        <span className="json-select">
          <select
            value={selectValue}
            onChange={(event) => {
              const chosen = event.target.value;
              if (chosen === 'other') {
                setOtherShown(true);
                return;
              }
              setOtherShown(false);
              onChange({ ...settings, delimiter: chosen });
            }}
          >
            <option value="auto">
              {t.detectDelimiter(summary.delimiterDetected ? detected : '…')}
            </option>
            {DELIMITERS.map((delimiter) => (
              <option key={delimiter} value={delimiter}>
                {delimiter === '\t'
                  ? t.delimiterNames[delimiter]
                  : `${t.delimiterNames[delimiter] ?? delimiter} (${delimiter})`}
              </option>
            ))}
            <option value="other">{t.otherDelimiter}</option>
          </select>
          <Icon name="chevron-down" size={16} />
        </span>
      </label>
      {otherShown && (
        <input
          className="json-input csv-other"
          aria-label={t.otherDelimiterLabel}
          maxLength={1}
          value={other}
          onChange={(event) => {
            const character = event.target.value;
            setOther(character);
            if (character.length === 1 && !/["\r\n]/.test(character)) {
              onChange({ ...settings, delimiter: character });
            }
          }}
        />
      )}
      <Check
        label={t.header}
        checked={settings.header}
        onChange={(header) => {
          onChange({ ...settings, header });
        }}
      />
      {fromFile && (
        <label className="json-field">
          <span>{t.encoding}</span>
          <span className="json-select">
            <select
              value={settings.encoding}
              onChange={(event) => {
                onChange({ ...settings, encoding: event.target.value as ReadSettings['encoding'] });
              }}
            >
              <option value="auto">{t.detectDelimiter(encodingName)}</option>
              <option value="utf-8">UTF-8</option>
              <option value="windows-1252">Windows-1252</option>
            </select>
            <Icon name="chevron-down" size={16} />
          </span>
        </label>
      )}
      <Check
        label={t.naAsEmpty}
        checked={settings.naAsEmpty}
        onChange={(naAsEmpty) => {
          onChange({ ...settings, naAsEmpty });
        }}
      />
    </section>
  );
}
