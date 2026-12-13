import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';

import { DataGrid, GRID_ROW_HEIGHT, type GridColumn, type GridPlace } from './DataGrid';

const COLUMNS: GridColumn[] = Array.from({ length: 40 }, (_, column) => ({
  key: String(column),
  width: 120,
  align: column === 0 ? 'end' : 'start',
  sort: column === 1 ? 'ascending' : undefined,
  selected: column === 2,
}));

function Grid({
  rows = 100_000,
  onRange = vi.fn(),
  onOpenColumn = vi.fn(),
  onSort = vi.fn(),
  onCopy = vi.fn(),
  onResize = vi.fn(),
}: {
  rows?: number;
  onRange?: (from: number, to: number, columnFrom: number, columnTo: number) => void;
  onOpenColumn?: (column: number) => void;
  onSort?: (column: number) => void;
  onCopy?: (place: GridPlace) => void;
  onResize?: (column: number, width: number) => void;
}): React.JSX.Element {
  const [active, setActive] = useState<GridPlace>({ row: 0, column: 0 });
  const [request, setRequest] = useState(0);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setActive({ row: 5_000, column: 30 });
          setRequest((value) => value + 1);
        }}
      >
        go
      </button>
      <DataGrid
        label="Table"
        columns={COLUMNS}
        rowCount={rows}
        header={(column) => `h${String(column)}`}
        corner="#"
        rowLabel={(row) => String(row + 2)}
        rowClass={(row) => (row === 1 ? 'is-marked' : undefined)}
        cell={(row, column) =>
          row === 3 ? undefined : { content: `r${String(row)}c${String(column)}` }
        }
        onRange={onRange}
        active={active}
        onActive={setActive}
        focusRequest={request}
        onOpenColumn={onOpenColumn}
        onSort={onSort}
        onCopy={onCopy}
        onResize={onResize}
        emptyText="No row."
      />
    </>
  );
}

describe('DataGrid', () => {
  it('draws only the rows and columns in sight (spec 4, performance)', () => {
    const onRange = vi.fn();
    render(<Grid onRange={onRange} />);
    const grid = screen.getByRole('grid', { name: 'Table' });
    expect(grid).toHaveAttribute('aria-rowcount', '100001');
    expect(grid).toHaveAttribute('aria-colcount', '41');
    expect(screen.getAllByRole('row').length).toBeLessThan(40);
    expect(screen.queryByText('r0c30')).not.toBeInTheDocument();
    expect(onRange).toHaveBeenLastCalledWith(0, 17, 0, 8);
    expect(screen.getByRole('columnheader', { name: /h1/ })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    expect(screen.getAllByRole('row')[2]).toHaveClass('is-marked');
  });

  it('scrolls to a cell asked for and gives it the keyboard', () => {
    render(<Grid />);
    fireEvent.click(screen.getByRole('button', { name: 'go' }));
    expect(screen.getByText('r5000c30')).toHaveFocus();
    expect(screen.getByRole('grid').scrollTop).toBe(
      5_000 * GRID_ROW_HEIGHT - (600 - 72) + GRID_ROW_HEIGHT,
    );
  });

  it('follows the keys of the ARIA grid', () => {
    const onOpenColumn = vi.fn();
    const onSort = vi.fn();
    const onCopy = vi.fn();
    const onResize = vi.fn();
    render(
      <Grid onOpenColumn={onOpenColumn} onSort={onSort} onCopy={onCopy} onResize={onResize} />,
    );
    const start = screen.getByText('r0c0');
    start.focus();
    const key = (name: string, options: object = {}) => {
      fireEvent.keyDown(document.activeElement ?? start, { key: name, ...options });
    };
    key('ArrowRight');
    key('ArrowDown');
    expect(screen.getByText('r1c1')).toHaveFocus();
    key('c', { ctrlKey: true });
    expect(onCopy).toHaveBeenCalledWith({ row: 1, column: 1 });
    key('End');
    expect(screen.getByText('r1c39')).toHaveFocus();
    key('Home');
    key('PageDown');
    expect(screen.getByText('r16c0')).toHaveFocus();
    key('PageUp');
    expect(screen.getByText('r1c0')).toHaveFocus();
    key('End', { ctrlKey: true });
    expect(screen.getByText('r99999c39')).toHaveFocus();
    key('Home', { ctrlKey: true });
    key('ArrowUp');
    expect(screen.getByRole('columnheader', { name: /h0/ })).toHaveFocus();
    key('ArrowLeft');
    key('Enter');
    expect(onOpenColumn).toHaveBeenCalledWith(0);
    key(' ');
    expect(onSort).toHaveBeenCalledWith(0);
    key('ArrowRight', { altKey: true });
    expect(onResize).toHaveBeenCalledWith(0, 136);
    key('PageDown');
    expect(screen.getByText('r14c0')).toHaveFocus();
    key('x');
  });

  it('changes a width by dragging the edge of a header', () => {
    const onResize = vi.fn();
    render(<Grid onResize={onResize} />);
    const handle = document.querySelector('.grid-resize');
    if (handle === null) throw new Error('No handle');
    Object.assign(handle, { setPointerCapture: vi.fn() });
    fireEvent.pointerDown(handle, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 150, pointerId: 1 });
    fireEvent.pointerUp(handle, { pointerId: 1 });
    fireEvent.pointerMove(handle, { clientX: 400, pointerId: 1 });
    expect(onResize).toHaveBeenCalledTimes(1);
    expect(onResize).toHaveBeenCalledWith(0, 170);
  });

  it('says when the view has no row, and takes the Tab key when its cell is away', () => {
    const { unmount } = render(<Grid rows={0} />);
    expect(screen.getByText('No row.')).toBeInTheDocument();
    unmount();
    render(<Grid />);
    const grid = screen.getByRole('grid');
    grid.scrollTop = 40_000;
    fireEvent.scroll(grid);
    expect(grid).toHaveAttribute('tabindex', '0');
    fireEvent.focus(grid);
    expect(screen.getByText('r0c0')).toHaveFocus();
  });
});
