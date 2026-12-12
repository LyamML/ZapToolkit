import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';

/** Height of a row (spec § 2.3) and of the header, in pixels. */
export const GRID_ROW_HEIGHT = 32;
export const GRID_HEAD_HEIGHT = 72;
/** Width of the column of row numbers. */
export const GRID_NUMBER_WIDTH = 64;
const MIN_WIDTH = 56;
const MAX_WIDTH = 640;
const RESIZE_STEP = 16;
/** Rows and columns drawn past the edges, so that a short scroll shows no gap. */
const OVERSCAN_ROWS = 8;
const OVERSCAN_COLUMNS = 2;
/** Size assumed when the browser gives none (a test page). */
const FALLBACK = { width: 1000, height: 600 };

export interface GridColumn {
  readonly key: string;
  readonly width: number;
  readonly align: 'start' | 'end';
  readonly sort: 'ascending' | 'descending' | undefined;
  readonly selected: boolean;
}

export interface GridCell {
  readonly content: ReactNode;
  readonly className?: string | undefined;
  readonly title?: string | undefined;
}

/** The cell with the keyboard: a row of the view (-1 for the header) and a column. */
export interface GridPlace {
  readonly row: number;
  readonly column: number;
}

export interface DataGridProps {
  readonly label: string;
  readonly columns: readonly GridColumn[];
  /** Rows of the view. */
  readonly rowCount: number;
  readonly header: (column: number) => ReactNode;
  /** The text of the header of the row numbers. */
  readonly corner: string;
  /** The number of a row as the file gives it, or nothing while its row is on its way. */
  readonly rowLabel: (row: number) => ReactNode;
  readonly rowClass?: (row: number) => string | undefined;
  /** A cell, or nothing while its row is on its way. */
  readonly cell: (row: number, column: number) => GridCell | undefined;
  /** The rows and columns now in sight (the end excluded). */
  readonly onRange: (from: number, to: number, columnFrom: number, columnTo: number) => void;
  readonly active: GridPlace;
  readonly onActive: (place: GridPlace) => void;
  /** Changes when the keyboard must go to the active cell (« Aller à la ligne »). */
  readonly focusRequest: number;
  readonly onOpenColumn: (column: number) => void;
  readonly onSort: (column: number) => void;
  readonly onCopy: (place: GridPlace) => void;
  readonly onResize: (column: number, width: number) => void;
  /** Said in place of the rows when the view has none. */
  readonly emptyText: string;
}

interface Viewport {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
}

/** The whole numbers from `from` to `to`, `to` excluded. */
function span(from: number, to: number): number[] {
  return Array.from({ length: Math.max(0, to - from) }, (_, index) => from + index);
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}

/** The first index whose start is past `offset`, minus one: the column at that place. */
function columnAt(starts: readonly number[], offset: number): number {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if ((starts[middle] ?? 0) <= offset) low = middle;
    else high = middle - 1;
  }
  return low;
}

/**
 * A grid that draws only the rows and columns in sight (spec § 2.3, question 17): the page
 * may have 100 000 rows, the document holds about forty. Follows the ARIA « grid » pattern:
 * one cell in the tab order, arrows, Page Up / Page Down, Home / End, Ctrl Home / Ctrl End;
 * Enter on a header opens its column, Space sorts it, Alt ← / → change its width; Ctrl C
 * copies the active cell. Every text is a React text node: no HTML from a cell is ever read.
 */
export function DataGrid({
  label,
  columns,
  rowCount,
  header,
  corner,
  rowLabel,
  rowClass,
  cell,
  onRange,
  active,
  onActive,
  focusRequest,
  onOpenColumn,
  onSort,
  onCopy,
  onResize,
  emptyText,
}: DataGridProps): React.JSX.Element {
  const scroller = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState<Viewport>({ top: 0, left: 0, ...FALLBACK });
  /** Set by a key or a request: the active cell takes the focus once drawn. */
  const wantFocus = useRef(false);

  const starts = useMemo(() => {
    const offsets: number[] = [];
    let at = 0;
    for (const column of columns) {
      offsets.push(at);
      at += column.width;
    }
    offsets.push(at);
    return offsets;
  }, [columns]);
  const totalWidth = GRID_NUMBER_WIDTH + (starts[starts.length - 1] ?? 0);
  const totalHeight = GRID_HEAD_HEIGHT + rowCount * GRID_ROW_HEIGHT;

  const measure = useCallback(() => {
    const element = scroller.current;
    if (element === null) return;
    setViewport({
      top: element.scrollTop,
      left: element.scrollLeft,
      width: element.clientWidth === 0 ? FALLBACK.width : element.clientWidth,
      height: element.clientHeight === 0 ? FALLBACK.height : element.clientHeight,
    });
  }, []);

  useLayoutEffect(() => {
    measure();
    const element = scroller.current;
    if (element === null || typeof ResizeObserver !== 'function') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [measure]);

  const bodyHeight = Math.max(0, viewport.height - GRID_HEAD_HEIGHT);
  const pageRows = Math.max(1, Math.floor(bodyHeight / GRID_ROW_HEIGHT) - 1);
  const firstRow = Math.floor(viewport.top / GRID_ROW_HEIGHT);
  const lastRow = Math.min(rowCount, Math.ceil((viewport.top + bodyHeight) / GRID_ROW_HEIGHT));
  const firstColumn = columns.length === 0 ? 0 : columnAt(starts, viewport.left);
  const lastColumn =
    columns.length === 0
      ? 0
      : Math.min(
          columns.length,
          columnAt(starts, viewport.left + viewport.width - GRID_NUMBER_WIDTH) + 1,
        );

  useEffect(() => {
    onRange(firstRow, Math.max(firstRow, lastRow), firstColumn, lastColumn);
  }, [onRange, firstRow, lastRow, firstColumn, lastColumn]);

  const drawnRows = {
    from: Math.max(0, firstRow - OVERSCAN_ROWS),
    to: Math.min(rowCount, lastRow + OVERSCAN_ROWS),
  };
  const drawnColumns = {
    from: Math.max(0, firstColumn - OVERSCAN_COLUMNS),
    to: Math.min(columns.length, lastColumn + OVERSCAN_COLUMNS),
  };
  const activeDrawn =
    active.column >= drawnColumns.from &&
    active.column < drawnColumns.to &&
    (active.row === -1 || (active.row >= drawnRows.from && active.row < drawnRows.to));

  /** Scrolls so that a cell is whole on screen, then draws what is now in sight. */
  const reveal = useCallback(
    (place: GridPlace) => {
      const element = scroller.current;
      if (element === null) return;
      const height = element.clientHeight === 0 ? FALLBACK.height : element.clientHeight;
      const width = element.clientWidth === 0 ? FALLBACK.width : element.clientWidth;
      if (place.row >= 0) {
        const top = place.row * GRID_ROW_HEIGHT;
        const room = height - GRID_HEAD_HEIGHT;
        if (top < element.scrollTop) element.scrollTop = top;
        else if (top + GRID_ROW_HEIGHT > element.scrollTop + room) {
          element.scrollTop = top + GRID_ROW_HEIGHT - room;
        }
      }
      const left = starts[place.column] ?? 0;
      const right = starts[place.column + 1] ?? left;
      const room = width - GRID_NUMBER_WIDTH;
      if (left < element.scrollLeft) element.scrollLeft = left;
      else if (right > element.scrollLeft + room) element.scrollLeft = Math.min(left, right - room);
      measure();
    },
    [starts, measure],
  );

  // « Aller à la ligne » and the like: show the active cell and give it the keyboard.
  const lastRequest = useRef(focusRequest);
  useLayoutEffect(() => {
    if (lastRequest.current === focusRequest) return;
    lastRequest.current = focusRequest;
    wantFocus.current = true;
    reveal(active);
  }, [focusRequest, active, reveal]);

  // In the commit itself: a key pressed right after another finds the focus already moved.
  useLayoutEffect(() => {
    if (!wantFocus.current || !activeDrawn) return;
    wantFocus.current = false;
    scroller.current
      ?.querySelector<HTMLElement>(`[data-place="${String(active.row)}:${String(active.column)}"]`)
      ?.focus({ preventScroll: true });
  });

  function move(place: GridPlace): void {
    const next = {
      row: clamp(place.row, -1, Math.max(-1, rowCount - 1)),
      column: clamp(place.column, 0, Math.max(0, columns.length - 1)),
    };
    wantFocus.current = true;
    onActive(next);
    reveal(next);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (columns.length === 0) return;
    const { row, column } = active;
    const control = event.ctrlKey || event.metaKey;
    if (row === -1 && event.altKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      const width = columns[column]?.width ?? MIN_WIDTH;
      const step = event.key === 'ArrowLeft' ? -RESIZE_STEP : RESIZE_STEP;
      onResize(column, clamp(width + step, MIN_WIDTH, MAX_WIDTH));
      return;
    }
    const moves: Record<string, GridPlace | undefined> = {
      ArrowDown: { row: row + 1, column },
      ArrowUp: { row: row - 1, column },
      ArrowRight: { row, column: column + 1 },
      ArrowLeft: { row, column: column - 1 },
      PageDown: { row: row === -1 ? pageRows - 1 : row + pageRows, column },
      PageUp: { row: Math.max(row === -1 ? -1 : 0, row - pageRows), column },
      Home: control ? { row: rowCount > 0 ? 0 : -1, column: 0 } : { row, column: 0 },
      End: control
        ? { row: rowCount - 1, column: columns.length - 1 }
        : { row, column: columns.length - 1 },
    };
    const target = moves[event.key];
    if (target !== undefined) {
      event.preventDefault();
      move(target);
      return;
    }
    if (row === -1 && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      if (event.key === 'Enter') onOpenColumn(column);
      else onSort(column);
      return;
    }
    if (control && event.key.toLowerCase() === 'c' && row >= 0) {
      event.preventDefault();
      onCopy(active);
    }
  }

  /** Without the active cell in the document, the grid itself takes the Tab key. */
  function onGridFocus(event: React.FocusEvent<HTMLDivElement>): void {
    if (event.target === scroller.current && !activeDrawn) {
      wantFocus.current = true;
      reveal(active);
    }
  }

  const rowWidth = totalWidth;
  const headerCells: ReactNode[] = [];
  for (const column of span(drawnColumns.from, drawnColumns.to)) {
    const info = columns[column];
    if (info === undefined) continue;
    const isActive = active.row === -1 && active.column === column;
    headerCells.push(
      <div
        key={info.key}
        role="columnheader"
        aria-colindex={column + 2}
        aria-sort={info.sort ?? 'none'}
        aria-selected={info.selected}
        tabIndex={isActive ? 0 : -1}
        data-place={`-1:${String(column)}`}
        className={`grid-th${info.selected ? ' is-selected' : ''}`}
        style={{ left: GRID_NUMBER_WIDTH + (starts[column] ?? 0), width: info.width }}
        onFocus={() => {
          if (!isActive) onActive({ row: -1, column });
        }}
      >
        {header(column)}
        <ResizeHandle
          width={info.width}
          onResize={(width) => {
            onResize(column, clamp(width, MIN_WIDTH, MAX_WIDTH));
          }}
        />
      </div>,
    );
  }

  const rows: ReactNode[] = [];
  for (const row of span(drawnRows.from, drawnRows.to)) {
    const cells: ReactNode[] = [];
    for (const column of span(drawnColumns.from, drawnColumns.to)) {
      const info = columns[column];
      if (info === undefined) continue;
      const content = cell(row, column);
      const isActive = active.row === row && active.column === column;
      cells.push(
        <div
          key={info.key}
          role="gridcell"
          aria-colindex={column + 2}
          tabIndex={isActive ? 0 : -1}
          data-place={`${String(row)}:${String(column)}`}
          title={content?.title}
          className={`grid-td${info.align === 'end' ? ' is-end' : ''}${
            info.selected ? ' is-selected' : ''
          }${isActive ? ' is-active' : ''}${content?.className === undefined ? '' : ` ${content.className}`}`}
          style={{ left: GRID_NUMBER_WIDTH + (starts[column] ?? 0), width: info.width }}
          onMouseDown={() => {
            onActive({ row, column });
          }}
          onFocus={() => {
            if (!isActive) onActive({ row, column });
          }}
        >
          {content?.content}
        </div>,
      );
    }
    const extra = rowClass?.(row);
    rows.push(
      <div
        key={row}
        role="row"
        aria-rowindex={row + 2}
        className={`grid-tr${extra === undefined ? '' : ` ${extra}`}`}
        style={{ top: GRID_HEAD_HEIGHT + row * GRID_ROW_HEIGHT, width: rowWidth }}
      >
        <div role="rowheader" aria-colindex={1} className="grid-num">
          {rowLabel(row)}
        </div>
        {cells}
      </div>,
    );
  }

  return (
    <div
      ref={scroller}
      className="data-grid"
      role="grid"
      aria-label={label}
      aria-rowcount={rowCount + 1}
      aria-colcount={columns.length + 1}
      tabIndex={activeDrawn ? -1 : 0}
      onScroll={measure}
      onKeyDown={onKeyDown}
      onFocus={onGridFocus}
    >
      <div className="grid-canvas" style={{ width: totalWidth, height: totalHeight }}>
        <div role="rowgroup" className="grid-head" style={{ width: totalWidth }}>
          <div role="row" aria-rowindex={1} className="grid-head-row">
            <div role="columnheader" aria-colindex={1} className="grid-corner">
              {corner}
            </div>
            {headerCells}
          </div>
        </div>
        <div role="rowgroup">{rows}</div>
        {rowCount === 0 && (
          <p className="grid-empty" style={{ top: GRID_HEAD_HEIGHT }}>
            {emptyText}
          </p>
        )}
      </div>
    </div>
  );
}

/** The edge of a header: dragged, it changes the width of its column. */
function ResizeHandle({
  width,
  onResize,
}: {
  readonly width: number;
  readonly onResize: (width: number) => void;
}): React.JSX.Element {
  const start = useRef<{ x: number; width: number } | undefined>(undefined);
  function onPointerDown(event: PointerEvent<HTMLSpanElement>): void {
    event.preventDefault();
    event.stopPropagation();
    start.current = { x: event.clientX, width };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function onPointerMove(event: PointerEvent<HTMLSpanElement>): void {
    const from = start.current;
    if (from !== undefined) onResize(from.width + event.clientX - from.x);
  }
  function onPointerUp(): void {
    start.current = undefined;
  }
  return (
    <span
      className="grid-resize"
      aria-hidden="true"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    />
  );
}
