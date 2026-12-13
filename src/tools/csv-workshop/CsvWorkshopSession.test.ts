import { CSV_WORKSHOP_LIMITS } from '../../engines/csv/CsvWorkshopLimits';
import { CsvWorkerError } from '../../workers/CsvWorkshopWorkerClient';
import type { CsvRequestBody } from '../../workers/csvWorkshopProtocol';
import { CsvWorkshopSession, type CsvRequester } from './CsvWorkshopSession';
import { EXAMPLE_CSV, EXAMPLE_NAME } from './example';
import { InProcessCsv } from './testWorker';

/** Passes a request on to the real host, whatever its kind. */
function forward(real: InProcessCsv, body: CsvRequestBody): Promise<never> {
  return (real.request as (request: CsvRequestBody) => Promise<never>)(body);
}

function file(text: string, name = 'clients.csv'): File {
  return new File([text], name, { type: 'text/csv' });
}

async function opened(text = EXAMPLE_CSV) {
  const worker = new InProcessCsv();
  const session = new CsvWorkshopSession(worker);
  await session.openText(text, EXAMPLE_NAME);
  return { worker, session };
}

describe('CsvWorkshopSession, opening', () => {
  it('opens the example and sums it up (spec 2.1, step 4)', async () => {
    const { session } = await opened();
    const { summary, phase, count, window } = session.getState();
    expect(phase).toBe('open');
    expect(summary).toMatchObject({ name: EXAMPLE_NAME, rows: 32, columns: 7, delimiter: ';' });
    expect(summary?.duplicates).toBe(2);
    expect(summary?.problems.map((problem) => problem.kind)).toEqual(['short-row', 'edge-spaces']);
    expect(count).toBe(32);
    expect(window?.rows[0]?.cells[2]).toBe('Boulangerie Ortie');
  });

  it('opens the first of several files and says so (A5)', async () => {
    const session = new CsvWorkshopSession(new InProcessCsv());
    await session.openFiles([file('a,b\n1,2\n'), file('x\n', 'other.csv')]);
    expect(session.getState()).toMatchObject({ phase: 'open', firstOnly: true, fromFile: true });
    expect(session.getState().summary?.name).toBe('clients.csv');
  });

  it('refuses a file too large before reading it (E3)', async () => {
    const worker = new InProcessCsv();
    const session = new CsvWorkshopSession(worker, { ...CSV_WORKSHOP_LIMITS, maxBytes: 4 });
    await session.openFiles([file('a,b\n1,2\n')]);
    expect(session.getState()).toMatchObject({
      phase: 'empty',
      notice: {
        name: 'clients.csv',
        failure: { code: 'too-large', details: { bytes: 8, limit: 4 } },
      },
    });
    expect(worker.requests).toEqual([]);
  });

  it('refuses an empty file and a file that is not a text (E1, E4)', async () => {
    const session = new CsvWorkshopSession(new InProcessCsv());
    await session.openFiles([file('  \n')]);
    expect(session.getState().notice?.failure.code).toBe('empty');
    await session.openFiles([new File([new Uint8Array([0x61, 0, 0x62, 0])], 'x.csv')]);
    expect(session.getState().notice?.failure.code).toBe('not-text');
    await session.openFiles([]);
    expect(session.getState().phase).toBe('empty');
  });

  it('shows the progress of an opening, and cancels it (spec 2.1, step 3)', async () => {
    const worker = new InProcessCsv();
    const session = new CsvWorkshopSession(worker);
    const seen: (number | undefined)[] = [];
    session.subscribe(() => seen.push(session.getState().opening?.progress?.done));
    const opening = session.openText(`a\n${'1\n'.repeat(70_000)}`, 'big.csv');
    expect(session.getState()).toMatchObject({ phase: 'opening', opening: { name: 'big.csv' } });
    session.cancelOpening();
    await opening;
    expect(worker.disposed).toBe(1);
    expect(session.getState()).toMatchObject({ phase: 'empty', notice: undefined });
    await session.openText(`a\n${'1\n'.repeat(70_000)}`, 'big.csv');
    expect(seen.some((done) => done !== undefined && done > 0)).toBe(true);
    session.cancelOpening();
    expect(session.getState().phase).toBe('open');
  });

  it('keeps the open table when another file is refused, and says why (E1, E4)', async () => {
    const { session } = await opened();
    await session.setSearch('lyon');
    await session.openFiles([new File([new Uint8Array([0x61, 0, 0x62, 0])], 'photo.csv')]);
    expect(session.getState()).toMatchObject({
      phase: 'open',
      summary: { name: EXAMPLE_NAME, rows: 32 },
      query: { search: 'lyon' },
      notice: { name: 'photo.csv', failure: { code: 'not-text' } },
    });
    expect(session.getState().window?.rows.length).toBeGreaterThan(0);
    const big = new File(['x'], 'big.csv');
    Object.defineProperty(big, 'size', { value: CSV_WORKSHOP_LIMITS.maxBytes + 1 });
    await session.openFiles([big]);
    expect(session.getState()).toMatchObject({
      phase: 'open',
      notice: { name: 'big.csv', failure: { code: 'too-large' } },
    });
  });

  it('brings the open table back when the next opening is cancelled', async () => {
    const { session, worker } = await opened();
    await session.setSearch('lyon');
    const count = session.getState().count;
    const opening = session.openText(`a\n${'1\n'.repeat(70_000)}`, 'big.csv');
    session.cancelOpening();
    await opening;
    expect(worker.disposed).toBe(0);
    expect(worker.requests.map((request) => request.type)).toContain('restore');
    expect(session.getState()).toMatchObject({
      phase: 'open',
      summary: { name: EXAMPLE_NAME },
      query: { search: 'lyon' },
      count,
      notice: undefined,
    });
    await session.setSearch('');
    expect(session.getState().count).toBe(32);
  });

  it('goes back to the drop zone when the worker is lost (E7)', async () => {
    const { session } = await opened();
    const lost: CsvRequester = {
      request: () => Promise.reject(new CsvWorkerError({ code: 'worker-failed' })),
      dispose: () => undefined,
      onProgress: () => undefined,
    };
    const crashing = new CsvWorkshopSession(lost);
    await crashing.openText('a\n1\n', 'x.csv');
    expect(crashing.getState()).toMatchObject({
      phase: 'empty',
      notice: { failure: { code: 'worker-failed' } },
    });
    expect(session.getState().phase).toBe('open');
  });

  it('says when the browser has no worker (E11)', async () => {
    const session = new CsvWorkshopSession({
      request: () => Promise.reject(new CsvWorkerError({ code: 'no-worker' })),
      dispose: () => undefined,
      onProgress: () => undefined,
    });
    await session.openText('a\n1\n', 'x.csv');
    expect(session.getState().notice?.failure.code).toBe('no-worker');
  });
});

describe('CsvWorkshopSession, view', () => {
  it('sorts, filters, searches and keeps the numbers of the file', async () => {
    const { session } = await opened();
    await session.setSort({ column: 4, direction: 'desc' });
    expect(session.getState().window?.rows[0]?.cells[4]).toBe('2 015,00');
    await session.addFilter({ kind: 'column', column: 3, operator: 'equals', value: 'Lyon' });
    expect(session.getState().count).toBe(4);
    await session.addFilter({ kind: 'column', column: 3, operator: 'equals', value: 'Lyon' });
    expect(session.getState().query.filters).toHaveLength(1);
    await session.invertFilter(0);
    expect(session.getState().count).toBe(28);
    await session.invertFilter(0);
    await session.setSearch('pivoine');
    expect(session.getState().count).toBe(3);
    await session.setSearch('pivoine');
    expect(session.getState().window?.rows.map((row) => row.line)).toEqual([13, 3, 28]);
    await session.removeFilter(0);
    await session.setSearch('');
    await session.setSort(undefined);
    expect(session.getState().count).toBe(32);
    expect(session.getState().version).toBeGreaterThan(0);
  });

  it('finds the duplicate rows and the rows of a problem (A7)', async () => {
    const { session } = await opened();
    await session.addFilter({ kind: 'rows', set: 'duplicates' });
    expect(session.getState().count).toBe(4);
    await session.addFilter({ kind: 'rows', set: 'duplicates' });
    expect(session.getState().query.filters).toHaveLength(1);
    await session.removeFilter(0);
    await session.addFilter({ kind: 'rows', set: 'short-row' });
    expect(session.getState().window?.rows.map((row) => row.line)).toEqual([30]);
  });

  it('asks for the rows in sight, and nothing when it has them', async () => {
    const big = `n\n${Array.from({ length: 2_000 }, (_, index) => String(index)).join('\n')}\n`;
    const { session, worker } = await opened(big);
    const asked = () => worker.requests.filter((request) => request.type === 'window').length;
    const before = asked();
    session.showRange(0, 30, 0, 1);
    expect(asked()).toBe(before);
    session.showRange(1_500, 1_530, 0, 1);
    await vi.waitFor(() => {
      expect(session.getState().window?.from).toBe(1_440);
    });
    expect(session.getState().window?.rows.some((row) => row.cells[0] === '1510')).toBe(true);
    expect(asked()).toBe(before + 1);
  });

  it('gives a cell, a row in the view, and what the guard changes', async () => {
    const { session } = await opened('a,b\n=1,x\n2,y\n');
    expect(await session.cellValue(0, 0)).toBe('=1');
    expect(await session.guardedCount(false)).toBe(1);
    await session.setSearch('y');
    expect(await session.locate(0)).toBe(-1);
    expect(await session.locate(1)).toBe(0);
    expect(await session.guardedCount(true)).toBe(0);
  });

  it('saves as received, the same text when nothing changes', async () => {
    const { session } = await opened();
    const written = await session.save({ target: 'as-received', guard: true, viewOnly: false });
    expect(written?.text).toBe(EXAMPLE_CSV);
  });

  it('reads the file again with other settings, and keeps it when they fail (A2)', async () => {
    const worker = new InProcessCsv();
    const session = new CsvWorkshopSession(worker);
    await session.openFiles([file('a;b\n1;2\n')]);
    await session.reread({ ...session.getState().settings, header: false });
    expect(session.getState().summary?.rows).toBe(2);
    const small = new CsvWorkshopSession(new InProcessCsv(), CSV_WORKSHOP_LIMITS);
    await small.reread(small.getState().settings);
    expect(small.getState().phase).toBe('empty');
  });

  it('keeps the view when the worker says it took too long (E5)', async () => {
    const real = new InProcessCsv();
    let slow = false;
    const worker: CsvRequester = {
      request: (body) =>
        slow && body.type === 'view'
          ? Promise.reject(new CsvWorkerError({ code: 'timeout', details: {} }))
          : forward(real, body),
      dispose: () => undefined,
      onProgress: (listener) => {
        real.onProgress(listener);
      },
    };
    const session = new CsvWorkshopSession(worker);
    await session.openText(EXAMPLE_CSV, EXAMPLE_NAME);
    slow = true;
    await session.setSearch('lyon');
    expect(session.getState()).toMatchObject({
      phase: 'open',
      count: 32,
      query: { search: '' },
      notice: { failure: { code: 'timeout' } },
    });
    session.clearNotice();
    expect(session.getState().notice).toBeUndefined();
  });

  it('says why a save failed, and stops telling once disposed', async () => {
    const real = new InProcessCsv();
    const worker: CsvRequester = {
      request: (body) =>
        body.type === 'save'
          ? Promise.reject(new CsvWorkerError({ code: 'output-too-large', details: {} }))
          : forward(real, body),
      dispose: () => undefined,
      onProgress: () => undefined,
    };
    const session = new CsvWorkshopSession(worker);
    await session.openText(EXAMPLE_CSV, EXAMPLE_NAME);
    expect(await session.save({ target: 'json', guard: true, viewOnly: false })).toBeUndefined();
    expect(session.getState().notice?.failure.code).toBe('output-too-large');
    const listener = vi.fn();
    session.subscribe(listener)();
    session.dispose();
  });
});

describe('CsvWorkshopSession, replaced requests', () => {
  /** Every request of these kinds is replaced by a newer one before it ends. */
  function replacing(kinds: readonly string[]): {
    session: CsvWorkshopSession;
    ready: () => Promise<void>;
  } {
    const real = new InProcessCsv();
    let open = false;
    const worker: CsvRequester = {
      request: (body) =>
        open && kinds.includes(body.type)
          ? Promise.reject(new CsvWorkerError({ code: 'superseded' }))
          : forward(real, body),
      dispose: () => undefined,
      onProgress: () => undefined,
    };
    const session = new CsvWorkshopSession(worker);
    const ready = async (): Promise<void> => {
      await session.openText(EXAMPLE_CSV, EXAMPLE_NAME);
      open = true;
    };
    return { session, ready };
  }

  it('says nothing when a newer request takes the place of a save, a reread, a count', async () => {
    const { session, ready } = replacing([
      'save',
      'save-file',
      'reread',
      'guarded',
      'cell',
      'locate',
    ]);
    await ready();
    const request = { target: 'json', guard: true, viewOnly: false } as const;
    expect(await session.save(request)).toBeUndefined();
    expect(await session.saveFile(request)).toBeUndefined();
    await session.reread({ ...session.getState().settings, header: false });
    expect(await session.guardedCount(false)).toBe(0);
    expect(await session.cellValue(0, 0)).toBeUndefined();
    expect(await session.locate(0)).toBe(-1);
    expect(session.getState()).toMatchObject({ phase: 'open', notice: undefined });
    expect(session.getState().summary?.rows).toBe(32);
  });

  it('saves a file as bytes', async () => {
    const { session } = await opened('a,b\n1,2\n');
    const written = await session.saveFile({
      target: 'as-received',
      guard: false,
      viewOnly: false,
    });
    expect(new TextDecoder().decode(written?.bytes)).toBe('a,b\n1,2\n');
  });

  it('answers nothing for a cell or a row once the worker is lost', async () => {
    const real = new InProcessCsv();
    let lost = false;
    const worker: CsvRequester = {
      request: (body) =>
        lost ? Promise.reject(new CsvWorkerError({ code: 'worker-failed' })) : forward(real, body),
      dispose: () => undefined,
      onProgress: () => undefined,
    };
    const session = new CsvWorkshopSession(worker);
    await session.openText(EXAMPLE_CSV, EXAMPLE_NAME);
    lost = true;
    expect(await session.cellValue(0, 0)).toBeUndefined();
    expect(session.getState().notice?.failure.code).toBe('worker-failed');
  });
});
