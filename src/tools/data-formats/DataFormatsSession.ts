import type { DataConversion } from '../../engines/data/DataConverter';
import { formatOfFileName, isPairAllowed, type DataFormatId } from '../../engines/data/DataFormat';
import {
  DEFAULT_READ_OPTIONS,
  DEFAULT_WRITE_OPTIONS,
  withExcelFr,
  type ReadOptionsByFormat,
  type WriteOptionsByFormat,
  type WriteTarget,
} from '../../engines/data/DataOptions';
import { DataExamples, type ExampleLanguage } from '../../engines/data/DataExamples';
import { detectFormat } from '../../engines/data/FormatDetector';
import type { Loss } from '../../engines/data/model/Loss';
import type { EncodingChoice, SourceEncoding } from '../../engines/data/text/TextDecoding';
import type { Store } from '../../ui/store';
import type { DataFailure, DataRequestBody, DataResults } from '../../workers/dataProtocol';
import { DataWorkerError } from '../../workers/DataWorkerClient';

/** Pause in typing before the text is converted again (spec 2.1, step 3). */
export const TYPING_PAUSE_MS = 250;

/** What the session asks the worker; `DataWorkerClient` in the page, a fake in tests. */
export interface DataRequester {
  request<T extends DataRequestBody['type']>(
    body: DataRequestBody & { readonly type: T },
  ): Promise<DataResults[T]>;
}

/** What the page tells besides the failures of the worker. */
export type DataNotice =
  | DataFailure
  /** Several files dropped: only the first is open (spec 2.8). */
  | { readonly code: 'first-only' }
  /** The file is not UTF-8: it was read as Windows-1252 (A5). */
  | { readonly code: 'not-utf8' }
  /** A text too large for the session storage: the other tool cannot be given it. */
  | { readonly code: 'too-big-to-pass' };

/** The output on screen: the result of the last conversion that worked. */
export interface DataOutput {
  readonly text: string;
  readonly from: DataFormatId;
  readonly to: DataFormatId;
  readonly losses: readonly Loss[];
  readonly stats: DataConversion['stats'];
  readonly rows: number | undefined;
  readonly columns: number | undefined;
}

export interface DataState {
  readonly text: string;
  /** The name of the file opened: its extension helps the detection and names the output. */
  readonly fileName: string | undefined;
  /** « De » chosen by hand: it holds, without detection, until the text is emptied (A6). */
  readonly chosen: DataFormatId | undefined;
  /** The format of the text as the detection saw it, or the one chosen. */
  readonly from: DataFormatId | undefined;
  /** The format shown in « Vers ». */
  readonly to: DataFormatId;
  /** The « Vers » asked for: a source that passes by does not change it. */
  readonly preferred: DataFormatId;
  /** The direction before ⇄: back to its source (Ctrl Z), the text gets its target back. */
  readonly beforeSwap: { readonly from: DataFormatId; readonly to: DataFormatId } | undefined;
  readonly read: ReadOptionsByFormat;
  readonly write: WriteOptionsByFormat;
  readonly encoding: EncodingChoice;
  /** The encoding the text was read with: UTF-8 for a text typed or pasted. */
  readonly sourceEncoding: SourceEncoding;
  /** The file opened, kept as bytes to read it again with another encoding (A5). */
  readonly fileBytes: Uint8Array | undefined;
  /** Missing while nothing was converted, or once the text is empty (E1). */
  readonly output: DataOutput | undefined;
  /** The output no longer matches the text: it is the last valid version (E2). */
  readonly stale: boolean;
  /** Why the last conversion failed. */
  readonly failure: DataFailure | undefined;
  /** A line about the file opened (A5, several files). */
  readonly notice: DataNotice | undefined;
  readonly pending: boolean;
}

/** What a session starts with: the text, the two formats and settings an alias presets. */
export interface DataStart {
  readonly text: string;
  readonly to: DataFormatId;
  /** « De » when it is known (a JSON handed over); otherwise the text is detected. */
  readonly from?: DataFormatId;
  readonly write?: Partial<WriteOptionsByFormat> | undefined;
}

/** The format an unreadable or impossible pair falls back to (A3: CSV may stay CSV). */
function fallbackTarget(from: DataFormatId): DataFormatId {
  return from === 'json' ? 'yaml' : 'json';
}

/** The target to show: the one asked for, or another when the source cannot have it. */
function targetFor(from: DataFormatId | undefined, preferred: DataFormatId): DataFormatId {
  if (from === undefined || isPairAllowed(from, preferred)) return preferred;
  return fallbackTarget(from);
}

/** The pair of a direction in the conversion request: the target and its settings. */
function targetOf(state: DataState): WriteTarget {
  const format = state.to;
  return { format, options: state.write[format] } as WriteTarget;
}

/** ⇄ needs an output that is that of the text and of the direction shown. */
export interface SwapPlan {
  readonly from: DataFormatId;
  readonly to: DataFormatId;
  readonly text: string;
}

export function swapPlan(state: DataState): SwapPlan | undefined {
  const { output, from } = state;
  if (output === undefined || from === undefined || state.stale || state.pending) return undefined;
  if (output.from !== from || output.to !== state.to) return undefined;
  const text = output.text.replace(/^\u{feff}/u, '');
  if (text.trim() === '') return undefined;
  return { from: state.to, to: from, text };
}

/** Whether the output shown is that of the text and settings now (Copy and Save are for it). */
export function isUsable(state: DataState): boolean {
  const { output } = state;
  return (
    output !== undefined &&
    !state.stale &&
    !state.pending &&
    output.from === state.from &&
    output.to === state.to
  );
}

/**
 * Whether Copy and Save have an output to act on: the one of the text now, or, while the text is
 * broken, the last valid one (spec E2).
 */
export function isSavable(state: DataState): boolean {
  return state.output !== undefined && (isUsable(state) || state.stale);
}

/**
 * The state of the data formats tool: the text, « De » and « Vers », the settings of each
 * format. The source is detected after a pause in typing, unless « De » was chosen; the
 * conversion is asked from the worker, and the last valid output stays on screen while the
 * text is broken (spec 2.1, E2).
 */
export class DataFormatsSession implements Store<DataState> {
  private state: DataState;
  private readonly listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** The latest request: an older answer is dropped. */
  private ticket = 0;
  private disposed = false;
  private beforeReplace: ((text: string) => void) | undefined;
  private started = false;

  constructor(
    private readonly worker: DataRequester,
    start: DataStart,
  ) {
    const detected = start.from ?? detectFormat(start.text)?.format;
    this.state = {
      text: start.text,
      fileName: undefined,
      chosen: start.from,
      from: detected,
      to: targetFor(detected, start.to),
      preferred: start.to,
      beforeSwap: undefined,
      read: DEFAULT_READ_OPTIONS,
      write: { ...DEFAULT_WRITE_OPTIONS, ...start.write },
      encoding: 'auto',
      sourceEncoding: 'utf-8',
      fileBytes: undefined,
      output: undefined,
      stale: false,
      failure: undefined,
      notice: undefined,
      pending: false,
    };
  }

  /** Asks for the first conversion: a session React builds and throws away sends nothing. */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.convert();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): DataState {
    return this.state;
  }

  /** Typing: detected and converted after a pause. */
  setText(text: string): void {
    if (text === this.state.text) return;
    this.update({
      text,
      fileBytes: undefined,
      sourceEncoding: 'utf-8',
      notice: undefined,
      pending: true,
    });
    this.convertLater();
  }

  /**
   * Called with the new source before it replaces the old one by a file, an example or "Clear":
   * the page puts it in the text field as an edit of the browser, so that Ctrl Z brings the
   * old text back. Returns what stops the call.
   */
  onReplace(listener: (text: string) => void): () => void {
    this.beforeReplace = listener;
    return () => {
      if (this.beforeReplace === listener) this.beforeReplace = undefined;
    };
  }

  /** A file opened, an example, a text handed over: converted at once. */
  replaceText(text: string, fileName?: string, fileBytes?: Uint8Array): void {
    this.beforeReplace?.(text);
    this.update({
      text,
      fileName,
      fileBytes,
      sourceEncoding: 'utf-8',
      notice: undefined,
      // A new file: detection starts again, from the extension too.
      chosen: undefined,
      beforeSwap: undefined,
    });
    this.convert();
  }

  /** « Effacer »: the source empty, the choice of « De » forgotten (A6). */
  clear(): void {
    this.beforeReplace?.('');
    this.update({
      text: '',
      fileName: undefined,
      fileBytes: undefined,
      sourceEncoding: 'utf-8',
      notice: undefined,
    });
    this.convert();
  }

  /**
   * « De » chosen by hand: detection stops until the text is emptied. A source still the
   * example of a format is replaced by the example of the new one (spec 2.9).
   */
  setFrom(format: DataFormatId, language: ExampleLanguage): void {
    const { text } = this.state;
    const example = DataExamples.isExample(text);
    this.update({
      chosen: format,
      from: format,
      to: targetFor(format, this.state.preferred),
      beforeSwap: undefined,
      ...(example
        ? { text: DataExamples.for(format, language), fileName: undefined, fileBytes: undefined }
        : {}),
    });
    this.convert();
  }

  /**
   * Another alias of the page: its two formats, its settings, and its example when the
   * source is empty or still an example (a text typed is never overwritten).
   */
  applyPreset(
    direction: { readonly from: DataFormatId; readonly to: DataFormatId },
    language: ExampleLanguage,
    write?: Partial<WriteOptionsByFormat>,
  ): void {
    const { text } = this.state;
    const fresh = text.trim() === '' || DataExamples.isExample(text);
    this.update({
      write: { ...this.state.write, ...write },
      to: direction.to,
      preferred: direction.to,
      beforeSwap: undefined,
      ...(fresh
        ? {
            text: DataExamples.for(direction.from, language),
            fileName: undefined,
            fileBytes: undefined,
            chosen: undefined,
          }
        : {}),
    });
    this.convert();
  }

  /** « Vers », or an alias: a target the source cannot have is refused. */
  setTo(format: DataFormatId): void {
    const { from } = this.state;
    if (from !== undefined && !isPairAllowed(from, format)) return;
    if (format === this.state.to && format === this.state.preferred) return;
    this.update({ to: format, preferred: format, beforeSwap: undefined });
    this.convert();
  }

  /**
   * ⇄ (A2): the formats swapped, the output as the new source. The page puts the text in
   * the editor first so that Ctrl Z brings the old one back; detection then follows the text.
   */
  applySwap(plan: SwapPlan): void {
    const { from, to } = this.state;
    this.update({
      beforeSwap: from === undefined ? undefined : { from, to },
      text: plan.text,
      fileName: undefined,
      fileBytes: undefined,
      from: plan.from,
      chosen: undefined,
      to: plan.to,
      preferred: plan.to,
      notice: undefined,
    });
    this.convert();
  }

  changeRead<F extends DataFormatId>(format: F, change: Partial<ReadOptionsByFormat[F]>): void {
    this.update({
      read: { ...this.state.read, [format]: { ...this.state.read[format], ...change } },
    });
    this.convert();
  }

  changeWrite<F extends DataFormatId>(format: F, change: Partial<WriteOptionsByFormat[F]>): void {
    this.update({
      write: { ...this.state.write, [format]: { ...this.state.write[format], ...change } },
    });
    if (format === this.state.to) this.convert();
  }

  /** « Pour Excel (FR) » (A4): CSV with `;`, a BOM and CRLF; a TSV target becomes a CSV. */
  setExcelFr(on: boolean): void {
    const csv = this.state.write.csv;
    const write = {
      ...this.state.write,
      csv: on
        ? withExcelFr(csv)
        : { ...csv, delimiter: ',', bom: false, lineEnding: 'lf' as const },
    };
    if (on && this.state.to === 'tsv') {
      this.update({ write, to: 'csv', preferred: 'csv', beforeSwap: undefined });
    } else {
      this.update({ write });
    }
    this.convert();
  }

  /** The encoding of the file opened (A5): read again from its bytes. */
  async setEncoding(encoding: EncodingChoice): Promise<void> {
    this.update({ encoding });
    const { fileBytes, fileName } = this.state;
    if (fileBytes === undefined) return;
    await this.decode(fileName ?? '', fileBytes, encoding);
  }

  /** A file opened (spec 2.8): decoded in the worker, then taken as the source. */
  async openBytes(fileName: string, bytes: Uint8Array): Promise<void> {
    await this.decode(fileName, bytes, this.state.encoding);
  }

  showNotice(notice: DataNotice | undefined): void {
    this.update({ notice });
  }

  dispose(): void {
    this.disposed = true;
    clearTimeout(this.timer);
    this.listeners.clear();
  }

  private async decode(
    fileName: string,
    bytes: Uint8Array,
    encoding: EncodingChoice,
  ): Promise<void> {
    try {
      const decoded = await this.worker.request({ type: 'decode', bytes, encoding });
      if (this.disposed) return;
      this.replaceText(decoded.text, fileName, bytes);
      this.update({ sourceEncoding: decoded.encoding });
      if (decoded.fellBack) this.update({ notice: { code: 'not-utf8' } });
    } catch (error: unknown) {
      const failure = failureOf(error);
      if (failure.code !== 'superseded') this.update({ notice: failure });
    }
  }

  private convertLater(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.convert();
    }, TYPING_PAUSE_MS);
  }

  /** Looks at the text again, unless « De » was chosen; an empty text forgets the choice. */
  private detect(): void {
    const { text, chosen, fileName, preferred } = this.state;
    if (text.trim() === '') {
      this.update({ chosen: undefined, from: undefined });
      return;
    }
    if (chosen !== undefined) return;
    const from = detectFormat(text, fileName)?.format ?? formatOfFileName(fileName);
    const back = this.state.beforeSwap;
    if (back !== undefined && from === back.from) {
      // The text before ⇄ again: its direction with it.
      this.update({ from, to: back.to, preferred: back.to, beforeSwap: undefined });
      return;
    }
    this.update({ from, to: targetFor(from, preferred) });
  }

  private convert(): void {
    clearTimeout(this.timer);
    this.detect();
    this.ticket += 1;
    const ticket = this.ticket;
    const state = this.state;
    if (state.text.trim() === '') {
      // E1: no output, the page says "empty".
      this.update({ output: undefined, stale: false, failure: undefined, pending: false });
      return;
    }
    if (state.from === undefined) {
      this.update({
        failure: { code: 'unknown-format', details: {} },
        stale: state.output !== undefined,
        pending: false,
      });
      return;
    }
    const from = state.from;
    this.update({ pending: true });
    this.worker
      .request({
        type: 'convert',
        text: state.text,
        from,
        ...(state.fileName === undefined ? {} : { fileName: state.fileName }),
        read: state.read,
        to: targetOf(state),
      })
      .then(
        (result) => {
          if (!this.current(ticket)) return;
          this.update({
            output: {
              text: result.text,
              from,
              to: this.state.to,
              losses: result.losses,
              stats: result.stats,
              rows: result.output.rows,
              columns: result.output.columns,
            },
            stale: false,
            failure: undefined,
            pending: false,
          });
        },
        (error: unknown) => {
          if (!this.current(ticket)) return;
          const failure = failureOf(error);
          if (failure.code === 'superseded') return;
          this.update({ failure, stale: this.state.output !== undefined, pending: false });
        },
      );
  }

  private current(ticket: number): boolean {
    return !this.disposed && ticket === this.ticket;
  }

  private update(change: Partial<DataState>): void {
    if (this.disposed) return;
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }
}

function failureOf(error: unknown): DataFailure {
  return error instanceof DataWorkerError ? error.failure : { code: 'worker-failed' };
}
