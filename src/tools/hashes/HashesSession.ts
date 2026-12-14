import {
  HASH_ALGORITHMS,
  HashError,
  type ByteSource,
  type HashResults,
  type Hasher,
} from '../../engines/hash/Hashes';
import type { HashFormat } from '../../engines/hash/HashFormat';
import type { Store } from '../../ui/store';

export const HASH_MODES = ['text', 'file'] as const;
export type HashMode = (typeof HASH_MODES)[number];

/** What the page shows of a file: never its bytes. */
export interface FileFacts {
  readonly name: string;
  readonly size: number;
}

export type HashWork =
  | { readonly status: 'idle' }
  | { readonly status: 'hashing'; readonly progress: number }
  | { readonly status: 'done'; readonly results: HashResults; readonly hmac: boolean }
  | {
      readonly status: 'failed';
      readonly reason: Exclude<HashError['reason'], 'aborted'> | 'unreadable';
    };

export interface HashesState {
  readonly mode: HashMode;
  readonly text: string;
  readonly file: FileFacts | undefined;
  readonly key: string;
  readonly format: HashFormat;
  readonly expected: string;
  readonly work: HashWork;
}

export interface HashesDeps {
  readonly hasher: Hasher;
}

const encoder = new TextEncoder();

/**
 * The hashes tool: a text, hashed as it is typed, or a file, read once in pieces. A newer
 * input stops the work on the older one, whose result never shows.
 */
export class HashesSession implements Store<HashesState> {
  #state: HashesState;
  readonly #listeners = new Set<() => void>();
  #fileBlob: Blob | undefined;
  #controller: AbortController | undefined;
  #workId = 0;

  constructor(
    private readonly deps: HashesDeps,
    mode: HashMode,
  ) {
    this.#state = {
      mode,
      text: '',
      file: undefined,
      key: '',
      format: 'hex',
      expected: '',
      work: { status: 'idle' },
    };
    this.#start();
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getState(): HashesState {
    return this.#state;
  }

  setMode(mode: HashMode): void {
    if (mode === this.#state.mode) return;
    this.#set({ mode });
    this.#start();
  }

  setText(text: string): void {
    if (text === this.#state.text) return;
    this.#set({ text });
    this.#start();
  }

  setFile(file: File): void {
    this.#fileBlob = file;
    this.#set({ mode: 'file', file: { name: file.name, size: file.size } });
    this.#start();
  }

  setKey(key: string): void {
    if (key === this.#state.key) return;
    this.#set({ key });
    this.#start();
  }

  setFormat(format: HashFormat): void {
    this.#set({ format });
  }

  setExpected(expected: string): void {
    this.#set({ expected });
  }

  /** Empties the current input, the key and the expected hash. */
  clear(): void {
    if (this.#state.mode === 'file') {
      this.#fileBlob = undefined;
      this.#set({ file: undefined, key: '', expected: '' });
    } else {
      this.#set({ text: '', key: '', expected: '' });
    }
    this.#start();
  }

  /** Stops any work: the page is leaving. */
  dispose(): void {
    this.#controller?.abort();
    this.#workId++;
  }

  #source(): ByteSource | undefined {
    if (this.#state.mode === 'file') return this.#fileBlob;
    // No text yet: nothing to show, rather than the hashes of nothing.
    return this.#state.text === '' ? undefined : encoder.encode(this.#state.text);
  }

  #start(): void {
    this.#controller?.abort();
    const id = ++this.#workId;
    const source = this.#source();
    if (source === undefined) {
      this.#controller = undefined;
      this.#set({ work: { status: 'idle' } });
      return;
    }
    const controller = new AbortController();
    this.#controller = controller;
    const key = this.#state.key;
    const hmacKey = key === '' ? undefined : encoder.encode(key);
    if (source instanceof Blob) this.#set({ work: { status: 'hashing', progress: 0 } });
    this.deps.hasher
      .hash(source, {
        algorithms: HASH_ALGORITHMS,
        ...(hmacKey === undefined ? {} : { hmacKey }),
        signal: controller.signal,
        onProgress: (progress) => {
          if (id === this.#workId && source instanceof Blob && progress < 1) {
            this.#set({ work: { status: 'hashing', progress } });
          }
        },
      })
      .then(
        (results) => {
          if (id !== this.#workId) return;
          this.#set({ work: { status: 'done', results, hmac: hmacKey !== undefined } });
        },
        (error: unknown) => {
          if (id !== this.#workId) return;
          const reason = error instanceof HashError ? error.reason : 'unreadable';
          if (reason === 'aborted') return;
          this.#set({ work: { status: 'failed', reason } });
        },
      );
  }

  #set(patch: Partial<HashesState>): void {
    this.#state = { ...this.#state, ...patch };
    for (const listener of this.#listeners) listener();
  }
}
