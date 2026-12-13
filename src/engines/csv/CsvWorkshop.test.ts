import { describe, expect, it } from 'vitest';

import { CsvWorkshop, DEFAULT_READ_SETTINGS, type ReadSettings } from './CsvWorkshop';
import { CSV_WORKSHOP_LIMITS } from './CsvWorkshopLimits';
import { CsvWorkshopError } from './CsvWorkshopError';

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

function opened(text: string, settings: Partial<ReadSettings> = {}): CsvWorkshop {
  const workshop = new CsvWorkshop();
  workshop.openTable(
    { kind: 'bytes', bytes: encode(text), name: 'commandes.csv' },
    { ...DEFAULT_READ_SETTINGS, ...settings },
  );
  return workshop;
}

function failure(run: () => unknown): string {
  try {
    run();
    return 'none';
  } catch (error) {
    return error instanceof CsvWorkshopError ? error.code : 'other';
  }
}

const ORDERS = [
  'n°;ville;montant',
  '1;Nantes;1 234,50',
  '2;Lyon;12,00',
  '1;Nantes;1 234,50',
  '3; Lille;=HYPERLINK("x")',
  '',
  '4;Lyon',
].join('\r\n');

describe('CsvWorkshop, opening', () => {
  it('opens a file and sums it up (spec 2.1, step 4)', () => {
    const workshop = new CsvWorkshop();
    const summary = workshop.openTable({
      kind: 'bytes',
      bytes: encode(`\u{feff}${ORDERS}\r\n`),
      name: 'commandes.csv',
    });
    expect(summary).toMatchObject({
      name: 'commandes.csv',
      rows: 6,
      columns: 3,
      names: ['n°', 'ville', 'montant'],
      delimiter: ';',
      delimiterDetected: true,
      header: true,
      encoding: 'utf-8',
      fellBack: false,
      received: { bom: true, lineBreak: '\r\n' },
      duplicates: 1,
      emptyCells: 4,
    });
    expect(summary.problems.map((problem) => [problem.kind, problem.rowCount])).toEqual([
      ['short-row', 1],
      ['empty-lines', 1],
      ['edge-spaces', 1],
    ]);
    expect(summary.profiles[0]?.type).toBe('number');
    expect(summary.profiles[2]?.type).toBe('text');
  });

  it('tells its progress while opening', () => {
    const steps: number[] = [];
    new CsvWorkshop().openTable({ kind: 'text', text: 'a,b\n1,2\n' }, DEFAULT_READ_SETTINGS, (p) =>
      steps.push(p.done),
    );
    expect(steps.at(-1)).toBeCloseTo(0.95);
  });

  it('reads a Windows-1252 file and says so (A3)', () => {
    const workshop = new CsvWorkshop();
    const summary = workshop.openTable({
      kind: 'bytes',
      bytes: Uint8Array.from([0x76, 0x69, 0x6c, 0x6c, 0x65, 0x0a, 0x53, 0xe8, 0x74, 0x65]),
      name: 'old.csv',
    });
    expect(summary.fellBack).toBe(true);
    expect(summary.encoding).toBe('windows-1252');
    expect(workshop.cellValue(0, 0)).toBe('Sète');
  });

  it('reads again with another encoding and keeps no UTF-8 mark as data', () => {
    const workshop = opened('\u{feff}a\né\n');
    const summary = workshop.reread({ ...DEFAULT_READ_SETTINGS, encoding: 'windows-1252' });
    expect(summary.names).toEqual(['a']);
    expect(workshop.cellValue(0, 0)).toBe('Ã©');
  });

  it('reads UTF-16 by its mark', () => {
    const bytes = Uint8Array.from([0xff, 0xfe, 0x61, 0, 0x0a, 0, 0x62, 0]);
    const summary = new CsvWorkshop().openTable({ kind: 'bytes', bytes, name: 'u.csv' });
    expect(summary).toMatchObject({ encoding: 'utf-16le', received: { bom: true }, rows: 1 });
  });

  it('reads again with a chosen delimiter and no header (A2)', () => {
    const workshop = opened('a;b,c\n1;2,3\n');
    expect(workshop.reread({ ...DEFAULT_READ_SETTINGS, delimiter: ',' }).names).toEqual([
      'a;b',
      'c',
    ]);
    const plain = workshop.reread({ ...DEFAULT_READ_SETTINGS, delimiter: ';', header: false });
    expect(plain).toMatchObject({
      rows: 2,
      delimiterDetected: false,
      names: ['column1', 'column2'],
    });
  });

  it('finds the delimiter when a line has text after a quote', () => {
    const rows = Array.from({ length: 50 }, (_, index) => `x;${String(index)}`);
    const text = ['a;b', ...rows.slice(0, 5), '"Dupont" Jean;1', ...rows.slice(5)].join('\n');
    expect(opened(text)).toBeDefined();
    expect(new CsvWorkshop().openTable({ kind: 'text', text })).toMatchObject({
      delimiter: ';',
      columns: 2,
    });
  });

  it('counts NA as empty when asked', () => {
    expect(
      opened('a\nNA\nx\n').reread({ ...DEFAULT_READ_SETTINGS, naAsEmpty: true }).emptyCells,
    ).toBe(1);
  });

  it('opens a pasted text, its mark removed', () => {
    const workshop = new CsvWorkshop();
    const summary = workshop.openTable({ kind: 'text', text: '\u{feff}a\tb\n1\t2' });
    expect(summary).toMatchObject({ name: undefined, encoding: undefined, delimiter: '\t' });
    expect(summary.received.bom).toBe(true);
    expect(summary.received.lineBreak).toBe('\n');
  });

  it('opens a single column and says how it reads', () => {
    expect(new CsvWorkshop().openTable({ kind: 'text', text: 'nom\nAda\nLin\n' }).columns).toBe(1);
  });

  it('refuses an empty file, a file that is not text, a file too large (E1, E3, E4)', () => {
    expect(failure(() => opened('  \n'))).toBe('empty');
    expect(
      failure(() =>
        new CsvWorkshop().openTable({
          kind: 'bytes',
          bytes: Uint8Array.from([1, 0, 2]),
          name: 'x',
        }),
      ),
    ).toBe('not-text');
    const small = new CsvWorkshop({ ...CSV_WORKSHOP_LIMITS, maxBytes: 4 });
    expect(
      failure(() => small.openTable({ kind: 'bytes', bytes: encode('a,b,c'), name: 'x' })),
    ).toBe('too-large');
    expect(failure(() => small.openTable({ kind: 'text', text: 'a,b,c' }))).toBe('too-large');
    const narrow = new CsvWorkshop({ ...CSV_WORKSHOP_LIMITS, maxCells: 3 });
    expect(failure(() => narrow.openTable({ kind: 'text', text: 'a,b\n1,2\n' }))).toBe(
      'too-many-cells',
    );
  });

  it('keeps the table open when another file is refused', () => {
    const workshop = opened('a\n1\n2\n');
    expect(failure(() => workshop.openTable({ kind: 'text', text: '  ' }))).toBe('empty');
    expect(workshop.window(0, 10).rows).toHaveLength(2);
  });

  it('goes back to the table before the last opening, once, when asked', () => {
    const workshop = opened('a\n1\n2\n');
    workshop.setView({ filters: [], search: '2' });
    workshop.openTable({ kind: 'text', text: 'b\nx\n' });
    expect(workshop.restorePrevious()).toBe(true);
    expect(workshop.window(0, 10)).toMatchObject({ version: 1, rows: [{ row: 1 }] });
    expect(workshop.restorePrevious()).toBe(false);
    workshop.openTable({ kind: 'text', text: 'b\nx\n' });
    workshop.forgetPrevious();
    expect(workshop.restorePrevious()).toBe(false);
    expect(workshop.window(0, 10).rows[0]?.cells).toEqual(['x']);
  });

  it('answers nothing before a table is open', () => {
    expect(failure(() => new CsvWorkshop().window(0, 10))).toBe('no-table');
    const workshop = opened('a\n1\n');
    workshop.close();
    expect(failure(() => workshop.positionOf(0))).toBe('no-table');
  });
});

describe('CsvWorkshop, view', () => {
  it('sorts, filters and sends the rows in view, cut past a few hundred characters', () => {
    const long = 'x'.repeat(CSV_WORKSHOP_LIMITS.cellPreview + 10);
    const workshop = opened(`a,b\n2,${long}\n1,y\n3,z\n`);
    expect(
      workshop.setView({ sort: { column: 0, direction: 'asc' }, filters: [], search: '' }),
    ).toEqual({
      version: 1,
      count: 3,
    });
    const window = workshop.window(0, 10);
    expect(window.rows.map((row) => row.line)).toEqual([3, 2, 4]);
    expect(window.rows[1]?.cut).toEqual([1]);
    expect(window.rows[1]?.cells[1]?.length).toBe(CSV_WORKSHOP_LIMITS.cellPreview);
    expect(workshop.cellValue(0, 1)).toBe(long);
    expect(workshop.cellValue(9, 1)).toBe('');
    expect(workshop.positionOf(0)).toBe(1);
  });

  it('answers an empty value outside the table, rows and columns alike', () => {
    const workshop = opened('a,b\n1,2\n3\n');
    expect(workshop.cellValue(0, 1)).toBe('2');
    expect(workshop.cellValue(1, 1)).toBe('');
    expect(workshop.cellValue(0, 2)).toBe('');
    expect(workshop.cellValue(0, -1)).toBe('');
    expect(workshop.cellValue(-1, 0)).toBe('');
    expect(workshop.cellValue(0.5, 0)).toBe('');
  });

  it('never cuts a preview inside a character written with two code units', () => {
    const before = 'x'.repeat(CSV_WORKSHOP_LIMITS.cellPreview - 1);
    const workshop = opened(`a\n${before}\u{1F600}tail\n`);
    const cell = workshop.window(0, 1).rows[0]?.cells[0] ?? '';
    expect(cell).toBe(before);
    expect(workshop.window(0, 1).rows[0]?.cut).toEqual([0]);
  });

  it('sends the columns asked only, and keeps the window inside the view', () => {
    const workshop = opened('a,b,c\n1,2,3\n4,5,6\n');
    const window = workshop.window(1, 50, 1, 2);
    expect(window).toMatchObject({ from: 1, columnFrom: 1, rows: [{ row: 1, cells: ['5'] }] });
    expect(workshop.window(-5, 1).rows[0]?.row).toBe(0);
  });

  it('finds where a row went, or -1 when a filter hides it', () => {
    const workshop = opened('a\nx\ny\n');
    expect(workshop.positionOf(1)).toBe(1);
    expect(workshop.positionOf(7)).toBe(-1);
    workshop.setView({ filters: [], search: 'y' });
    expect(workshop.positionOf(0)).toBe(-1);
    expect(workshop.positionOf(1)).toBe(0);
    workshop.setView({ filters: [], search: '' });
    expect(workshop.window(0, 5).rows).toHaveLength(2);
  });

  it('filters the duplicates and the rows of a problem', () => {
    const workshop = opened(ORDERS);
    expect(
      workshop.setView({ filters: [{ kind: 'rows', set: 'duplicates' }], search: '' }).count,
    ).toBe(2);
    expect(
      workshop.setView({ filters: [{ kind: 'rows', set: 'short-row' }], search: '' }).count,
    ).toBe(1);
  });

  it('stops a view past its time and keeps the old one (E5)', () => {
    let now = 0;
    const workshop = new CsvWorkshop(CSV_WORKSHOP_LIMITS, () => (now += 20_000));
    workshop.openTable({ kind: 'text', text: 'a\n1\n2\n' });
    expect(failure(() => workshop.setView({ filters: [], search: '1' }))).toBe('timeout');
    expect(workshop.window(0, 5).rows).toHaveLength(2);
  });
});

describe('CsvWorkshop, saving', () => {
  it('gives back the same bytes when nothing changed (STRIDE, tampering)', () => {
    const text = '\u{feff}a;b\r\n"x ""q""";  2 \n3;"4\r\n5"';
    const workshop = opened(text);
    const saved = workshop.save({ target: 'as-received', guard: true, viewOnly: false });
    expect(new TextEncoder().encode(saved.text)).toEqual(encode(text));
    expect(saved.guarded).toBe(0);
  });

  it('guards formulas as received, rewriting only the records they are in', () => {
    const workshop = opened(ORDERS);
    expect(workshop.guardedCount(false)).toBe(1);
    const saved = workshop.save({ target: 'as-received', guard: true, viewOnly: false });
    expect(saved.guarded).toBe(1);
    expect(saved.text).toBe(ORDERS.replace('=HYPERLINK("x")', `"'=HYPERLINK(""x"")"`));
    const unguarded = workshop.save({ target: 'as-received', guard: false, viewOnly: false });
    expect(unguarded.text).toBe(ORDERS);
  });

  it('guards every form of formula, header included, but never a number', () => {
    const cells = ['=1+1', '+cmd', '-2+3', '@SUM(A1)', '  =x', '\u{ff1d}x', '-12', '-3,5', '=a'];
    const workshop = opened(`=h\n${cells.join('\n')}\n`);
    expect(workshop.guardedCount(false)).toBe(8);
    const saved = workshop.save({ target: 'excel-fr', guard: true, viewOnly: false });
    expect(saved.text.split('\r\n').slice(0, 3)).toEqual(["\u{feff}'=h", "'=1+1", "'+cmd"]);
    expect(saved.text).toContain('\r\n-12\r\n');
  });

  it('writes the rows in view only, each with a line break', () => {
    const workshop = opened('a;b\n1;x\n2;y\n3;x');
    workshop.setView({ sort: { column: 0, direction: 'desc' }, filters: [], search: 'x' });
    expect(workshop.guardedCount(true)).toBe(0);
    expect(workshop.save({ target: 'as-received', guard: true, viewOnly: true }).text).toBe(
      'a;b\n3;x\n1;x\n',
    );
  });

  it('writes for Excel (FR): semicolons, a BOM, CRLF', () => {
    const workshop = opened('a,b\n"1,5",x y \n');
    expect(workshop.save({ target: 'excel-fr', guard: true, viewOnly: false }).text).toBe(
      '\u{feff}a;b\r\n1,5;"x y "\r\n',
    );
  });

  it('writes a file as UTF-8 bytes, the same as its text, without joining a string', () => {
    const workshop = opened(ORDERS);
    for (const target of ['as-received', 'excel-fr', 'json'] as const) {
      for (const guard of [true, false]) {
        const request = { target, guard, viewOnly: false };
        const written = workshop.save(request);
        const file = workshop.saveFile(request);
        expect(new TextDecoder('utf-8', { ignoreBOM: true }).decode(file.bytes)).toBe(written.text);
        expect(file.guarded).toBe(written.guarded);
      }
    }
    expect(
      new TextDecoder().decode(
        opened('a\né\n').saveFile({
          target: 'as-received',
          guard: false,
          viewOnly: false,
        }).bytes,
      ),
    ).toBe('a\né\n');
  });

  it('copies the table as tab-separated text', () => {
    const workshop = opened('a,b\n1,"x\ty"\n');
    expect(workshop.save({ target: 'clipboard', guard: true, viewOnly: false }).text).toBe(
      'a\tb\n1\t"x\ty"\n',
    );
  });

  it('writes JSON, every cell a string, __proto__ a key like any other', () => {
    const workshop = opened('__proto__,b\n1,"x\u202e"\n2\n');
    const saved = workshop.save({ target: 'json', guard: true, viewOnly: false });
    expect(saved.text).toBe(
      '[\n  {\n    "__proto__": "1",\n    "b": "x\\u202e"\n  },\n  {\n    "__proto__": "2"\n  }\n]\n',
    );
    expect(JSON.parse(saved.text) as unknown[]).toHaveLength(2);
    expect(({} as Record<string, unknown>)['b']).toBeUndefined();
  });

  it('writes an empty JSON array for a view without rows', () => {
    const workshop = opened('a\n1\n');
    workshop.setView({ filters: [], search: 'zzz' });
    expect(workshop.save({ target: 'json', guard: true, viewOnly: true }).text).toBe('[]\n');
  });

  it('keeps a file without a header as it is', () => {
    const workshop = opened('1;2\n3;4\n', { header: false });
    workshop.setView({ filters: [], search: '3' });
    expect(workshop.save({ target: 'as-received', guard: true, viewOnly: true }).text).toBe(
      '3;4\n',
    );
    expect(workshop.save({ target: 'excel-fr', guard: true, viewOnly: true }).text).toBe(
      '\u{feff}3;4\r\n',
    );
  });

  it('refuses an output past the limit', () => {
    const workshop = new CsvWorkshop({ ...CSV_WORKSHOP_LIMITS, maxOutputBytes: 12 });
    workshop.openTable({ kind: 'text', text: `a\n${'é'.repeat(10)}\n` });
    expect(failure(() => workshop.save({ target: 'excel-fr', guard: true, viewOnly: false }))).toBe(
      'output-too-large',
    );
    expect(failure(() => workshop.save({ target: 'json', guard: true, viewOnly: false }))).toBe(
      'output-too-large',
    );
  });
});

describe('CsvWorkshop, edges', () => {
  it('keeps line breaks of every kind when a record is written again for the guard', () => {
    const workshop = opened('a\r=1\r=2');
    const saved = workshop.save({ target: 'as-received', guard: true, viewOnly: false });
    expect(saved.text).toBe("a\r'=1\r'=2");
    expect(
      new CsvWorkshop().openTable({ kind: 'text', text: 'a\rb\rc\n' }).received.lineBreak,
    ).toBe('\r');
  });

  it('copies, saves for Excel and writes JSON of the rows in view', () => {
    const workshop = opened('a,b\n1,=x\n2,y\n');
    workshop.setView({ filters: [], search: '2' });
    expect(workshop.save({ target: 'clipboard', guard: false, viewOnly: true }).text).toBe(
      'a\tb\n2\ty\n',
    );
    expect(workshop.save({ target: 'json', guard: true, viewOnly: true }).text).toContain('"2"');
    expect(workshop.save({ target: 'excel-fr', guard: true, viewOnly: true }).guarded).toBe(0);
  });

  it('writes the one cell of an empty line in JSON', () => {
    const workshop = new CsvWorkshop();
    workshop.openTable(
      { kind: 'text', text: 'a\n\n' },
      { ...DEFAULT_READ_SETTINGS, header: false },
    );
    expect(workshop.save({ target: 'json', guard: true, viewOnly: false }).text).toBe(
      '[\n  {\n    "column1": "a"\n  },\n  {\n    "column1": ""\n  }\n]\n',
    );
  });
});

describe('CsvWorkshop, reading again', () => {
  it('keeps the table when the new settings are refused', () => {
    const workshop = new CsvWorkshop({ ...CSV_WORKSHOP_LIMITS, maxColumns: 2 });
    workshop.openTable(
      { kind: 'text', text: 'a;b,c,d\n1;2,3,4\n' },
      { ...DEFAULT_READ_SETTINGS, delimiter: ';' },
    );
    expect(failure(() => workshop.reread({ ...DEFAULT_READ_SETTINGS, delimiter: ',' }))).toBe(
      'too-many-columns',
    );
    expect(workshop.cellValue(0, 1)).toBe('2,3,4');
  });
});
