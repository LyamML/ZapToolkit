import { Base64Codec } from '../../engines/encoding/Base64';
import { EncodingEngine } from '../../engines/encoding/EncodingEngine';
import { EncodingExamples } from '../../engines/encoding/EncodingExamples';
import {
  DEFAULT_OPTIONS,
  ENCODING_LIMITS,
  type CodecFault,
  type CodecId,
  type CodecInput,
  type CodecOptionsById,
  type CodecResult,
  type Direction,
} from '../../engines/encoding/EncodingTypes';
import { FileSignature } from '../../engines/encoding/FileSignature';
import { Utf8 } from '../../engines/encoding/Utf8';
import type { Store } from '../../ui/store';
import type { EncodingFailure, EncodingRequestBody } from '../../workers/encodingProtocol';
import { EncodingWorkerError } from '../../workers/EncodingWorkerClient';
import type { EncoderStart, EncoderTab } from './aliases';

/** Pause in typing before the text is computed again (spec 2.1, step 3). */
export const TYPING_PAUSE_MS = 100;
/** The pause past 1 MB of text. */
export const LONG_TYPING_PAUSE_MS = 250;
const LONG_TEXT = 1024 * 1024;

/** What the session asks the worker; `EncodingWorkerClient` in the page, a fake in tests. */
export interface EncodingRequester {
  request(body: EncodingRequestBody): Promise<CodecResult>;
}

/** A file of the File tab, as the browser gave it. */
export interface EncoderFile {
  readonly name: string;
  readonly bytes: Uint8Array;
  /** The type the browser gives; the bytes are trusted first. */
  readonly type: string;
}

/** A result shown, with what it was computed for. */
export type EncoderOutput = Exclude<CodecResult, { readonly kind: 'fault' }> & {
  readonly codec: CodecId;
  readonly direction: Direction;
  readonly tab: EncoderTab;
};

/** A file or a paste the page did not take, and the failures of the worker. */
export type EncoderNotice =
  | EncodingFailure
  /** A text or a text file past 10 MB (E4), a file past 20 MB (E5): not taken. */
  | { readonly code: 'too-large'; readonly bytes: number; readonly limit: number; file: boolean }
  /** A file dropped on the Text tab that is not UTF-8 (E11). */
  | { readonly code: 'not-utf8-file'; readonly file: EncoderFile };

export interface EncoderState {
  readonly tab: EncoderTab;
  readonly codec: CodecId;
  readonly direction: Direction;
  /** The options of every coding, kept while the page is open (A1). */
  readonly options: CodecOptionsById;
  /** The input of the Text tab. */
  readonly text: string;
  /** The input of the File tab when decoding: Base64 or a data URI. */
  readonly pasted: string;
  /** The input of the File tab when encoding. */
  readonly file: EncoderFile | undefined;
  /** The input of the Text tab is still the example of its coding (A1). */
  readonly example: boolean;
  /** The last result computed (E1: missing for an empty input). */
  readonly output: EncoderOutput | undefined;
  /** The output is that of an older input: the last valid result (E2). */
  readonly stale: boolean;
  /** Why the input does not decode, or is too large (E2, E4–E6). */
  readonly fault: CodecFault | undefined;
  readonly notice: EncoderNotice | undefined;
  readonly pending: boolean;
}

/** The coding of the tab: the File tab is for Base64 only (spec 1, A4). */
export function codecOf(state: EncoderState): CodecId {
  return state.tab === 'file' ? 'base64' : state.codec;
}

/** The input of the tab and direction shown. */
export function inputOf(state: EncoderState): CodecInput | undefined {
  if (state.tab === 'text') return { kind: 'text', text: state.text };
  if (state.direction === 'decode') return { kind: 'text', text: state.pasted };
  const { file } = state;
  return file === undefined ? undefined : { kind: 'bytes', bytes: file.bytes, type: file.type };
}

function isEmpty(input: CodecInput | undefined): boolean {
  return input === undefined || (input.kind === 'text' && input.text === '');
}

/** Whether the output shown is that of the input, coding, direction and tab now. */
export function isCurrent(state: EncoderState): boolean {
  const { output } = state;
  return (
    output !== undefined &&
    !state.stale &&
    !state.pending &&
    state.fault === undefined &&
    output.tab === state.tab &&
    output.codec === codecOf(state) &&
    output.direction === state.direction
  );
}

/** Copy and Save act on the output now, or on the last valid one while the input is broken. */
export function isSavable(state: EncoderState): boolean {
  return state.output !== undefined && (isCurrent(state) || state.stale);
}

/** What ⇄ (or the other direction) puts in the input; nothing changes only the direction. */
export type SwapPlan =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'file'; readonly file: EncoderFile }
  | { readonly kind: 'direction' };

export function swapPlan(state: EncoderState): SwapPlan {
  const { output } = state;
  if (output === undefined || !isCurrent(state)) return { kind: 'direction' };
  if (output.kind === 'text') {
    return output.text === '' ? { kind: 'direction' } : { kind: 'text', text: output.text };
  }
  if (output.kind === 'file') {
    const extension = output.detected?.extension ?? 'bin';
    return {
      kind: 'file',
      file: {
        name: `decoded.${extension}`,
        bytes: output.bytes,
        type: output.detected?.mime ?? '',
      },
    };
  }
  return { kind: 'direction' };
}

/** The Text tab on one side of a replacement Ctrl Z can undo (swap, example). */
interface ReplacedSide {
  readonly text: string;
  readonly codec: CodecId;
  readonly direction: Direction;
  readonly example: boolean;
}

function sideOf(state: EncoderState): ReplacedSide {
  const { text, codec, direction, example } = state;
  return { text, codec, direction, example };
}

function isSide(state: EncoderState, side: ReplacedSide): boolean {
  return (
    state.tab === 'text' &&
    state.text === side.text &&
    state.codec === side.codec &&
    state.direction === side.direction
  );
}

function failureOf(error: unknown): EncodingFailure {
  return error instanceof EncodingWorkerError ? error.failure : { code: 'worker-failed' };
}

/**
 * The state of the encoder: the inputs of both tabs, the coding, the direction and the
 * options. Each change is computed by the worker; an older answer is dropped, and the last
 * valid output stays on screen while the input is broken (spec 2.1, E2). Nothing is kept
 * once the page is closed: no storage, no address (spec § 5).
 */
export class EncoderSession implements Store<EncoderState> {
  private state: EncoderState;
  private readonly listeners = new Set<() => void>();
  private readonly examples = new EncodingEngine();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private ticket = 0;
  private disposed = false;
  private started = false;
  private beforeReplace: ((text: string) => void) | undefined;
  /** The last swap or example, so that Ctrl Z and Ctrl Y bring its whole state back too. */
  private replaced: { readonly before: ReplacedSide; readonly after: ReplacedSide } | undefined;

  constructor(
    private readonly worker: EncodingRequester,
    start: EncoderStart,
  ) {
    const options = {
      ...DEFAULT_OPTIONS,
      base64: { ...DEFAULT_OPTIONS.base64, dataUri: start.dataUri },
    };
    this.state = {
      tab: start.tab,
      codec: start.codec,
      direction: start.direction,
      options,
      text: EncodingExamples.for(this.examples, start.codec, start.direction),
      pasted: '',
      file: undefined,
      example: true,
      output: undefined,
      stale: false,
      fault: undefined,
      notice: undefined,
      pending: false,
    };
  }

  /** Asks for the first result: a session React builds and throws away sends nothing. */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.compute();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): EncoderState {
    return this.state;
  }

  /**
   * Called with a new input before the session puts it in place of the one typed (swap,
   * clear): the page makes it an edit of the browser, so that Ctrl Z brings the old one back.
   */
  onReplace(listener: (text: string) => void): () => void {
    this.beforeReplace = listener;
    return () => {
      if (this.beforeReplace === listener) this.beforeReplace = undefined;
    };
  }

  /** Typing in the input of the tab shown: computed after a pause. */
  setText(text: string): void {
    const { state } = this;
    if (this.undoesReplace(text)) return;
    if (state.tab === 'file') {
      if (text === state.pasted) return;
      this.update({ pasted: text, notice: undefined, pending: true });
    } else {
      if (text === state.text) return;
      this.update({ text, example: false, notice: undefined, pending: true });
    }
    clearTimeout(this.timer);
    this.timer = setTimeout(
      () => {
        this.compute();
      },
      text.length > LONG_TEXT ? LONG_TYPING_PAUSE_MS : TYPING_PAUSE_MS,
    );
  }

  /**
   * Another coding (A1): the input stays, the direction too, unless the input is still an
   * example, which becomes the example of the new coding. ROT13 has no direction (A3).
   */
  setCodec(codec: CodecId): void {
    if (codec === this.state.codec) return;
    const direction = codec === 'rot13' ? 'encode' : this.state.direction;
    this.update({
      codec,
      direction,
      ...(this.state.example ? { text: this.exampleOf(codec, direction) } : {}),
    });
    this.compute();
  }

  /** A change of the options of a coding: kept for the session, computed again. */
  setOptions<C extends CodecId>(codec: C, change: Partial<CodecOptionsById[C]>): void {
    const options = { ...this.state.options, [codec]: { ...this.state.options[codec], ...change } };
    this.update({ options });
    if (codec === codecOf(this.state)) this.compute();
  }

  /** Text ⇄ File (A8): the coding and the direction stay; each tab keeps its input. */
  setTab(tab: EncoderTab): void {
    if (tab === this.state.tab) return;
    this.update({ tab, notice: undefined });
    this.compute();
  }

  /**
   * The other direction, or ⇄ (A2): the output becomes the input, as one step Ctrl Z undoes.
   * An output empty, broken or not text changes the direction only. ROT13 keeps its
   * direction, its output goes back to the input (A3).
   */
  swap(): void {
    const state = this.state;
    const plan = swapPlan(state);
    const direction: Direction =
      state.codec === 'rot13' && state.tab === 'text'
        ? 'encode'
        : state.direction === 'encode'
          ? 'decode'
          : 'encode';
    if (plan.kind === 'direction') {
      this.update({ direction, notice: undefined });
    } else if (plan.kind === 'file') {
      this.update({ direction, file: plan.file, notice: undefined });
    } else if (state.tab === 'file') {
      // From a file to its Base64: the text field is not on screen yet, nothing to undo.
      this.update({ direction, pasted: plan.text, notice: undefined });
    } else {
      this.replaceText({ direction, text: plan.text, example: state.example, notice: undefined });
    }
    this.followPlusRule(state, direction);
    this.compute();
  }

  /**
   * From the URL coding to its decoding, `+` is read as it was written: a space after Form,
   * itself after the other modes, which leave a `+` as it is (exact way back).
   */
  private followPlusRule(before: EncoderState, direction: Direction): void {
    if (before.codec !== 'url' || before.tab !== 'text' || direction !== 'decode') return;
    const { url } = this.state.options;
    const plusIsSpace = url.mode === 'form';
    if (url.plusIsSpace !== plusIsSpace) {
      this.update({ options: { ...this.state.options, url: { ...url, plusIsSpace } } });
    }
  }

  /**
   * The text of the Text tab replaced as one edit of the browser (swap, example), with what
   * else changes: Ctrl Z then gives back the text, the coding and the direction together.
   */
  private replaceText(change: Partial<EncoderState> & { readonly text: string }): void {
    const before = sideOf(this.state);
    this.replaced = undefined;
    this.beforeReplace?.(change.text);
    this.update(change);
    this.replaced = { before, after: sideOf(this.state) };
  }

  /**
   * Ctrl Z right after a swap or an example gives the field its old text: the old coding and
   * direction come back with it, and Ctrl Y gives the replacement again. Any other text is
   * typing.
   */
  private undoesReplace(text: string): boolean {
    const { replaced, state } = this;
    if (replaced === undefined) return false;
    const [from, to] = isSide(state, replaced.after)
      ? [replaced.after, replaced.before]
      : isSide(state, replaced.before)
        ? [replaced.before, replaced.after]
        : [undefined, undefined];
    if (from === undefined || text !== to.text || from.text === to.text) return false;
    this.update({
      text,
      codec: to.codec,
      direction: to.direction,
      example: to.example,
      notice: undefined,
    });
    this.compute();
    return true;
  }

  /** « Effacer », « Retirer » (A4): the input of the tab shown, emptied. */
  clear(): void {
    const { tab, direction } = this.state;
    if (tab === 'file' && direction === 'encode') {
      this.update({ file: undefined, notice: undefined });
    } else {
      this.beforeReplace?.('');
      this.update(
        tab === 'file'
          ? { pasted: '', notice: undefined }
          : { text: '', example: false, notice: undefined },
      );
    }
    this.compute();
  }

  /** The example of the coding and direction shown, in place of the text (help, A1). */
  loadExample(): void {
    const { codec, direction, tab } = this.state;
    const text = this.exampleOf(codec, direction);
    if (tab === 'text') {
      this.replaceText({ text, example: true, notice: undefined });
    } else {
      // The field on screen holds the pasted Base64, not this text: nothing to undo there.
      this.update({ tab: 'text', text, example: true, notice: undefined });
    }
    this.compute();
  }

  /**
   * The File tab of a decoding opens on the data URI of the example image (screen 6 of the
   * mock-up), once its bytes are fetched; whatever was pasted meanwhile stays.
   */
  loadPastedExample(bytes: Uint8Array): void {
    const { tab, direction, pasted } = this.state;
    if (tab !== 'file' || direction !== 'decode' || pasted !== '') return;
    const type = FileSignature.detect(bytes)?.mime ?? 'application/octet-stream';
    this.update({ pasted: `data:${type};base64,${Base64Codec.write(bytes, false)}` });
    this.compute();
  }

  /**
   * Whether a file of this size can be taken by the tab shown (E4, E5): told by its size,
   * before any byte is read; a file too large is refused with its notice.
   */
  acceptsFileOf(bytes: number): boolean {
    const { tab, direction } = this.state;
    const limit =
      tab === 'file' && direction === 'encode'
        ? ENCODING_LIMITS.maxFileBytes
        : ENCODING_LIMITS.maxTextBytes;
    if (bytes <= limit) return true;
    this.update({ notice: { code: 'too-large', bytes, limit, file: true } });
    return false;
  }

  /** Another alias of the page: its coding, direction and tab, its example if the text is one. */
  applyStart(start: EncoderStart): void {
    const { example, text, options } = this.state;
    const fresh = example || text === '';
    this.update({
      codec: start.codec,
      direction: start.direction,
      tab: start.tab,
      options: { ...options, base64: { ...options.base64, dataUri: start.dataUri } },
      notice: undefined,
      ...(fresh ? { text: this.exampleOf(start.codec, start.direction), example: true } : {}),
    });
    this.compute();
  }

  /**
   * A file opened or dropped (A4, A7): the bytes of a file to encode in the File tab, a text
   * everywhere else, refused past its limit and, in the Text tab, when it is not UTF-8.
   */
  openFile(file: EncoderFile): void {
    const { tab, direction } = this.state;
    if (tab === 'file' && direction === 'encode') {
      this.setFile(file);
      return;
    }
    const limit = ENCODING_LIMITS.maxTextBytes;
    if (file.bytes.length > limit) {
      this.update({ notice: { code: 'too-large', bytes: file.bytes.length, limit, file: true } });
      return;
    }
    const read = Utf8.decodeStrict(file.bytes);
    if (!read.ok) {
      this.update({ notice: { code: 'not-utf8-file', file } });
      return;
    }
    const text = read.text.replace(/^\u{feff}/u, '');
    this.beforeReplace?.(text);
    this.update(
      tab === 'file'
        ? { pasted: text, notice: undefined }
        : { text, example: false, notice: undefined },
    );
    this.compute();
  }

  /** A file to encode (A4), or « Ouvrir dans l'onglet Fichier » after E11. */
  setFile(file: EncoderFile): void {
    const limit = ENCODING_LIMITS.maxFileBytes;
    if (file.bytes.length > limit) {
      this.update({ notice: { code: 'too-large', bytes: file.bytes.length, limit, file: true } });
      return;
    }
    this.update({
      tab: 'file',
      direction: 'encode',
      codec: 'base64',
      file,
      notice: undefined,
    });
    this.compute();
  }

  /** « Voir en fichier » (A6): the same Base64, decoded in the File tab. */
  viewAsFile(): void {
    this.update({
      tab: 'file',
      direction: 'decode',
      pasted: this.state.text,
      notice: undefined,
    });
    this.compute();
  }

  /** A paste over the limit, refused before it reaches the field (E4). */
  refusePaste(bytes: number): void {
    this.update({
      notice: { code: 'too-large', bytes, limit: ENCODING_LIMITS.maxTextBytes, file: false },
    });
  }

  dismissNotice(): void {
    this.update({ notice: undefined });
  }

  dispose(): void {
    this.disposed = true;
    clearTimeout(this.timer);
    this.listeners.clear();
  }

  private exampleOf(codec: CodecId, direction: Direction): string {
    return EncodingExamples.for(this.examples, codec, direction, this.state.options[codec]);
  }

  private compute(): void {
    clearTimeout(this.timer);
    this.ticket += 1;
    const ticket = this.ticket;
    const state = this.state;
    const input = inputOf(state);
    if (input === undefined || isEmpty(input)) {
      // E1: nothing shown, nothing to copy.
      this.update({ output: undefined, stale: false, fault: undefined, pending: false });
      return;
    }
    const codec = codecOf(state);
    const { tab, direction } = state;
    this.update({ pending: true });
    // Base64 of a file: the bytes are copied to the worker, the session keeps them.
    const body = {
      type: 'run',
      codec,
      direction,
      input,
      options: state.options[codec],
      target: tab,
    } as EncodingRequestBody;
    this.worker.request(body).then(
      (result) => {
        if (!this.current(ticket)) return;
        if (result.kind === 'fault') {
          this.update({
            fault: result.fault,
            stale: this.state.output !== undefined,
            pending: false,
          });
          return;
        }
        this.update({
          output: { ...result, codec, direction, tab },
          stale: false,
          fault: undefined,
          notice: this.state.notice?.code === 'timeout' ? undefined : this.state.notice,
          pending: false,
        });
      },
      (error: unknown) => {
        if (!this.current(ticket)) return;
        const failure = failureOf(error);
        if (failure.code === 'superseded') return;
        this.update({
          notice: failure,
          stale: this.state.output !== undefined,
          pending: false,
        });
      },
    );
  }

  private current(ticket: number): boolean {
    return !this.disposed && ticket === this.ticket;
  }

  private update(change: Partial<EncoderState>): void {
    if (this.disposed) return;
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }
}

/** The type of a file to show, from its bytes first (spec 2.4). */
export function detectedOf(file: EncoderFile): ReturnType<typeof FileSignature.detect> {
  return FileSignature.detect(file.bytes);
}
