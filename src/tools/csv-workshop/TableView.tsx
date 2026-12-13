import { useCallback, useMemo } from 'react';

import type { Locale } from '../../app/i18n/Locale';
import type { TableSummary, TableWindow } from '../../engines/csv/CsvWorkshop';
import type { TableSort } from '../../engines/csv/query/TableQuery';
import { DataGrid, type GridCell, type GridColumn, type GridPlace } from '../../ui/DataGrid';
import { Icon } from '../../ui/icons';
import { CellText } from './CellText';
import { formatCount, formatShare } from './format';
import { defaultWidth, isOutOfType } from './rules';
import type { CsvTexts } from './texts';

interface TableViewProps {
  readonly summary: TableSummary;
  readonly count: number;
  readonly window: TableWindow | undefined;
  readonly sort: TableSort | undefined;
  readonly naAsEmpty: boolean;
  readonly widths: ReadonlyMap<number, number>;
  readonly selected: number | undefined;
  readonly active: GridPlace;
  readonly focusRequest: number;
  readonly t: CsvTexts;
  readonly locale: Locale;
  readonly onActive: (place: GridPlace) => void;
  readonly onRange: (from: number, to: number, columnFrom: number, columnTo: number) => void;
  readonly onOpenColumn: (column: number) => void;
  readonly onSort: (column: number) => void;
  readonly onCopy: (place: GridPlace) => void;
  readonly onResize: (column: number, width: number) => void;
}

/** The Table tab (spec § 2.3): the grid over the rows the worker sends. */
export function TableView({
  summary,
  count,
  window,
  sort,
  naAsEmpty,
  widths,
  selected,
  active,
  focusRequest,
  t,
  locale,
  onActive,
  onRange,
  onOpenColumn,
  onSort,
  onCopy,
  onResize,
}: TableViewProps): React.JSX.Element {
  const columns = useMemo<GridColumn[]>(
    () =>
      summary.names.map((name, column) => {
        const profile = summary.profiles[column];
        return {
          key: `${String(column)}:${name}`,
          width: widths.get(column) ?? defaultWidth(profile),
          align: profile?.type === 'number' ? 'end' : 'start',
          sort:
            sort?.column === column
              ? sort.direction === 'asc'
                ? 'ascending'
                : 'descending'
              : undefined,
          selected: selected === column,
        };
      }),
    [summary, widths, sort, selected],
  );

  const header = useCallback(
    (column: number) => {
      const name = summary.names[column] ?? '';
      const profile = summary.profiles[column];
      const rows = summary.rows;
      const filled = profile === undefined ? 0 : profile.filled;
      const direction = sort?.column === column ? sort.direction : undefined;
      return (
        <>
          <span className="grid-th-top">
            <button
              type="button"
              tabIndex={-1}
              className="grid-th-name"
              onClick={() => {
                onOpenColumn(column);
              }}
            >
              <span className="cell-text">{name}</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              className={`grid-sort${direction === undefined ? '' : ' is-on'}`}
              aria-label={t.sortBy(name)}
              onClick={() => {
                onSort(column);
              }}
            >
              <Icon
                name={direction === 'asc' ? 'sort-up' : direction === 'desc' ? 'sort-down' : 'sort'}
                size={16}
              />
            </button>
          </span>
          {profile !== undefined && (
            <span className="grid-th-type">
              {t.types[profile.type]}
              {profile.outOfType > 0 && ` · ${t.outOfType(formatCount(profile.outOfType, locale))}`}
            </span>
          )}
          <span className="grid-fill" aria-hidden="true">
            <span style={{ width: `${String(rows === 0 ? 0 : (100 * filled) / rows)}%` }} />
          </span>
          <span className="visually-hidden">{t.filled(formatShare(filled, rows, locale))}</span>
        </>
      );
    },
    [summary, sort, t, locale, onOpenColumn, onSort],
  );

  const rowOf = useCallback(
    (position: number) => {
      if (window === undefined) return undefined;
      return window.rows[position - window.from];
    },
    [window],
  );

  const cell = useCallback(
    (position: number, column: number): GridCell | undefined => {
      const row = rowOf(position);
      if (row === undefined || window === undefined) return undefined;
      const text = row.cells[column - window.columnFrom];
      if (text === undefined) return undefined;
      const profile = summary.profiles[column];
      const odd = profile !== undefined && isOutOfType(text, profile, naAsEmpty);
      const cut = row.cut.includes(column);
      return {
        content: <CellText text={cut ? `${text}…` : text} t={t} />,
        className: odd ? 'is-odd' : undefined,
        title: text.length > 24 ? (cut ? `${text}…` : text) : undefined,
      };
    },
    [rowOf, window, summary, naAsEmpty, t],
  );

  const rowLabel = useCallback(
    (position: number) => {
      const row = rowOf(position);
      return row === undefined ? '' : formatCount(row.line, locale).replace(/\s/gu, '');
    },
    [rowOf, locale],
  );

  return (
    <DataGrid
      label={t.gridLabel}
      columns={columns}
      rowCount={count}
      header={header}
      corner={t.rowHeader}
      rowLabel={rowLabel}
      cell={cell}
      onRange={onRange}
      active={active}
      onActive={onActive}
      focusRequest={focusRequest}
      onOpenColumn={onOpenColumn}
      onSort={onSort}
      onCopy={onCopy}
      onResize={onResize}
      emptyText={summary.rows === 0 ? t.failures.empty : t.noRows}
    />
  );
}
