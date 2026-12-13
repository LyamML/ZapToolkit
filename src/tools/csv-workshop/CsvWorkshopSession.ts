import {
  DEFAULT_READ_SETTINGS,
  type OpenProgress,
  type ReadSettings,
  type SaveRequest,
  type TableSource,
  type TableSummary,
  type TableWindow,
} from '../../engines/csv/CsvWorkshop';
import { CSV_WORKSHOP_LIMITS } from '../../engines/csv/CsvWorkshopLimits';
import type { TableFilter, TableSort, ViewQuery } from '../../engines/csv/query/TableQuery';
import type { WrittenBytes, WrittenText } from '../../engines/csv/write/TableWriters';
import type { Store } from '../../ui/store';
import type {
  CsvFailure,
  CsvRequestBody,
  CsvRequestType,
  CsvResults,
} from '../../workers/csvWorkshopProtocol';
import { CsvWorkerError } from '../../workers/CsvWorkshopWorkerClient';

/** What the session asks of the worker; the in-process host stands in for it in tests. */
export interface CsvRequester {
  request<T extends CsvRequestType>(
    body: CsvRequestBody & { readonly type: T },
  ): Promise<CsvResults[T]>;
  /** Stops the worker: the table is lost, the next request starts a fresh one. */
  dispose(): void;
  onProgress(listener: ((progress: OpenProgress) => void) | undefined): void;
}

/** A failure shown to the user: the code says which sentence, the name which file. */
export interface CsvNotice {
  readonly failure: CsvFailure;
  readonly name?: string | undefined;
}

export interface CsvState {
  readonly phase: 'empty' | 'opening' | 'open';
  /** The file being read, for the progress card. */
  readonly opening?:
    { readonly name: string; readonly progress?: OpenProgress | undefined } | undefined;
  readonly summary?: TableSummary | undefined;
  readonly settings: ReadSettings;
  /** The bytes of a file can be read again in another encoding; a pasted text cannot. */
  readonly fromFile: boolean;
  readonly query: ViewQuery;
  /** Rows in the view. */
  readonly count: number;
  readonly version: number;
  /** The rows the worker sent last, for the version of the view. */
  readonly window?: TableWindow | undefined;
  /** A refusal (empty screen) or an operation that failed (open table). */
  readonly notice?: CsvNotice | undefined;
  /** More than one file was given: only the first is open. */
  readonly firstOnly: boolean;
  /** Counts the tables opened (not read again): the page moves the focus and says it. */
  readonly opened: number;
  /** A change of the view is being counted: the count shown is the one before. */
  readonly counting: boolean;
}

/** Rows asked around the screen, so that a short scroll needs nothing new. */
const OVERSCAN_ROWS = 60;
const OVERSCAN_COLUMNS = 4;

const PLAIN: ViewQuery = { filters: [], search: '' };

function failureOf(error: unknown): CsvFailure {
  return error instanceof CsvWorkerError ? error.failure : { code: 'worker-failed' };
}

/** A newer request of the same kind took its place: nothing to tell. */
function replaced(error: unknown): boolean {
  return failureOf(error).code === 'superseded';
}

function sameFilter(a: TableFilter, b: TableFilter): boolean {
  if (a.kind === 'rows') return b.kind === 'rows' && a.set === b.set;
  return (
    b.kind === 'column' && a.column === b.column && a.operator === b.operator && a.value === b.value
  );
}

/**
 * The CSV workshop's state on the page (spec § 7): what the worker said of the table, the
 * view asked for, and the rows in sight. The table itself stays in the worker; the page
 * asks for the rows it shows and drops any answer older than the view.
 */
export class CsvWorkshopSession implements Store<CsvState> {
  private state: CsvState = {
    phase: 'empty',
    settings: DEFAULT_READ_SETTINGS,
    fromFile: false,
    query: PLAIN,
    count: 0,
    version: 0,
    firstOnly: false,
    opened: 0,
    counting: false,
  };
  private readonly listeners = new Set<() => void>();
  /** The part of the view the grid shows, asked again after each change of the view. */
  private wanted: { from: number; to: number; columnFrom: number; columnTo: number } | undefined;
  /** An opening the user cancelled: its failure is not a crash. */
  private cancelled = false;
  /** Each opening counts; an answer for an older one is dropped. */
  private openings = 0;
  /** The screen of the table open when another opening started: a refusal or « Annuler » keeps it. */
  private kept: CsvState | undefined;
  private disposed = false;

  constructor(
    private readonly worker: CsvRequester,
    private readonly limits = CSV_WORKSHOP_LIMITS,
  ) {
    worker.onProgress((progress) => {
      const { opening } = this.state;
      if (opening !== undefined) this.set({ opening: { ...opening, progress } });
    });
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): CsvState {
    return this.state;
  }

  /** Opens files dropped, chosen or pasted: the first one only (A5). */
  async openFiles(files: readonly File[]): Promise<void> {
    const file = files[0];
    if (file === undefined) return;
    const firstOnly = files.length > 1;
    // Checked before reading a byte (E3).
    if (file.size > this.limits.maxBytes) {
      this.refuse(
        { code: 'too-large', details: { bytes: file.size, limit: this.limits.maxBytes } },
        file.name,
      );
      return;
    }
    const opening = this.startOpening(file.name);
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      if (opening === this.openings) this.refuse({ code: 'not-text', details: {} }, file.name);
      return;
    }
    await this.open(opening, { kind: 'bytes', bytes, name: file.name }, file.name, true, firstOnly);
  }

  /** Opens a pasted table or the example. */
  async openText(text: string, name: string): Promise<void> {
    const opening = this.startOpening(name);
    await this.open(opening, { kind: 'text', text }, name, false, false);
  }

  /**
   * « Annuler » during an opening. With a table open before, it comes back as it was: the
   * worker ends the reading, then gives the old table back. Otherwise the worker stops and the
   * screen goes back to the drop zone.
   */
  cancelOpening(): void {
    if (this.state.phase !== 'opening') return;
    this.cancelled = true;
    this.openings += 1;
    const kept = this.kept;
    this.kept = undefined;
    if (kept === undefined) {
      this.worker.dispose();
      this.reset();
      return;
    }
    this.set({ ...kept, notice: undefined });
    void this.worker.request({ type: 'restore' }).catch((error: unknown) => {
      this.cancelled = false;
      this.lost(error);
    });
  }

  /** Reads the same source with other settings (A2); a refusal keeps the table. */
  async reread(settings: ReadSettings): Promise<void> {
    if (this.state.phase !== 'open') return;
    const previous = this.state.settings;
    this.set({ settings, notice: undefined });
    try {
      const summary = await this.worker.request({ type: 'reread', settings });
      this.showTable({ ...summary, name: summary.name ?? this.state.summary?.name }, settings);
    } catch (error) {
      // A newer reading took its place: that one sets the screen.
      if (this.lost(error) || replaced(error)) return;
      this.set({ settings: previous, notice: { failure: failureOf(error) } });
    }
  }

  setSort(sort: TableSort | undefined): Promise<void> {
    return this.changeView({ ...this.state.query, sort });
  }

  /** Adds a filter; the same one again is not added twice. */
  addFilter(filter: TableFilter): Promise<void> {
    const { query } = this.state;
    const filters = query.filters.filter((existing) => !sameFilter(existing, filter));
    return this.changeView({ ...query, filters: [...filters, filter] });
  }

  removeFilter(index: number): Promise<void> {
    const { query } = this.state;
    return this.changeView({
      ...query,
      filters: query.filters.filter((_, position) => position !== index),
    });
  }

  /** « Toutes sauf celles-ci » (A8), and back. */
  invertFilter(index: number): Promise<void> {
    const { query } = this.state;
    return this.changeView({
      ...query,
      filters: query.filters.map((filter, position) =>
        position === index ? { ...filter, invert: filter.invert !== true } : filter,
      ),
    });
  }

  setSearch(search: string): Promise<void> {
    if (search === this.state.query.search) return Promise.resolve();
    return this.changeView({ ...this.state.query, search });
  }

  clearNotice(): void {
    if (this.state.notice !== undefined) this.set({ notice: undefined });
  }

  /**
   * The grid shows rows `from` to `to` (excluded) of the view and these columns: the rows
   * around them come from the worker unless the last window already has them.
   */
  showRange(from: number, to: number, columnFrom: number, columnTo: number): void {
    this.wanted = { from, to, columnFrom, columnTo };
    if (this.state.phase !== 'open' || this.covers(this.state.window)) return;
    void this.fetchWindow();
  }

  /**
   * The whole value of a cell, for Ctrl C and the status line; nothing when a newer request
   * took its place or the worker is lost (the notice says so).
   */
  async cellValue(row: number, column: number): Promise<string | undefined> {
    try {
      return await this.worker.request({ type: 'cell', row, column });
    } catch (error) {
      this.lost(error);
      return undefined;
    }
  }

  /** Where a row of the file is in the view, -1 when a filter hides it or nothing answered. */
  async locate(row: number): Promise<number> {
    try {
      return await this.worker.request({ type: 'locate', row });
    } catch (error) {
      this.lost(error);
      return -1;
    }
  }

  /** Cells the formula guard would change in a save. */
  async guardedCount(viewOnly: boolean): Promise<number> {
    try {
      return await this.worker.request({ type: 'guarded', viewOnly });
    } catch (error) {
      this.lost(error);
      return 0;
    }
  }

  /** The text of a save, or nothing when it failed (the notice says why). */
  async save(request: SaveRequest): Promise<WrittenText | undefined> {
    try {
      return await this.worker.request({ type: 'save', request });
    } catch (error) {
      this.saveFailed(error);
      return undefined;
    }
  }

  /** A file to download, its bytes moved from the worker; nothing when it failed. */
  async saveFile(request: SaveRequest): Promise<WrittenBytes | undefined> {
    try {
      return await this.worker.request({ type: 'save-file', request });
    } catch (error) {
      this.saveFailed(error);
      return undefined;
    }
  }

  /** A newer save took its place, silently; otherwise the notice says why. */
  private saveFailed(error: unknown): void {
    if (!this.lost(error) && !replaced(error)) this.set({ notice: { failure: failureOf(error) } });
  }

  dispose(): void {
    this.disposed = true;
    this.worker.onProgress(undefined);
    this.listeners.clear();
  }

  private startOpening(name: string): number {
    this.openings += 1;
    this.cancelled = false;
    if (this.state.phase === 'open') this.kept = this.state;
    this.set({ phase: 'opening', opening: { name }, notice: undefined, firstOnly: false });
    return this.openings;
  }

  private async open(
    opening: number,
    source: TableSource,
    name: string,
    fromFile: boolean,
    firstOnly: boolean,
  ): Promise<void> {
    const settings = DEFAULT_READ_SETTINGS;
    try {
      const summary = await this.worker.request({ type: 'open', source, settings });
      if (opening !== this.openings) return;
      this.kept = undefined;
      this.wanted = undefined;
      this.set({ fromFile, firstOnly, opened: this.state.opened + 1 });
      // A pasted text has no name of its own: it keeps the one the page gave it.
      this.showTable({ ...summary, name: summary.name ?? name }, settings);
    } catch (error) {
      if (opening !== this.openings || this.cancelled) return;
      const failure = failureOf(error);
      if (failure.code === 'superseded') return;
      this.refuse(failure.code === 'worker-failed' ? { code: 'worker-failed' } : failure, name);
    }
  }

  private showTable(summary: TableSummary, settings: ReadSettings): void {
    this.set({
      phase: 'open',
      opening: undefined,
      summary,
      settings,
      query: PLAIN,
      count: summary.rows,
      version: 0,
      window: undefined,
      counting: false,
    });
    void this.fetchWindow();
  }

  /**
   * A file refused (E1 to E4, E11): the table open before stays, the notice says why;
   * without one, back to the drop zone. A lost worker (E7) has lost the table too.
   */
  private refuse(failure: CsvFailure, name?: string): void {
    const open = this.state.phase === 'open' ? this.state : undefined;
    const kept = failure.code === 'worker-failed' ? undefined : (this.kept ?? open);
    this.kept = undefined;
    if (kept === undefined) this.reset();
    else this.set(kept);
    this.set({ notice: { failure, name } });
  }

  private reset(): void {
    this.wanted = undefined;
    this.set({
      phase: 'empty',
      opening: undefined,
      summary: undefined,
      settings: DEFAULT_READ_SETTINGS,
      query: PLAIN,
      count: 0,
      version: 0,
      window: undefined,
      notice: undefined,
      firstOnly: false,
      counting: false,
    });
  }

  private async changeView(query: ViewQuery): Promise<void> {
    if (this.state.phase !== 'open') return;
    const previous = this.state.query;
    this.set({ query, notice: undefined, counting: true });
    try {
      const { version, count } = await this.worker.request({ type: 'view', query });
      if (this.state.query !== query) return;
      this.set({ version, count, window: undefined, counting: false });
      await this.fetchWindow();
    } catch (error) {
      if (this.lost(error) || this.state.query !== query) return;
      const failure = failureOf(error);
      if (failure.code === 'superseded') return;
      // E5: the view stays the one shown.
      this.set({ query: previous, notice: { failure }, counting: false });
    }
  }

  private covers(window: TableWindow | undefined): boolean {
    const wanted = this.wanted;
    if (wanted === undefined || window === undefined) return wanted === undefined;
    if (window.version !== this.state.version) return false;
    const rowsEnd = window.from + window.rows.length;
    const columnsEnd = window.columnFrom + (window.rows[0]?.cells.length ?? Infinity);
    const lastRow = Math.min(wanted.to, this.state.count);
    return (
      window.from <= wanted.from &&
      rowsEnd >= lastRow &&
      window.columnFrom <= wanted.columnFrom &&
      (window.rows.length === 0 || columnsEnd >= wanted.columnTo)
    );
  }

  private async fetchWindow(): Promise<void> {
    const { summary } = this.state;
    if (summary === undefined) return;
    const asked = this.wanted;
    const wanted = asked ?? { from: 0, to: 50, columnFrom: 0, columnTo: 12 };
    const from = Math.max(0, wanted.from - OVERSCAN_ROWS);
    const count = Math.min(wanted.to - from + OVERSCAN_ROWS, this.limits.windowRows);
    const columnFrom = Math.max(0, wanted.columnFrom - OVERSCAN_COLUMNS);
    const columnTo = Math.min(summary.columns, wanted.columnTo + OVERSCAN_COLUMNS);
    try {
      const window = await this.worker.request({
        type: 'window',
        from,
        count,
        columnFrom,
        columnTo,
      });
      // An answer for an older view: the newer view asks again.
      if (window.version !== this.state.version || this.state.phase !== 'open') return;
      this.set({ window });
      // The grid moved while the worker answered: ask for where it is now.
      if (this.wanted !== asked && !this.covers(window)) void this.fetchWindow();
    } catch (error) {
      this.lost(error);
    }
  }

  /** The worker is gone (E7): back to the drop zone. True when it is. */
  private lost(error: unknown): boolean {
    const failure = failureOf(error);
    if (failure.code !== 'worker-failed' || this.disposed) return false;
    if (this.cancelled) return true;
    this.refuse({ code: 'worker-failed' });
    return true;
  }

  private set(patch: Partial<CsvState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }
}
