import {
  BIT_WIDTHS,
  BitWidth,
  bitLength,
  smallestWidth,
  twosComplementRows,
  type BitWidthSize,
  type TwosComplementRow,
} from '../../engines/number-bases/BitWidth';
import { MAX_BASE, MIN_BASE } from '../../engines/number-bases/Radix';
import {
  DEFAULT_FORMAT,
  RadixFormatter,
  type FormatOptions,
} from '../../engines/number-bases/RadixFormatter';
import { RadixParser, type ParseError } from '../../engines/number-bases/RadixParser';
import type { Store } from '../../ui/store';

/** The five numbers shown: the four usual bases, and one the user picks. */
export type FieldId = 'dec' | 'hex' | 'bin' | 'oct' | 'custom';

/** The fields in the order they are shown, when no address puts one first. */
export const FIELD_IDS: readonly FieldId[] = ['dec', 'hex', 'bin', 'oct', 'custom'];

/** What an address of the tool starts with: the field it puts first, or two's complement. */
export type NumberBasesPreset = 'dec' | 'hex' | 'bin' | 'oct' | 'twos';

/** The number the two's complement address opens on. */
export const TWOS_EXAMPLE = '-42';

/** Base of the custom field to start with: the largest, as short as a number gets. */
export const DEFAULT_CUSTOM_BASE = 36;

export type BitView =
  | {
      readonly status: 'ready';
      readonly width: BitWidthSize;
      readonly signed: boolean;
      /** Most significant first. */
      readonly bits: readonly (0 | 1)[];
    }
  /** No width up to 64 bits holds the number, as read now. */
  | { readonly status: 'too-big'; readonly needed: number };

export interface NumberBasesState {
  /** The field shown first. */
  readonly lead: FieldId;
  readonly customBase: number;
  /** What each field shows. */
  readonly texts: Readonly<Record<FieldId, string>>;
  /** The number, `undefined` while the fields are empty. */
  readonly value: bigint | undefined;
  /** The field holding the text the user typed, which is left as typed until it is left. */
  readonly edited: FieldId | undefined;
  readonly error: { readonly field: FieldId; readonly error: ParseError } | undefined;
  readonly format: FormatOptions;
  /** Width of the bit view. */
  readonly width: BitWidthSize;
  /** Whether the bit view reads the top bit as a sign (two's complement). */
  readonly signed: boolean;
  readonly bitView: BitView;
  /** Size of the number: bits and bytes of its magnitude. */
  readonly facts: { readonly bits: number; readonly bytes: number } | undefined;
  readonly rows: readonly TwosComplementRow[] | undefined;
}

const EMPTY_TEXTS: Readonly<Record<FieldId, string>> = {
  dec: '',
  hex: '',
  bin: '',
  oct: '',
  custom: '',
};

const FIXED_BASES: Readonly<Record<Exclude<FieldId, 'custom'>, number>> = {
  dec: 10,
  hex: 16,
  bin: 2,
  oct: 8,
};

/** The base a field is written in. */
function baseIn(customBase: number, field: FieldId): number {
  return field === 'custom' ? customBase : FIXED_BASES[field];
}

/** A field whose text is kept as the user typed it. */
interface Typed {
  readonly field: FieldId;
  readonly text: string;
}

/**
 * The number tool: one whole number, written in five fields at once, with its bits in
 * 8, 16, 32 or 64 and its two's complement. Whatever is typed in one field is written in
 * the others as it is typed; a field holding a mistake leaves the others on the last good
 * number. Nothing is stored: the state lives as long as the page.
 */
export class NumberBasesSession implements Store<NumberBasesState> {
  readonly #listeners = new Set<() => void>();
  #state: NumberBasesState;

  constructor(preset: NumberBasesPreset) {
    this.#state = this.#derive({
      lead: 'dec',
      customBase: DEFAULT_CUSTOM_BASE,
      texts: EMPTY_TEXTS,
      value: undefined,
      edited: undefined,
      error: undefined,
      format: DEFAULT_FORMAT,
      width: BIT_WIDTHS[0],
      signed: false,
    });
    this.applyPreset(preset);
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getState(): NumberBasesState {
    return this.#state;
  }

  /** A number typed or pasted into a field. */
  type(field: FieldId, text: string): void {
    if (text.trim() === '') {
      this.#set({ value: undefined, texts: EMPTY_TEXTS, edited: undefined, error: undefined });
      return;
    }
    const result = new RadixParser(this.#baseOf(field)).parse(text);
    if (!result.ok) {
      this.#set({
        texts: { ...this.#state.texts, [field]: text },
        edited: field,
        error: { field, error: result.error },
      });
      return;
    }
    const { value } = result;
    const signed = this.#state.signed || value < 0n;
    this.#set({ ...this.#withValue(value, signed), error: undefined }, { field, text });
  }

  /** The field is left: what was typed there is written as the others are. */
  settle(): void {
    if (this.#state.edited !== undefined && this.#state.error === undefined) {
      this.#set({});
    }
  }

  clear(): void {
    this.#set({ value: undefined, texts: EMPTY_TEXTS, edited: undefined, error: undefined });
  }

  setCustomBase(base: number): void {
    const customBase = Math.min(MAX_BASE, Math.max(MIN_BASE, Math.round(base)));
    if (!Number.isFinite(customBase)) return;
    const { edited, error, texts } = this.#state;
    this.#state = { ...this.#state, customBase };
    if (edited === 'custom') {
      // What is typed in the custom field is read again in the new base.
      this.type('custom', texts.custom);
      return;
    }
    if (error?.field === 'custom') {
      this.type('custom', texts.custom);
      return;
    }
    this.#set({});
  }

  setFormat(change: Partial<FormatOptions>): void {
    this.#set({ format: { ...this.#state.format, ...change } });
  }

  /** Flips one bit of the bit view, counted from the right. */
  toggleBit(bit: number): void {
    const { value, width, signed } = this.#state;
    const next = new BitWidth(width).toggle(value ?? 0n, bit, signed);
    if (next === undefined) return;
    this.#set({ value: next, error: undefined });
  }

  /** A narrower or wider view; refused for a width that does not hold the number. */
  setWidth(width: BitWidthSize): void {
    const { value, signed } = this.#state;
    if (new BitWidth(width).fits(value ?? 0n, signed)) this.#set({ width });
  }

  /**
   * Reads the same bits as signed or unsigned: 255 in 8 bits is -1 once signed. A number the
   * view cannot hold as it was read keeps its value, and only the reading changes.
   */
  setSigned(signed: boolean): void {
    const { value, width } = this.#state;
    if (value === undefined) {
      this.#set({ signed });
      return;
    }
    const pattern = new BitWidth(width).pattern(value, this.#state.signed);
    const next = pattern === undefined ? value : new BitWidth(width).read(pattern, signed);
    this.#set({ ...this.#withValue(next, signed), error: undefined });
  }

  /** Another address of the tool: it puts its own field first. */
  applyPreset(preset: NumberBasesPreset): void {
    const lead: FieldId = preset === 'twos' ? 'dec' : preset;
    if (preset === 'twos') {
      if (this.#state.value === undefined) {
        this.#set({ lead });
        this.type('dec', TWOS_EXAMPLE);
        this.settle();
      } else {
        this.#set({ lead, signed: true });
      }
      return;
    }
    if (lead !== this.#state.lead) this.#set({ lead });
  }

  #baseOf(field: FieldId): number {
    return baseIn(this.#state.customBase, field);
  }

  /** The number and the width to show it in: the narrowest from the current one up. */
  #withValue(value: bigint, signed: boolean): Partial<NumberBasesState> {
    const width = smallestWidth(value, signed, this.#state.width) ?? this.#state.width;
    return { value, signed, width };
  }

  /**
   * Changes the state and writes the number in every field. The field of `typed` holds its
   * text as typed, a field in error is never rewritten; any other change settles the text.
   */
  #set(change: Partial<NumberBasesState>, typed?: Typed): void {
    const next = { ...this.#state, ...change };
    const { value, format, error } = next;
    let texts = next.texts;
    if (value !== undefined) {
      const formatter = new RadixFormatter(format);
      const written = { ...texts };
      for (const field of FIELD_IDS) {
        if (field !== error?.field) {
          written[field] = formatter.format(value, baseIn(next.customBase, field));
        }
      }
      if (typed !== undefined) written[typed.field] = typed.text;
      texts = written;
    }
    this.#state = this.#derive({ ...next, texts, edited: typed?.field ?? change.edited });
    for (const listener of this.#listeners) listener();
  }

  #derive(state: Omit<NumberBasesState, 'bitView' | 'facts' | 'rows'>): NumberBasesState {
    const { value, width, signed } = state;
    const shown = value ?? 0n;
    const bits = new BitWidth(width).bitsOf(shown, signed);
    const bitView: BitView =
      bits === undefined
        ? { status: 'too-big', needed: bitLength(shown) + (signed ? 1 : 0) }
        : { status: 'ready', width, signed, bits };
    const size = value === undefined ? undefined : Math.max(1, bitLength(value));
    return {
      ...state,
      bitView,
      facts: size === undefined ? undefined : { bits: size, bytes: Math.ceil(size / 8) },
      rows: value === undefined ? undefined : twosComplementRows(value),
    };
  }
}
