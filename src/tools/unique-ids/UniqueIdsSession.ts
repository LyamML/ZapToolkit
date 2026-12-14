import { idsBeforeCollision } from '../../engines/ids/Collision';
import {
  DEFAULT_NANOID_OPTIONS,
  NANOID_LENGTH,
  NanoIdGenerator,
  nanoIdBits,
  nanoIdIssues,
  type NanoIdIssue,
  type NanoIdOptions,
} from '../../engines/ids/NanoId';
import { ULID_RANDOM_BITS, UlidGenerator, timeOfUlid } from '../../engines/ids/Ulid';
import {
  STANDARD_UUID_FORMAT,
  UUID_V4_RANDOM_BITS,
  UUID_V7_RANDOM_BITS,
  UuidV4Generator,
  UuidV7Generator,
  formatUuid,
  timeOfUuidV7,
  type UuidFormat,
} from '../../engines/ids/Uuid';
import { RandomError } from '../../engines/random/RandomError';
import type { RandomSource } from '../../engines/random/RandomSource';
import { UniformPicker } from '../../engines/random/UniformPicker';
import type { Store } from '../../ui/store';

export type IdKind = 'uuid-v4' | 'uuid-v7' | 'ulid' | 'nanoid';

export const ID_KINDS: readonly IdKind[] = ['uuid-v4', 'uuid-v7', 'ulid', 'nanoid'];

/** How many IDs one draw gives: one or a thousand. */
export const COUNT = { min: 1, max: 1000, default: 1 } as const;

/** A whole number brought within bounds; not a number gives the lower bound. */
export function clampInteger(
  value: number,
  bounds: { readonly min: number; readonly max: number },
): number {
  if (!Number.isFinite(value)) {
    return bounds.min;
  }
  return Math.min(bounds.max, Math.max(bounds.min, Math.round(value)));
}

export interface UlidOptions {
  /** ULIDs are written in capitals; some databases want them in lowercase. */
  readonly lowercase: boolean;
}

export type UniqueIdsResult =
  | {
      readonly status: 'ready';
      readonly values: readonly string[];
      /** Random bits of one ID. */
      readonly bits: number;
      /** IDs before a 1 in 100 chance of a duplicate (per millisecond for v7 and ULID). */
      readonly safeCount: number;
      /** The time written in the first ID, for UUID v7 and ULID. */
      readonly time: number | undefined;
    }
  | { readonly status: 'invalid'; readonly issues: readonly NanoIdIssue[] }
  | { readonly status: 'error'; readonly error: 'no-crypto' };

export interface UniqueIdsState {
  readonly kind: IdKind;
  readonly uuid: UuidFormat;
  readonly ulid: UlidOptions;
  readonly nanoid: NanoIdOptions;
  readonly count: number;
  readonly result: UniqueIdsResult;
  /** Goes up at each new draw: the page announces each one. */
  readonly draw: number;
}

export interface UniqueIdsDeps {
  /** The randomness of the browser; throws `no-crypto` when it has none. */
  readonly createSource: () => RandomSource;
  /** The time in milliseconds since 1970, for UUID v7 and ULID. */
  readonly now: () => number;
}

interface Generators {
  readonly v4: UuidV4Generator;
  readonly v7: UuidV7Generator;
  readonly ulid: UlidGenerator;
  readonly nanoid: NanoIdGenerator;
}

/**
 * The state of the unique ID tool: the kind of ID, its settings, the IDs drawn. Nothing is
 * stored: the state lives as long as the page. One generator of each kind lives as long as
 * the session, so that UUID v7 and ULID keep sorting in the order made from draw to draw.
 */
export class UniqueIdsSession implements Store<UniqueIdsState> {
  readonly #deps: UniqueIdsDeps;
  readonly #listeners = new Set<() => void>();
  #generators: Generators | undefined;
  #state: UniqueIdsState;

  constructor(deps: UniqueIdsDeps, kind: IdKind) {
    this.#deps = deps;
    this.#state = {
      kind,
      uuid: STANDARD_UUID_FORMAT,
      ulid: { lowercase: false },
      nanoid: DEFAULT_NANOID_OPTIONS,
      count: COUNT.default,
      result: { status: 'ready', values: [], bits: 0, safeCount: 1, time: undefined },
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

  getState(): UniqueIdsState {
    return this.#state;
  }

  /** Another kind: its settings were kept, new IDs are drawn. */
  setKind(kind: IdKind): void {
    if (kind !== this.#state.kind) {
      this.#set({ kind });
      this.regenerate();
    }
  }

  /** Capitals, hyphens, braces: each change draws new IDs, as every other setting does. */
  updateUuid(change: Partial<UuidFormat>): void {
    this.#set({ uuid: { ...this.#state.uuid, ...change } });
    this.regenerate();
  }

  updateUlid(change: Partial<UlidOptions>): void {
    this.#set({ ulid: { ...this.#state.ulid, ...change } });
    this.regenerate();
  }

  updateNanoId(change: Partial<NanoIdOptions>): void {
    const nanoid = { ...this.#state.nanoid, ...change };
    this.#set({ nanoid: { ...nanoid, length: clampInteger(nanoid.length, NANOID_LENGTH) } });
    this.regenerate();
  }

  setCount(count: number): void {
    this.#set({ count: clampInteger(count, COUNT) });
    this.regenerate();
  }

  /** Draws new IDs with the current settings. */
  regenerate(): void {
    const { kind, count, nanoid } = this.#state;
    if (kind === 'nanoid') {
      const issues = nanoIdIssues(nanoid);
      if (issues.length > 0) {
        this.#set({ result: { status: 'invalid', issues } });
        return;
      }
    }
    let generators: Generators;
    try {
      generators = this.#ensureGenerators();
    } catch (error) {
      if (error instanceof RandomError && error.code === 'no-crypto') {
        this.#set({ result: { status: 'error', error: 'no-crypto' } });
        return;
      }
      throw error;
    }
    const next = this.#nextOf(generators);
    const values = Array.from({ length: count }, next);
    const bits = this.#bits();
    const first = values[0] ?? '';
    this.#set({
      result: {
        status: 'ready',
        values,
        bits,
        safeCount: idsBeforeCollision(bits),
        time:
          kind === 'uuid-v7'
            ? timeOfUuidV7(first)
            : kind === 'ulid'
              ? timeOfUlid(first)
              : undefined,
      },
      draw: this.#state.draw + 1,
    });
  }

  #ensureGenerators(): Generators {
    if (this.#generators === undefined) {
      const source = this.#deps.createSource();
      this.#generators = {
        v4: new UuidV4Generator(source),
        v7: new UuidV7Generator(source),
        ulid: new UlidGenerator(source),
        nanoid: new NanoIdGenerator(new UniformPicker(source)),
      };
    }
    return this.#generators;
  }

  #nextOf(generators: Generators): () => string {
    const { kind, uuid, ulid, nanoid } = this.#state;
    switch (kind) {
      case 'uuid-v4':
        return () => formatUuid(generators.v4.next(), uuid);
      case 'uuid-v7':
        return () => formatUuid(generators.v7.next(this.#deps.now()), uuid);
      case 'ulid':
        return () => {
          const id = generators.ulid.next(this.#deps.now());
          return ulid.lowercase ? id.toLowerCase() : id;
        };
      case 'nanoid':
        return () => generators.nanoid.next(nanoid);
    }
  }

  #bits(): number {
    switch (this.#state.kind) {
      case 'uuid-v4':
        return UUID_V4_RANDOM_BITS;
      case 'uuid-v7':
        return UUID_V7_RANDOM_BITS;
      case 'ulid':
        return ULID_RANDOM_BITS;
      case 'nanoid':
        return nanoIdBits(this.#state.nanoid);
    }
  }

  #set(change: Partial<UniqueIdsState>): void {
    this.#state = { ...this.#state, ...change };
    for (const listener of this.#listeners) {
      listener();
    }
  }
}
