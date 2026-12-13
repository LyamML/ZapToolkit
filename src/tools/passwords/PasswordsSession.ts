import { cleanCharacters, kindOf } from '../../engines/random/CharacterSet';
import { entropyOf } from '../../engines/random/Entropy';
import { PassphraseGenerator } from '../../engines/random/PassphraseGenerator';
import {
  DEFAULT_PASSPHRASE_OPTIONS,
  PASSPHRASE_WORDS,
  PassphrasePolicy,
  type PassphraseOptions,
} from '../../engines/random/PassphrasePolicy';
import { PasswordGenerator } from '../../engines/random/PasswordGenerator';
import {
  DEFAULT_PASSWORD_OPTIONS,
  PasswordPolicy,
  PASSWORD_LENGTH,
  type PasswordOptions,
  type PolicyIssue,
} from '../../engines/random/PasswordPolicy';
import { PinGenerator } from '../../engines/random/PinGenerator';
import {
  DEFAULT_PIN_OPTIONS,
  PIN_DIGITS,
  PinPolicy,
  type PinOptions,
} from '../../engines/random/PinPolicy';
import { RandomError } from '../../engines/random/RandomError';
import type { RandomSource } from '../../engines/random/RandomSource';
import { strengthOf, type StrengthLevel } from '../../engines/random/StrengthLevel';
import { UniformPicker } from '../../engines/random/UniformPicker';
import type { WordLanguage, WordList } from '../../engines/random/WordList';
import type { Store } from '../../ui/store';

export type PasswordsMode = 'password' | 'passphrase' | 'pin';

/** How many values one draw gives (spec A4). */
export const COUNT = { min: 1, max: 50, default: 1 } as const;

/** A whole number brought within bounds (spec E5); not a number gives the lower bound. */
export function clampInteger(
  value: number,
  bounds: { readonly min: number; readonly max: number },
): number {
  if (!Number.isFinite(value)) {
    return bounds.min;
  }
  return Math.min(bounds.max, Math.max(bounds.min, Math.round(value)));
}

export interface PassphraseSettings extends PassphraseOptions {
  readonly language: WordLanguage;
  /** True once the user picked the language: it then stays when the site's changes (A8). */
  readonly languageChosen: boolean;
}

/** What the result card shows. */
export type PasswordsResult =
  | {
      readonly status: 'ready';
      readonly values: readonly string[];
      readonly bits: number;
      readonly level: StrengthLevel;
      /** Number of possible results, shown for a PIN instead of a step (A3). */
      readonly combinations: bigint;
    }
  | { readonly status: 'loading' }
  | { readonly status: 'invalid'; readonly issues: readonly PolicyIssue[] }
  | { readonly status: 'error'; readonly error: 'no-crypto' | 'list-failed' | 'retry-limit' };

export interface PasswordsState {
  readonly mode: PasswordsMode;
  readonly password: PasswordOptions;
  readonly passphrase: PassphraseSettings;
  readonly pin: PinOptions;
  readonly count: number;
  readonly masked: boolean;
  readonly result: PasswordsResult;
  /** Goes up at each new draw: the page announces each one, never the value itself. */
  readonly draw: number;
}

export interface PasswordsDeps {
  /** The randomness of the browser; throws `no-crypto` when it has none (E1). */
  readonly createSource: () => RandomSource;
  /** Loads a word list on demand (a dynamic import: a separate file per language). */
  readonly loadWordList: (language: WordLanguage) => Promise<WordList>;
}

/**
 * The state of the password tool: the mode, the settings of each mode, the values drawn.
 * Nothing is stored anywhere (spec § 2.1): the state lives as long as the page, and each
 * new draw replaces the previous values.
 */
export class PasswordsSession implements Store<PasswordsState> {
  readonly #deps: PasswordsDeps;
  readonly #listeners = new Set<() => void>();
  readonly #lists = new Map<WordLanguage, WordList>();
  #state: PasswordsState;
  #picker: UniformPicker | undefined;
  /** The list being loaded; a later request makes an earlier answer stale. */
  #loading: WordLanguage | undefined;

  constructor(deps: PasswordsDeps, mode: PasswordsMode, siteLanguage: WordLanguage) {
    this.#deps = deps;
    this.#state = {
      mode,
      password: DEFAULT_PASSWORD_OPTIONS,
      passphrase: { ...DEFAULT_PASSPHRASE_OPTIONS, language: siteLanguage, languageChosen: false },
      pin: DEFAULT_PIN_OPTIONS,
      count: COUNT.default,
      masked: false,
      result: { status: 'loading' },
      draw: 0,
    };
    this.regenerate();
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getState(): PasswordsState {
    return this.#state;
  }

  /** Another mode: its settings were kept, its value is drawn again (A6). */
  setMode(mode: PasswordsMode): void {
    if (mode !== this.#state.mode) {
      this.#set({ mode });
      this.regenerate();
    }
  }

  updatePassword(change: Partial<PasswordOptions>): void {
    const password = { ...this.#state.password, ...change };
    this.#set({
      password: {
        ...password,
        length: clampInteger(password.length, PASSWORD_LENGTH),
        // Only what the policy uses stays in the fields: no space, letter or invisible sign.
        symbols: Array.from(cleanCharacters(password.symbols))
          .filter((char) => kindOf(char) === 'symbol')
          .join(''),
        exclude: cleanCharacters(password.exclude),
      },
    });
    this.regenerate();
  }

  updatePassphrase(change: Partial<PassphraseOptions>): void {
    const passphrase = { ...this.#state.passphrase, ...change };
    this.#set({
      passphrase: { ...passphrase, words: clampInteger(passphrase.words, PASSPHRASE_WORDS) },
    });
    this.regenerate();
  }

  /** The user picks the language of the words: it no longer follows the site's (A8). */
  chooseLanguage(language: WordLanguage): void {
    this.#set({ passphrase: { ...this.#state.passphrase, language, languageChosen: true } });
    this.regenerate();
  }

  /** The site changed language: the words follow, unless the user chose theirs (A8). */
  followSiteLanguage(language: WordLanguage): void {
    const { passphrase } = this.#state;
    if (passphrase.languageChosen || passphrase.language === language) {
      return;
    }
    this.#set({ passphrase: { ...passphrase, language } });
    if (this.#state.mode === 'passphrase') {
      this.regenerate();
    }
  }

  updatePin(change: Partial<PinOptions>): void {
    const pin = { ...this.#state.pin, ...change };
    this.#set({ pin: { ...pin, digits: clampInteger(pin.digits, PIN_DIGITS) } });
    this.regenerate();
  }

  setCount(count: number): void {
    this.#set({ count: clampInteger(count, COUNT) });
    this.regenerate();
  }

  /** Hides or shows the values on screen, for the rest of the visit (A5). */
  toggleMask(): void {
    this.#set({ masked: !this.#state.masked });
  }

  /** Draws new values with the current settings; the previous ones are dropped first. */
  regenerate(): void {
    const { mode } = this.#state;
    if (mode === 'passphrase') {
      const list = this.#lists.get(this.#state.passphrase.language);
      if (list === undefined) {
        void this.#loadList(this.#state.passphrase.language);
        return;
      }
      this.#draw(new PassphrasePolicy(list, this.#state.passphrase), (picker, policy) =>
        new PassphraseGenerator(picker).generate(policy),
      );
    } else if (mode === 'pin') {
      this.#draw(new PinPolicy(this.#state.pin), (picker, policy) =>
        new PinGenerator(picker).generate(policy),
      );
    } else {
      const policy = new PasswordPolicy(this.#state.password);
      const issues = policy.issues();
      if (issues.length > 0) {
        this.#set({ result: { status: 'invalid', issues } });
        return;
      }
      this.#draw(policy, (picker, valid) => new PasswordGenerator(picker).generate(valid));
    }
  }

  async #loadList(language: WordLanguage): Promise<void> {
    if (this.#loading === language) {
      return;
    }
    this.#loading = language;
    this.#set({ result: { status: 'loading' } });
    try {
      const list = await this.#deps.loadWordList(language);
      this.#lists.set(language, list);
    } catch {
      if (this.#loading === language) {
        this.#loading = undefined;
        this.#set({ result: { status: 'error', error: 'list-failed' } });
      }
      return;
    }
    if (this.#loading !== language) {
      return; // Another language was asked meanwhile.
    }
    this.#loading = undefined;
    if (this.#state.mode === 'passphrase' && this.#state.passphrase.language === language) {
      this.regenerate();
    }
  }

  #draw<P extends PasswordPolicy | PassphrasePolicy | PinPolicy>(
    policy: P,
    generate: (picker: UniformPicker, policy: P) => string,
  ): void {
    this.#loading = undefined;
    try {
      this.#picker ??= new UniformPicker(this.#deps.createSource());
      const picker = this.#picker;
      const values = Array.from({ length: this.#state.count }, () => generate(picker, policy));
      const bits = entropyOf(policy);
      this.#set({
        result: {
          status: 'ready',
          values,
          bits,
          level: strengthOf(bits),
          combinations: policy.combinations(),
        },
        draw: this.#state.draw + 1,
      });
    } catch (error) {
      if (
        error instanceof RandomError &&
        (error.code === 'no-crypto' || error.code === 'retry-limit')
      ) {
        this.#set({ result: { status: 'error', error: error.code } });
        return;
      }
      throw error;
    }
  }

  #set(change: Partial<PasswordsState>): void {
    // A new result object every time: the old values are no longer referenced by the state.
    this.#state = { ...this.#state, ...change };
    for (const listener of this.#listeners) {
      listener();
    }
  }
}
