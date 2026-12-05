import { OutputName } from '../../engines/pdf/OutputName';
import { PageRangeParser } from '../../engines/pdf/PageRangeParser';
import { PageRef } from '../../engines/pdf/PageRef';
import { PageSelection } from '../../engines/pdf/PageSelection';
import { PageSequence } from '../../engines/pdf/PageSequence';
import { PdfError } from '../../engines/pdf/PdfError';
import type { PdfGateway } from '../../engines/pdf/PdfGateway';
import { PdfLimits, type PdfTotals } from '../../engines/pdf/PdfLimits';
import { SplitPlanner, type SplitPart } from '../../engines/pdf/SplitPlanner';
import { History } from '../../engines/shared/History';

/** A file accepted in the organiser. The bytes live in the worker; the page keeps the Blob. */
export interface SourceInfo {
  readonly id: string;
  readonly name: string;
  readonly size: number;
  readonly pageCount: number;
  readonly file: Blob;
}

export interface OrganizerState {
  readonly sources: readonly SourceInfo[];
  readonly sequence: PageSequence;
  readonly selection: PageSelection;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly busy: boolean;
  /** Rough size of the new PDF: the share of each file's weight that its pages use. */
  readonly estimatedBytes: number;
  /** The name chosen by the user, without extension; undefined for the automatic name. */
  readonly customName: string | undefined;
  /** The last change refused because the new PDF would be too long; cleared by the next one. */
  readonly refusal: PdfError | undefined;
}

export interface FileRejection {
  readonly fileName: string;
  readonly error: PdfError;
}

export interface OutputFile {
  readonly bytes: Uint8Array;
  readonly name: string;
  readonly type: 'application/pdf' | 'application/zip';
}

/** The words of the split files' names, in the language of the page. */
export interface SplitWords {
  /** "quote-part-01.pdf" */
  readonly part: string;
  /** "quote-split.zip" */
  readonly archive: string;
}

/** One file of a planned split: its name, and the pages it takes ("1-3"). */
export interface PlannedPart {
  readonly name: string;
  readonly label: string;
  readonly selection: PageSelection;
  readonly sequence: PageSequence;
}

export type SplitMode =
  | { readonly kind: 'ranges'; readonly input: string }
  | { readonly kind: 'every'; readonly size: number }
  | { readonly kind: 'each' };

/**
 * Application layer of the PDF organiser: checks limits, keeps the undo history and the
 * selection, and sends the heavy work to the PDF worker. Holds no React code, so the
 * whole tool behaviour is tested without a browser.
 */
export class PdfOrganizerSession {
  private sources: SourceInfo[] = [];
  private history = History.start(PageSequence.empty());
  /** Selected pages, by key, so the selection follows pages when they move. */
  private selectedKeys = new Set<string>();
  private busy = false;
  private customName: string | undefined;
  private refusal: PdfError | undefined;
  private state: OrganizerState;
  private readonly listeners = new Set<() => void>();
  private readonly parser = new PageRangeParser();
  private readonly planner = new SplitPlanner();

  constructor(
    private readonly gateway: PdfGateway,
    private readonly limits: PdfLimits = PdfLimits.standard(),
  ) {
    this.state = this.snapshot();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getState(): OrganizerState {
    return this.state;
  }

  /** Adds files one by one; each refused file is reported, the others are kept. */
  async addFiles(files: readonly File[]): Promise<FileRejection[]> {
    const rejected: FileRejection[] = [];
    this.setBusy(true);
    try {
      for (const file of files) {
        try {
          await this.addFile(file);
        } catch (error) {
          rejected.push({ fileName: file.name, error: asPdfError(error, file.name) });
        }
      }
    } finally {
      this.setBusy(false);
    }
    return rejected;
  }

  /** Removing a file cannot be undone: the worker forgets its bytes at once. */
  removeSource(sourceId: string): void {
    this.sources = this.sources.filter((source) => source.id !== sourceId);
    this.history = this.history.reset(this.sequence.removeSource(sourceId));
    this.gateway.forget(sourceId);
    this.emit();
  }

  movePage(from: number, to: number): void {
    this.change(this.sequence.move(from, to));
  }

  toggle(position: number): void {
    this.select(this.selection.toggle(position));
  }

  selectSpan(from: number, to: number): void {
    this.select(this.selection.union(PageSelection.span(from, to)));
  }

  selectAll(): void {
    this.select(PageSelection.all(this.sequence.length));
  }

  clearSelection(): void {
    this.select(PageSelection.empty());
  }

  /** Selects the pages typed by the user. Throws InvalidRangeError, selection unchanged. */
  selectPages(input: string): void {
    this.select(this.parser.parse(input, this.sequence.length));
  }

  rotateSelected(quarterTurns: number): void {
    this.change(this.sequence.rotate(this.selection, quarterTurns));
  }

  shiftSelected(direction: -1 | 1): void {
    this.change(this.sequence.shift(this.selection, direction));
  }

  removeSelected(): void {
    this.change(this.sequence.remove(this.selection), { clearSelection: true });
  }

  keepSelected(): void {
    this.change(this.sequence.keep(this.selection), { clearSelection: true });
  }

  duplicateSelected(): void {
    this.change(this.sequence.duplicate(this.selection));
  }

  moveSelectedToStart(): void {
    this.change(this.sequence.moveToStart(this.selection));
  }

  moveSelectedToEnd(): void {
    this.change(this.sequence.moveToEnd(this.selection));
  }

  /** The menu of one page acts on that page alone, whatever is selected. */
  rotatePage(position: number, quarterTurns: number): void {
    this.change(this.sequence.rotate(PageSelection.of([position]), quarterTurns));
  }

  duplicatePage(position: number): void {
    this.change(this.sequence.duplicate(PageSelection.of([position])));
  }

  removePage(position: number): void {
    this.change(this.sequence.remove(PageSelection.of([position])));
  }

  movePageToStart(position: number): void {
    this.change(this.sequence.moveToStart(PageSelection.of([position])));
  }

  movePageToEnd(position: number): void {
    this.change(this.sequence.moveToEnd(PageSelection.of([position])));
  }

  /** An empty page right after the page at `position` (D-045). */
  insertBlankAfter(position: number): void {
    this.change(this.sequence.insert(PageRef.blank(), position + 1));
  }

  /** "Blank page" of the panel: after the last selected page, or at the end (D-045). */
  addBlank(): void {
    const positions = this.selection.positions;
    const last = positions[positions.length - 1];
    this.change(
      this.sequence.insert(PageRef.blank(), last === undefined ? this.sequence.length : last + 1),
    );
  }

  /** Adds every page of a loaded file again, at the end ("Add all"). */
  addSourcePages(sourceId: string): void {
    const source = this.sources.find((candidate) => candidate.id === sourceId);
    if (source === undefined) {
      return;
    }
    this.change(this.sequence.append(PageSequence.fromSource(sourceId, source.pageCount)));
  }

  /** Puts one page of a loaded file at the end of the new PDF (click on the page). */
  addSourcePage(sourceId: string, pageIndex: number): void {
    this.insertSourcePage(sourceId, pageIndex, this.sequence.length);
  }

  /** Puts one page of a loaded file at position `at` of the new PDF (drag and drop). */
  insertSourcePage(sourceId: string, pageIndex: number, at: number): void {
    if (!this.sources.some((source) => source.id === sourceId)) {
      return;
    }
    this.change(this.sequence.insert(PageRef.of(sourceId, pageIndex), at));
  }

  /** Names the new PDF; a blank name goes back to the automatic one. */
  rename(name: string): void {
    const trimmed = name.trim();
    this.customName = trimmed === '' ? undefined : OutputName.base(trimmed);
    this.emit();
  }

  /** The name the new PDF will be saved under. */
  outputName(suffix: string): string {
    return this.customName === undefined
      ? OutputName.pdf(this.baseName(), suffix)
      : `${this.customName}.pdf`;
  }

  /** The name of the ZIP of a split: the name typed by the user, or "quote-split.zip". */
  archiveName(words: SplitWords): string {
    return this.customName === undefined
      ? OutputName.zip(this.baseName(), words.archive)
      : `${this.customName}.zip`;
  }

  reverse(): void {
    this.change(this.sequence.reverse());
  }

  /** Selects the 1st, 3rd, 5th… pages; "Keep only" or "Remove" then acts on them (D-045). */
  selectOdd(): void {
    this.selectEvery(0);
  }

  /** Selects the 2nd, 4th, 6th… pages. */
  selectEven(): void {
    this.selectEvery(1);
  }

  private selectEvery(first: 0 | 1): void {
    const positions = Array.from({ length: this.sequence.length }, (_, position) => position);
    this.select(PageSelection.of(positions.filter((position) => position % 2 === first)));
  }

  undo(): void {
    this.history = this.history.undo();
    this.emit();
  }

  redo(): void {
    this.history = this.history.redo();
    this.emit();
  }

  /** Empties the new PDF; the files stay loaded, so their pages can be added again. */
  clearPages(): void {
    this.change(PageSequence.empty(), { clearSelection: true });
  }

  /** Builds the PDF of the whole sequence. `suffix` depends on the entry point ("merged"…). */
  async exportPdf(suffix: string): Promise<OutputFile> {
    return this.whileBusy(async () => ({
      bytes: await this.gateway.build(this.sequence),
      name: this.outputName(suffix),
      type: 'application/pdf' as const,
    }));
  }

  /**
   * The files a split would give, named, with the positions of their pages: shown on the
   * pages before saving. Throws InvalidRangeError for a wrong range.
   */
  planSplit(mode: SplitMode, words: SplitWords): PlannedPart[] {
    const parts = this.plan(mode);
    const base = this.baseName();
    return parts.map((part, index) => ({
      ...part,
      name:
        mode.kind === 'ranges'
          ? OutputName.rangePart(base, part.label)
          : OutputName.part(base, index, parts.length, words.part),
    }));
  }

  /** Splits the sequence: one PDF if there is a single part, a ZIP otherwise. */
  async split(mode: SplitMode, words: SplitWords): Promise<OutputFile> {
    const named = this.planSplit(mode, words);
    const [single] = named;
    if (named.length === 1 && single !== undefined) {
      return this.whileBusy(async () => ({
        bytes: await this.gateway.build(single.sequence),
        name: single.name,
        type: 'application/pdf' as const,
      }));
    }
    return this.whileBusy(async () => ({
      bytes: await this.gateway.split(named),
      name: this.archiveName(words),
      type: 'application/zip' as const,
    }));
  }

  private plan(mode: SplitMode): SplitPart[] {
    if (this.sequence.isEmpty) {
      throw new PdfError('empty-sequence', 'There is no page to split');
    }
    switch (mode.kind) {
      case 'ranges':
        return this.planner.byRanges(
          this.sequence,
          this.parser.parseGroups(mode.input, this.sequence.length),
        );
      case 'every':
        return this.planner.everyNPages(this.sequence, mode.size);
      case 'each':
        return this.planner.eachPage(this.sequence);
    }
  }

  private async addFile(file: File): Promise<void> {
    this.limits.assertFileSize(file.size, file.name);
    this.limits.assertCanAdd(this.totals(), { bytes: file.size }, file.name);
    const opened = await this.gateway.open(file, file.name);
    try {
      this.limits.assertCanAdd(
        this.totals(),
        { bytes: file.size, pages: opened.pageCount },
        file.name,
      );
    } catch (error) {
      this.gateway.forget(opened.sourceId);
      throw error;
    }
    this.sources.push({
      id: opened.sourceId,
      name: file.name,
      size: file.size,
      pageCount: opened.pageCount,
      file,
    });
    this.change(this.sequence.append(PageSequence.fromSource(opened.sourceId, opened.pageCount)));
  }

  private totals(): PdfTotals {
    return {
      files: this.sources.length,
      bytes: this.sources.reduce((sum, source) => sum + source.size, 0),
      pages: this.sources.reduce((sum, source) => sum + source.pageCount, 0),
    };
  }

  private baseName(): string {
    if (this.customName !== undefined) {
      return this.customName;
    }
    const [firstId] = this.sequence.sourceIds();
    return this.sources.find((source) => source.id === firstId)?.name ?? 'document';
  }

  private async whileBusy<T>(work: () => Promise<T>): Promise<T> {
    this.setBusy(true);
    try {
      return await work();
    } finally {
      this.setBusy(false);
    }
  }

  private get sequence(): PageSequence {
    return this.history.current;
  }

  private get selection(): PageSelection {
    const positions: number[] = [];
    this.sequence.pages.forEach((page, position) => {
      if (this.selectedKeys.has(page.key)) {
        positions.push(position);
      }
    });
    return PageSelection.of(positions);
  }

  private select(selection: PageSelection): void {
    this.selectedKeys = new Set(
      selection.positions.flatMap((position) => this.sequence.at(position)?.key ?? []),
    );
    this.emit();
  }

  /**
   * Applies a change to the pages. One that would make the new PDF longer than the limit
   * (copies, blank pages, "Add all") is refused and kept in the state, to be shown.
   */
  private change(sequence: PageSequence, options: { clearSelection?: boolean } = {}): void {
    try {
      this.limits.assertSequenceLength(sequence.length);
    } catch (error) {
      if (!(error instanceof PdfError)) {
        throw error;
      }
      this.refusal = error;
      this.emit();
      return;
    }
    this.refusal = undefined;
    this.history = this.history.push(sequence);
    if (options.clearSelection === true) {
      this.selectedKeys = new Set();
    }
    this.emit();
  }

  private setBusy(busy: boolean): void {
    this.busy = busy;
    this.emit();
  }

  private snapshot(): OrganizerState {
    return {
      // Every file still loaded, even one whose pages were all removed: undo can bring them back.
      sources: [...this.sources],
      sequence: this.sequence,
      selection: this.selection,
      canUndo: this.history.canUndo,
      canRedo: this.history.canRedo,
      busy: this.busy,
      estimatedBytes: this.estimatedBytes(),
      customName: this.customName,
      refusal: this.refusal,
    };
  }

  private estimatedBytes(): number {
    const bytesPerPage = new Map(
      this.sources.map((source) => [source.id, source.size / Math.max(1, source.pageCount)]),
    );
    return this.sequence.pages.reduce(
      (sum, page) => sum + (bytesPerPage.get(page.sourceId) ?? 0),
      0,
    );
  }

  private emit(): void {
    this.state = this.snapshot();
    for (const listener of this.listeners) {
      listener();
    }
  }
}

function asPdfError(error: unknown, fileName: string): PdfError {
  return error instanceof PdfError
    ? error
    : new PdfError('unreadable', 'Unexpected error while adding a file', {
        fileName,
        cause: error,
      });
}
