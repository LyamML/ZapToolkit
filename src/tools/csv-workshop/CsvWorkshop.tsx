import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import { csvToDataHandoff, workshopHandoff } from '../../app/handoff/TextHandoff';
import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolAlias } from '../../app/registry/ToolRegistry';
import { navigate } from '../../app/router/router';
import type { SaveTarget } from '../../engines/csv/CsvWorkshop';
import type { TableFilter } from '../../engines/csv/query/TableQuery';
import type { GridPlace } from '../../ui/DataGrid';
import { Icon } from '../../ui/icons';
import { saveFile } from '../../ui/saveFile';
import { useStore } from '../../ui/store';
import { ToolBand } from '../../ui/ToolBand';
import { ToolHelp } from '../../ui/ToolHelp';
import { useFileDrop } from '../../ui/useFileDrop';
import { useModalDialog } from '../../ui/useModalDialog';
import { useNarrow } from '../../ui/useNarrow';
import { Banner, StatusLine } from '../json-workshop/parts';
import { isCsvPreset, tabOf, type CsvTab } from './aliases';
import { CheckView } from './CheckView';
import { ColumnsView } from './ColumnsView';
import type { CsvWorkshopSession } from './CsvWorkshopSession';
import { CSV_WORKSHOP_ID } from './definition';
import { EmptyScreen, FileButton, OpeningCard } from './EmptyScreen';
import { EXAMPLE_CSV, EXAMPLE_NAME } from './example';
import {
  columnLetters,
  columnsInOrder,
  delimiterShown,
  emptyShare,
  failureText,
  filterLabel,
  formatCount,
} from './format';
import { MenuButton, type MenuItem } from './Menus';
import { outputName, type ProblemAction } from './rules';
import { ColumnDetail, ReadingSection } from './SidePanel';
import { TableView } from './TableView';
import { texts } from './texts';

/** How long the search waits after a key (spec § 2.3). */
const SEARCH_DELAY_MS = 250;
/** How long « Copié » stays. */
const COPIED_MS = 2_000;

const LINE_BREAK_NAMES: Readonly<Record<string, string>> = {
  '\r\n': 'CRLF',
  '\n': 'LF',
  '\r': 'CR',
};

/** The order of the tabs, for the arrows. */
const TABS: readonly CsvTab[] = ['table', 'columns', 'check'];

/** A paste inside the grid is not a new table: Ctrl V there never replaces it. */
function inGrid(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[role="grid"]') !== null;
}

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.closest('input, textarea, select') !== null)
  );
}

export interface CsvWorkshopProps {
  readonly alias: ToolAlias;
  readonly session: CsvWorkshopSession;
}

/**
 * The CSV workshop (D-069, mock-up docs/mockups/csv-workshop.html), lot 1 « Voir »: open a
 * table, read its summary, sort, filter, search, see each column and the faults of form,
 * save it. The table lives in the worker; the page shows what the session gives.
 */
export function CsvWorkshop({ alias, session }: CsvWorkshopProps): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const state = useStore(session);
  const narrow = useNarrow();
  const { summary, query } = state;
  const preset = isCsvPreset(alias.preset) ? alias.preset : 'table';
  const [tab, setTab] = useState<CsvTab>(() => tabOf(preset));
  const [selected, setSelected] = useState<number | undefined>(undefined);
  const [active, setActive] = useState<GridPlace>({ row: 0, column: 0 });
  const [activeCell, setActiveCell] = useState<{ key: string; value: string } | undefined>(
    undefined,
  );
  const [focusRequest, setFocusRequest] = useState(0);
  const [widths, setWidths] = useState<ReadonlyMap<number, number>>(new Map());
  const [searchInput, setSearchInput] = useState('');
  const [searchShown, setSearchShown] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [localNotice, setLocalNotice] = useState<string | undefined>(undefined);
  const [viewOnly, setViewOnly] = useState(false);
  const [guard, setGuard] = useState(true);
  const [guarded, setGuarded] = useState<number | undefined>(undefined);
  const messageTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const searchField = useRef<HTMLInputElement>(null);
  const summaryRef = useRef<HTMLParagraphElement>(null);
  const tabRefs = useRef(new Map<CsvTab, HTMLButtonElement>());
  const baseId = useId();
  const drawerId = `${baseId}-drawer`;
  const drawerTitle = `${baseId}-drawer-title`;
  const note = t.aliasNotes[preset];
  const filtered = query.filters.length > 0 || query.search !== '';
  const count = useCallback((value: number) => formatCount(value, locale), [locale]);

  // Another address of the tool (search, link) keeps the page: follow its tab.
  const [shownPreset, setShownPreset] = useState(preset);
  if (shownPreset !== preset) {
    setShownPreset(preset);
    setTab(tabOf(preset));
  }

  // A new table: its own columns, widths and cells.
  const [shownSummary, setShownSummary] = useState(summary);
  const [searchFocus, setSearchFocus] = useState(0);
  if (shownSummary !== summary) {
    setShownSummary(summary);
    setWidths(new Map());
    setActive({ row: 0, column: 0 });
    if (selected !== undefined && (summary === undefined || selected >= summary.columns)) {
      setSelected(undefined);
    }
    if (summary !== undefined && shownSummary === undefined) {
      setSearchInput('');
      setViewOnly(false);
      if (preset === 'sort-filter') {
        setSearchShown(true);
        setSearchFocus((request) => request + 1);
      }
    }
  }

  // A table just opened: the focus goes to its summary, which a screen reader then reads, and
  // the opening is said (example, file, paste: the button used is gone).
  const [shownOpened, setShownOpened] = useState(state.opened);
  const [summaryFocus, setSummaryFocus] = useState(0);
  if (shownOpened !== state.opened) {
    setShownOpened(state.opened);
    if (summary !== undefined) {
      setMessage(
        t.opened(
          summary.name ?? `${t.pastedName}.csv`,
          t.size(count(summary.rows), count(summary.columns), summary.rows, summary.columns),
        ),
      );
      if (preset !== 'sort-filter') setSummaryFocus((request) => request + 1);
    }
  }
  useEffect(() => {
    if (summaryFocus > 0) summaryRef.current?.focus();
  }, [summaryFocus]);

  // The search field takes the keyboard when it is asked for (sort-filter, the phone's icon).
  useEffect(() => {
    if (searchFocus > 0) searchField.current?.focus();
  }, [searchFocus]);

  useEffect(
    () => () => {
      clearTimeout(messageTimer.current);
    },
    [],
  );

  const say = useCallback((text: string) => {
    clearTimeout(messageTimer.current);
    setMessage(text);
    messageTimer.current = setTimeout(() => {
      setMessage('');
    }, COPIED_MS);
  }, []);

  // The search runs 250 ms after the last key.
  useEffect(() => {
    if (state.phase !== 'open') return undefined;
    const timer = setTimeout(() => {
      void session.setSearch(searchInput.trim());
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [searchInput, session, state.phase]);

  // Ctrl V anywhere on the page: a file or a table (spec § 2.1, step 2).
  useEffect(() => {
    function onPaste(event: ClipboardEvent): void {
      if (
        isTyping(event.target) ||
        inGrid(event.target) ||
        document.querySelector('dialog[open]') !== null
      ) {
        return;
      }
      const data = event.clipboardData;
      if (data === null) return;
      const files = [...data.files];
      if (files.length > 0) {
        event.preventDefault();
        void session.openFiles(files);
        return;
      }
      const text = data.getData('text/plain');
      if (text.trim() !== '') {
        event.preventDefault();
        void session.openText(text, `${t.pastedName}.csv`);
      }
    }
    document.addEventListener('paste', onPaste);
    return () => {
      document.removeEventListener('paste', onPaste);
    };
  }, [session, t.pastedName]);

  // The status line says the whole value of the active cell.
  const activeRow =
    state.phase === 'open' && active.row >= 0
      ? state.window?.rows[active.row - state.window.from]
      : undefined;
  const activeKey =
    activeRow === undefined
      ? undefined
      : `${String(state.version)}:${String(activeRow.row)}:${String(active.column)}`;
  const activeValue =
    activeCell !== undefined && activeCell.key === activeKey ? activeCell.value : undefined;
  useEffect(() => {
    if (activeRow === undefined || activeKey === undefined) return undefined;
    let current = true;
    void session.cellValue(activeRow.row, active.column).then(
      (value) => {
        if (current && value !== undefined) setActiveCell({ key: activeKey, value });
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [activeRow, activeKey, active.column, session]);

  const openFiles = useCallback(
    (files: readonly File[]) => {
      void session.openFiles(files);
    },
    [session],
  );
  const drop = useFileDrop(openFiles, false);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
  }, []);
  const drawerShown = narrow && drawerOpen;
  const drawerDialog = useModalDialog({ open: drawerShown, onClose: closeDrawer });

  const showRange = useCallback(
    (from: number, to: number, columnFrom: number, columnTo: number) => {
      session.showRange(from, to, columnFrom, columnTo);
    },
    [session],
  );

  const openColumn = useCallback(
    (column: number) => {
      setSelected(column);
      if (narrow) setDrawerOpen(true);
    },
    [narrow],
  );

  const sortColumn = useCallback(
    (column: number) => {
      const sort = query.sort;
      if (sort?.column !== column) void session.setSort({ column, direction: 'asc' });
      else if (sort.direction === 'asc') void session.setSort({ column, direction: 'desc' });
      else void session.setSort(undefined);
    },
    [query.sort, session],
  );

  const copyCell = useCallback(
    (place: GridPlace) => {
      const row = state.window?.rows[place.row - state.window.from];
      if (row === undefined) return;
      void session.cellValue(row.row, place.column).then(async (value) => {
        if (value === undefined) return;
        await navigator.clipboard.writeText(value).then(
          () => {
            say(t.copied);
          },
          () => undefined,
        );
      });
    },
    [state.window, session, say, t.copied],
  );

  const resize = useCallback((column: number, width: number) => {
    setWidths((current) => new Map(current).set(column, width));
  }, []);

  const filter = useCallback(
    (added: TableFilter) => {
      setTab('table');
      setDrawerOpen(false);
      void session.addFilter(added);
    },
    [session],
  );

  /** « Aller à la ligne » (spec § 2.4): the table, the row, the cell in question. */
  async function goTo(action: ProblemAction): Promise<void> {
    setTab('table');
    if (action.kind === 'rows') {
      await session.addFilter({ kind: 'rows', set: action.set });
      return;
    }
    if (action.kind === 'column') {
      setSelected(action.column);
      setActive({ row: -1, column: action.column });
      setFocusRequest((request) => request + 1);
      return;
    }
    let position = await session.locate(action.row);
    if (position < 0) {
      // Hidden by a filter or the search: the whole table again, sorted as it was.
      setSearchInput('');
      await session.setSearch('');
      while (session.getState().query.filters.length > 0) await session.removeFilter(0);
      position = await session.locate(action.row);
    }
    setActive({ row: Math.max(0, position), column: action.column });
    setFocusRequest((request) => request + 1);
  }

  async function save(target: SaveTarget): Promise<void> {
    if (summary === undefined) return;
    setLocalNotice(undefined);
    const request = { target, guard, viewOnly: viewOnly && filtered };
    if (target === 'clipboard') {
      const copied = await session.save(request);
      if (copied === undefined) return;
      await navigator.clipboard.writeText(copied.text).then(
        () => {
          say(t.copied);
        },
        () => undefined,
      );
      return;
    }
    const written = await session.saveFile(request);
    if (written === undefined) return;
    const type =
      target === 'json'
        ? 'application/json'
        : summary.delimiter === '\t' && target === 'as-received'
          ? 'text/tab-separated-values'
          : 'text/csv';
    saveFile(written.bytes, outputName(summary, target, t.pastedName), `${type};charset=utf-8`);
    if (written.guarded > 0) say(t.savedGuarded(count(written.guarded), written.guarded));
  }

  /** « Autre format… », « Ouvrir dans l'Atelier JSON » (spec § 2.7): never in the address. */
  async function handOver(to: 'data' | 'json'): Promise<void> {
    setLocalNotice(undefined);
    const written = await session.save({
      target: to === 'json' ? 'json' : 'as-received',
      guard: false,
      viewOnly: viewOnly && filtered,
    });
    if (written === undefined) return;
    const text = written.text.replace(/^\u{feff}/u, '');
    const handed = to === 'json' ? workshopHandoff.offer(text) : csvToDataHandoff.offer(text);
    if (!handed) {
      setLocalNotice(t.tooBigToPass);
      return;
    }
    navigate(to === 'json' ? '/data/json' : '/data/convert');
  }

  const refreshGuarded = useCallback(
    (only: boolean) => {
      setGuarded(undefined);
      void session.guardedCount(only).then(setGuarded);
    },
    [session],
  );

  // Kept at the same place in both screens: what it says when a table opens is heard.
  const live = (
    <p className="visually-hidden" role="status">
      {message}
    </p>
  );

  // ---- Empty screen and opening ----
  if (state.phase !== 'open' || summary === undefined) {
    const refusal = state.notice;
    return (
      <>
        {live}
        <div className="csv-tool is-empty">
          <ToolBand
            toolId={CSV_WORKSHOP_ID}
            toolName={t.toolName}
            description={t.subtitle}
            icon="grid"
            tint="green"
          />
          <div className="csv-empty-wrap">
            {refusal !== undefined && (
              <div className="csv-refusal" role="alert">
                <Icon name="alert" size={18} />
                <p>
                  {refusal.name !== undefined && <strong>{refusal.name} </strong>}
                  {failureText(refusal.failure, t, locale)}
                </p>
              </div>
            )}
            {state.phase === 'opening' && state.opening !== undefined ? (
              <OpeningCard
                t={t}
                name={state.opening.name}
                done={state.opening.progress?.done ?? 0}
                rows={
                  state.opening.progress === undefined
                    ? undefined
                    : t.openingRows(count(state.opening.progress.rows))
                }
                onCancel={() => {
                  session.cancelOpening();
                }}
              />
            ) : (
              <EmptyScreen
                t={t}
                note={note}
                onFiles={openFiles}
                onText={(text) => {
                  void session.openText(text, `${t.pastedName}.csv`);
                }}
                onExample={() => {
                  void session.openText(EXAMPLE_CSV, EXAMPLE_NAME);
                }}
              />
            )}
          </div>
        </div>
        <Help t={t} onExample={() => void session.openText(EXAMPLE_CSV, EXAMPLE_NAME)} />
      </>
    );
  }

  // ---- A table is open ----
  const profile = selected === undefined ? undefined : summary.profiles[selected];
  const share = emptyShare(summary, locale);
  const problems = summary.problems.length;
  const sortName = query.sort === undefined ? undefined : (summary.names[query.sort.column] ?? '');
  const receivedHint = [
    t.asReceived,
    delimiterShown(summary.delimiter, t),
    'UTF-8',
    LINE_BREAK_NAMES[summary.received.lineBreak] ?? 'LF',
    ...(summary.received.bom ? ['BOM'] : []),
  ].join(' · ');
  const onlyShown = viewOnly && filtered;
  /** A delimiter as read aloud: « point-virgule », not « ; ». */
  const delimiterSaid = (delimiter: string) =>
    (t.delimiterNames[delimiter] ?? delimiter).toLocaleLowerCase(locale);
  const receivedSaid = [
    t.asReceived,
    delimiterSaid(summary.delimiter),
    'UTF-8',
    LINE_BREAK_NAMES[summary.received.lineBreak] ?? 'LF',
    ...(summary.received.bom ? ['BOM'] : []),
  ].join(', ');

  const saveItems: MenuItem[] = [
    {
      kind: 'action',
      key: 'csv',
      label: t.saveCsv,
      hint: receivedHint,
      hintLabel: receivedSaid,
      onSelect: () => void save('as-received'),
    },
    {
      kind: 'action',
      key: 'excel',
      label: t.excel,
      hint: '; · BOM · CRLF',
      hintLabel: `${delimiterSaid(';')}, BOM, CRLF`,
      onSelect: () => void save('excel-fr'),
    },
    { kind: 'action', key: 'json', label: t.saveJson, onSelect: () => void save('json') },
    { kind: 'separator', key: 'options' },
    {
      kind: 'check',
      key: 'view',
      label: t.viewOnly(count(state.count), state.count),
      checked: onlyShown,
      disabled: !filtered,
      onToggle: (checked) => {
        setViewOnly(checked);
        refreshGuarded(checked && filtered);
      },
    },
    {
      kind: 'check',
      key: 'guard',
      label: t.guard,
      hint: guarded === undefined ? undefined : t.guarded(count(guarded), guarded),
      checked: guard,
      onToggle: setGuard,
    },
    { kind: 'separator', key: 'other' },
    {
      kind: 'action',
      key: 'copy',
      label: t.copyTable,
      onSelect: () => void save('clipboard'),
    },
    {
      kind: 'action',
      key: 'other',
      label: t.otherFormat,
      hint: t.otherFormatHint,
      onSelect: () => void handOver('data'),
    },
    {
      kind: 'action',
      key: 'workshop',
      label: t.jsonWorkshop,
      onSelect: () => void handOver('json'),
    },
  ];

  const saveMenu = (above: boolean) => (
    <MenuButton
      label={t.save}
      items={saveItems}
      className={above ? 'btn btn-accent' : 'btn btn-accent btn-small'}
      above={above}
      onOpen={() => {
        refreshGuarded(onlyShown);
      }}
    >
      <Icon name="download" size={18} />
      <span className="json-bar-text">{t.save}</span>
      <Icon name={above ? 'chevron-up' : 'chevron-down'} size={16} />
    </MenuButton>
  );

  const summaryLine = (
    <p ref={summaryRef} className="csv-summary" aria-label={t.summaryLabel} tabIndex={-1}>
      <strong className="csv-file cell-text">{summary.name ?? `${t.pastedName}.csv`}</strong>
      <span>
        {narrow
          ? t.sizeShort(count(summary.rows), count(summary.columns))
          : t.size(count(summary.rows), count(summary.columns), summary.rows, summary.columns)}
      </span>
      {share !== undefined && !narrow && (
        <button
          type="button"
          className="csv-link"
          onClick={() => {
            setTab('columns');
          }}
        >
          {t.emptyShare(share)}
        </button>
      )}
      {summary.duplicates > 0 && (
        <button
          type="button"
          className="csv-link"
          onClick={() => {
            filter({ kind: 'rows', set: 'duplicates' });
          }}
        >
          {t.duplicates(count(summary.duplicates), summary.duplicates)}
        </button>
      )}
      {problems > 0 && (
        <button
          type="button"
          className="csv-link"
          onClick={() => {
            setTab('check');
          }}
        >
          {t.problems(count(problems), problems)}
        </button>
      )}
    </p>
  );

  const tabs: { id: CsvTab; icon: 'table' | 'columns' | 'list-check'; label: string }[] = [
    { id: 'table', icon: 'table', label: t.tabs.table },
    { id: 'columns', icon: 'columns', label: t.tabs.columns },
    { id: 'check', icon: 'list-check', label: t.tabs.check },
  ];

  const search = (
    <label className={`csv-search${narrow && !searchShown ? ' is-hidden' : ''}`}>
      <Icon name="search" size={18} />
      <input
        ref={searchField}
        type="search"
        aria-label={t.search}
        placeholder={t.search}
        value={searchInput}
        onChange={(event) => {
          setSearchInput(event.target.value);
        }}
      />
    </label>
  );

  const pills = [
    ...query.filters.map((item, index) => ({
      key: `f${String(index)}`,
      label: filterLabel(item, summary, t, locale),
      inverted: item.invert === true,
      onRemove: () => {
        void session.removeFilter(index);
        focusAfterPill();
      },
      onInvert: () => void session.invertFilter(index),
    })),
    ...(query.search === ''
      ? []
      : [
          {
            key: 'search',
            label: t.pill.search(query.search),
            inverted: false,
            onRemove: () => {
              setSearchInput('');
              void session.setSearch('');
              focusAfterPill();
            },
            onInvert: undefined,
          },
        ]),
  ];

  /** A pill removed takes its button away: the search, or the grid on a phone, gets the focus. */
  function focusAfterPill(): void {
    if (narrow && !searchShown) setFocusRequest((request) => request + 1);
    else setSearchFocus((request) => request + 1);
  }

  function onTabKey(event: KeyboardEvent<HTMLButtonElement>): void {
    const index = TABS.indexOf(tab);
    const moves: Record<string, CsvTab | undefined> = {
      ArrowRight: TABS[(index + 1) % TABS.length],
      ArrowLeft: TABS[(index - 1 + TABS.length) % TABS.length],
      Home: TABS[0],
      End: TABS[TABS.length - 1],
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setTab(next);
    tabRefs.current.get(next)?.focus();
  }

  const notices: React.JSX.Element[] = [];
  if (state.notice !== undefined) {
    const { name } = state.notice;
    notices.push(
      <Banner key="failure" title={name}>
        {failureText(state.notice.failure, t, locale)}
      </Banner>,
    );
  }
  if (localNotice !== undefined) notices.push(<Banner key="local">{localNotice}</Banner>);
  if (summary.fellBack) {
    notices.push(
      <Banner key="encoding" alert={false}>
        {t.fellBack}
      </Banner>,
    );
  }
  if (summary.columns === 1) {
    notices.push(
      <Banner key="one" alert={false}>
        {t.oneColumn}
      </Banner>,
    );
  }
  if (state.firstOnly) {
    notices.push(
      <Banner key="first" alert={false}>
        {t.firstFileOnly}
      </Banner>,
    );
  }

  let stage: React.JSX.Element;
  let statusLeft: string;
  let statusRight: string | undefined;
  let statusQuiet: string | undefined;
  if (tab === 'table') {
    stage = (
      <TableView
        summary={summary}
        count={state.count}
        window={state.window}
        sort={query.sort}
        naAsEmpty={state.settings.naAsEmpty}
        widths={widths}
        selected={selected}
        active={active}
        focusRequest={focusRequest}
        t={t}
        locale={locale}
        onActive={setActive}
        onRange={showRange}
        onOpenColumn={openColumn}
        onSort={sortColumn}
        onCopy={copyCell}
        onResize={resize}
      />
    );
    statusLeft = t.shown(count(state.count), count(summary.rows), state.count);
    statusRight =
      sortName !== undefined && query.sort !== undefined
        ? t.sortedBy(sortName, query.sort.direction === 'asc' ? t.sortAsc : t.sortDesc)
        : undefined;
    // Shown, never announced: it changes with each arrow key.
    const line = state.window?.rows[active.row - state.window.from]?.line;
    if (active.row >= 0 && line !== undefined && activeValue !== undefined) {
      const value = activeValue.trim() === '' ? t.emptyCell : activeValue;
      const shown = value.length > 60 ? `${value.slice(0, 60)}…` : value;
      statusQuiet = t.cellAt(`${columnLetters(active.column)}${String(line)}`, shown);
    }
  } else if (tab === 'columns') {
    stage = (
      <div className="csv-scroll">
        <ColumnsView
          profiles={columnsInOrder(summary.profiles, preset === 'missing')}
          rows={summary.rows}
          t={t}
          locale={locale}
          onOpen={(column) => {
            setTab('table');
            setSelected(column);
            setActive({ row: -1, column });
            setFocusRequest((request) => request + 1);
          }}
          onSeeEmpty={(column) => {
            filter({ kind: 'column', column, operator: 'empty', value: '' });
          }}
        />
      </div>
    );
    statusLeft = t.columnCount(count(summary.columns), summary.columns);
    statusRight = t.statsOver(count(summary.rows));
  } else {
    stage = (
      <div className="csv-scroll">
        <CheckView
          problems={summary.problems}
          t={t}
          locale={locale}
          onAction={(action) => void goTo(action)}
        />
      </div>
    );
    statusLeft = problems === 0 ? t.noProblem : t.problemCount(count(problems), problems);
    statusRight = undefined;
  }

  const side = (
    <>
      {profile === undefined ? (
        <p className="csv-pick">{tab === 'columns' ? t.pickColumn : t.pickHeader}</p>
      ) : (
        <ColumnDetail
          key={profile.column}
          profile={profile}
          filters={query.filters}
          t={t}
          locale={locale}
          onClose={() => {
            setSelected(undefined);
          }}
          onFilter={filter}
        />
      )}
      <ReadingSection
        summary={summary}
        settings={state.settings}
        fromFile={state.fromFile}
        t={t}
        onChange={(settings) => void session.reread(settings)}
      />
    </>
  );

  return (
    <>
      {live}
      <div className={`csv-tool json-tool${narrow ? ' has-bottom' : ''}`}>
        <ToolBand
          toolId={CSV_WORKSHOP_ID}
          toolName={t.toolName}
          description={t.subtitle}
          icon="grid"
          tint="green"
        />
        <div className="json-bar csv-bar">
          <FileButton
            className="icon-button icon-button-outlined json-open"
            label={t.openFile}
            iconOnly
            onFiles={openFiles}
          />
          {summaryLine}
          {!narrow && (
            <>
              <span className="json-spacer" />
              {saveMenu(false)}
            </>
          )}
        </div>
        <div className="csv-tabs-row">
          <div className="json-tabs csv-tabs" role="tablist" aria-label={t.views}>
            {tabs.map((entry) => (
              <button
                key={entry.id}
                ref={(element) => {
                  if (element === null) tabRefs.current.delete(entry.id);
                  else tabRefs.current.set(entry.id, element);
                }}
                type="button"
                role="tab"
                id={`${baseId}-${entry.id}`}
                aria-selected={tab === entry.id}
                aria-controls={`${baseId}-panel`}
                aria-label={
                  entry.id === 'check' && problems > 0
                    ? t.checkTab(count(problems), problems)
                    : undefined
                }
                tabIndex={tab === entry.id ? 0 : -1}
                className="json-tab"
                onClick={() => {
                  setTab(entry.id);
                }}
                onKeyDown={onTabKey}
              >
                <Icon name={entry.icon} size={16} />
                {entry.label}
                {entry.id === 'check' && problems > 0 && (
                  <span className="csv-badge">{count(problems)}</span>
                )}
              </button>
            ))}
          </div>
          <span className="json-spacer" />
          {narrow && (
            <button
              type="button"
              className="icon-button icon-button-outlined"
              aria-label={t.searchOpen}
              aria-expanded={searchShown}
              onClick={() => {
                setSearchShown((shown) => !shown);
                setSearchFocus((request) => request + 1);
              }}
            >
              <Icon name="search" size={18} />
            </button>
          )}
          {!narrow && search}
        </div>
        {narrow && searchShown && <div className="csv-search-row">{search}</div>}
        {(pills.length > 0 || (filtered && tab === 'table')) && (
          <div className="csv-pills" role="group" aria-label={t.filters}>
            {pills.map((pill) => (
              <span key={pill.key} className={`csv-pill${pill.inverted ? ' is-inverted' : ''}`}>
                {pill.onInvert === undefined ? (
                  <span className="csv-pill-label">{pill.label}</span>
                ) : (
                  <MenuButton
                    label={t.filterMenu(pill.label)}
                    buttonLabel={t.filterMenu(pill.label)}
                    className="csv-pill-label"
                    items={[
                      {
                        kind: 'action',
                        key: 'invert',
                        label: pill.inverted ? t.keep : t.invert,
                        onSelect: pill.onInvert,
                      },
                    ]}
                  >
                    {pill.label}
                  </MenuButton>
                )}
                <button
                  type="button"
                  className="csv-pill-remove"
                  aria-label={t.removeFilter(pill.label)}
                  onClick={pill.onRemove}
                >
                  <Icon name="close" size={14} />
                </button>
              </span>
            ))}
            <span className="csv-pills-count">
              {state.counting
                ? t.counting
                : narrow
                  ? t.rowsOfShort(count(state.count), count(summary.rows))
                  : t.rowsOf(count(state.count), count(summary.rows), state.count)}
            </span>
          </div>
        )}
        {notices}
        <div className={`json-panel${drop.dragging ? ' is-dragging' : ''}`} {...drop.handlers}>
          <div className={narrow ? 'csv-work is-narrow' : 'json-work csv-work'}>
            <div
              className="json-stage csv-stage"
              role="tabpanel"
              id={`${baseId}-panel`}
              aria-labelledby={`${baseId}-${tab}`}
            >
              {stage}
              <StatusLine text={statusLeft} right={statusRight} quiet={statusQuiet ?? ''} />
            </div>
            {!narrow && (
              <aside className="json-side csv-side" aria-label={t.actions}>
                {side}
              </aside>
            )}
          </div>
          {narrow && (
            <dialog
              ref={drawerDialog}
              id={drawerId}
              className="json-drawer"
              aria-labelledby={drawerTitle}
            >
              <span className="json-drawer-handle" aria-hidden="true" />
              <div className="json-drawer-head">
                <h2 id={drawerTitle}>{t.actions}</h2>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={t.close}
                  onClick={closeDrawer}
                >
                  <Icon name="close" size={18} />
                </button>
              </div>
              <div className="json-drawer-body">{side}</div>
            </dialog>
          )}
        </div>
        {narrow && (
          <div className="json-bottom">
            <button
              type="button"
              className="btn btn-ghost"
              aria-expanded={drawerShown}
              aria-controls={drawerId}
              onClick={() => {
                setDrawerOpen((open) => !open);
              }}
            >
              <Icon name="sliders" size={18} />
              {t.actions}
            </button>
            {saveMenu(true)}
          </div>
        )}
      </div>
      <Help t={t} onExample={() => void session.openText(EXAMPLE_CSV, EXAMPLE_NAME)} />
    </>
  );
}

function Help({
  t,
  onExample,
}: {
  readonly t: (typeof texts)['en'];
  readonly onExample: () => void;
}): React.JSX.Element {
  return (
    <div className="json-help">
      <ToolHelp
        steps={t.help.steps}
        tips={t.help.tips}
        action={
          <button type="button" className="btn btn-ghost btn-small" onClick={onExample}>
            {t.help.example}
          </button>
        }
      />
    </div>
  );
}
