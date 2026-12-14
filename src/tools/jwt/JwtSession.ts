import { decodeJwt, type DecodeResult } from '../../engines/jwt/JwtDecoder';
import type { JwtVerifier, SecretEncoding, VerifyResult } from '../../engines/jwt/JwtVerifier';
import type { Store } from '../../ui/store';

/** Where the signature check stands. */
export type CheckState =
  | { readonly status: 'idle' }
  | { readonly status: 'checking' }
  | { readonly status: 'done'; readonly result: VerifyResult };

export interface JwtState {
  /** The text pasted, as typed. */
  readonly input: string;
  readonly decoded: DecodeResult;
  /** The secret or public key typed for the check; it lives only in this page. */
  readonly key: string;
  readonly secretEncoding: SecretEncoding;
  readonly check: CheckState;
  /** The time the validity is read against, in milliseconds; moves on every minute. */
  readonly now: number;
}

export interface JwtDeps {
  /** Web Crypto's verifier; `undefined` when the browser has no `crypto.subtle`. */
  readonly verifier: JwtVerifier | undefined;
  readonly now: () => number;
}

/**
 * The state of the JWT tool: the token pasted, what it says, and whether its signature holds
 * with the key typed. Nothing is stored: the token and the key live as long as the page, and
 * neither goes into the address, the title or the recent files.
 */
export class JwtSession implements Store<JwtState> {
  readonly #deps: JwtDeps;
  readonly #listeners = new Set<() => void>();
  #state: JwtState;
  /** Goes up at each change: an answer of Web Crypto for an older token or key is dropped. */
  #checkId = 0;

  constructor(deps: JwtDeps, input = '') {
    this.#deps = deps;
    this.#state = {
      input,
      decoded: decodeJwt(input),
      key: '',
      secretEncoding: 'text',
      check: { status: 'idle' },
      now: deps.now(),
    };
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getState(): JwtState {
    return this.#state;
  }

  get canVerify(): boolean {
    return this.#deps.verifier !== undefined;
  }

  setInput(input: string): void {
    if (input === this.#state.input) return;
    this.#set({ input, decoded: decodeJwt(input), now: this.#deps.now() });
    this.#check();
  }

  setKey(key: string): void {
    if (key === this.#state.key) return;
    this.#set({ key });
    this.#check();
  }

  setSecretEncoding(secretEncoding: SecretEncoding): void {
    if (secretEncoding === this.#state.secretEncoding) return;
    this.#set({ secretEncoding });
    this.#check();
  }

  /** Forgets the token and the key. */
  clear(): void {
    this.#checkId += 1;
    this.#set({
      input: '',
      decoded: decodeJwt(''),
      key: '',
      check: { status: 'idle' },
      now: this.#deps.now(),
    });
  }

  /** The clock moved on: the validity is read again. */
  tick(): void {
    this.#set({ now: this.#deps.now() });
  }

  #check(): void {
    const id = ++this.#checkId;
    const { decoded, key, secretEncoding } = this.#state;
    const verifier = this.#deps.verifier;
    if (!decoded.ok || verifier === undefined || (key === '' && decoded.jwt.alg !== 'none')) {
      this.#set({ check: { status: 'idle' } });
      return;
    }
    this.#set({ check: { status: 'checking' } });
    void verifier.verify(decoded.jwt, key, secretEncoding).then((result) => {
      if (id === this.#checkId) {
        this.#set({ check: { status: 'done', result } });
      }
    });
  }

  #set(change: Partial<JwtState>): void {
    this.#state = { ...this.#state, ...change };
    for (const listener of this.#listeners) {
      listener();
    }
  }
}
