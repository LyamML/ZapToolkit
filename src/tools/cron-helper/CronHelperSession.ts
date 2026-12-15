import type { TemporalApi } from '../../engines/dates/TemporalProvider';
import { ZoneNames } from '../../engines/dates/zones/ZoneNames';
import {
  choiceOf,
  withField,
  type BuiltField,
  type FieldChoice,
} from '../../engines/cron/CronBuilder';
import { CronExpression, type CronParsed } from '../../engines/cron/CronExpression';
import { CronSchedule, type CronRuns } from '../../engines/cron/CronSchedule';
import type { Store } from '../../ui/store';

export const CRON_MODES = ['read', 'build'] as const;
export type CronMode = (typeof CRON_MODES)[number];

/** How many next runs can be listed. */
export const RUN_COUNTS = [5, 10, 20, 50] as const;
export type RunCount = (typeof RUN_COUNTS)[number];

export const BUILT_FIELDS = [
  'minute',
  'hour',
  'dayOfMonth',
  'month',
  'dayOfWeek',
] as const satisfies readonly BuiltField[];

/** Lines to start from, one click each. */
export const PRESETS = [
  '*/5 * * * *',
  '0 * * * *',
  '0 0 * * *',
  '30 8 * * 1-5',
  '0 9 1 * *',
  '0 3 * * 0',
] as const;

/** What the builder starts from when there is no line yet. */
const EVERY_MINUTE = '* * * * *';

export type Choices = Readonly<Record<BuiltField, FieldChoice>>;

export interface CronHelperState {
  readonly mode: CronMode;
  readonly line: string;
  /** The line read; undefined while it is blank. */
  readonly parsed: CronParsed | undefined;
  /** The time zone the next runs are read in: the device's at first. */
  readonly zone: string;
  readonly deviceZone: string;
  readonly count: RunCount;
  /** The moment the runs are listed from. */
  readonly from: Temporal.Instant;
  readonly runs: CronRuns | undefined;
  /** How each field of the line is picked; undefined when the builder cannot show it. */
  readonly choices: Choices | undefined;
}

/** Where "now" and the device's zone come from; tests give a fixed one. */
export interface Clock {
  instant(): Temporal.Instant;
  zone(): string;
}

type Inputs = Pick<CronHelperState, 'mode' | 'line' | 'zone' | 'count' | 'from'>;

/**
 * The cron tool: a line read and explained, its next runs in a time zone, and a builder that
 * writes it. Nothing is kept; the line never goes in the address.
 */
export class CronHelperSession implements Store<CronHelperState> {
  #state: CronHelperState;
  readonly #listeners = new Set<() => void>();
  readonly #schedule: CronSchedule;
  readonly #clock: Clock;
  readonly #deviceZone: string;
  #zones: readonly string[] | undefined;

  constructor(temporal: TemporalApi, mode: CronMode, clock?: Clock) {
    this.#schedule = new CronSchedule(temporal);
    this.#clock = clock ?? {
      instant: () => temporal.Now.instant(),
      zone: () => temporal.Now.timeZoneId(),
    };
    this.#deviceZone = ZoneNames.current(this.#clock.zone());
    this.#state = this.#stateOf({
      mode,
      line: mode === 'build' ? EVERY_MINUTE : '',
      zone: this.#deviceZone,
      count: 10,
      from: this.#clock.instant(),
    });
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  getState(): CronHelperState {
    return this.#state;
  }

  /** The zones the runs can be read in: the device's and UTC first. */
  zones(): readonly string[] {
    this.#zones ??= [...new Set([this.#deviceZone, 'UTC', ...ZoneNames.all()])];
    return this.#zones;
  }

  setMode(mode: CronMode): void {
    const line = mode === 'build' && this.#state.line.trim() === '' ? EVERY_MINUTE : undefined;
    this.#set(line === undefined ? { mode } : { mode, line });
  }

  setLine(line: string): void {
    this.#set({ line });
  }

  setZone(zone: string): void {
    if (!this.zones().includes(zone)) return;
    this.#set({ zone });
  }

  setCount(count: RunCount): void {
    this.#set({ count });
  }

  /** Picks one field anew in the builder; the rest of the line stays as written. */
  choose(field: BuiltField, choice: FieldChoice): void {
    const { parsed } = this.#state;
    if (parsed !== undefined && !parsed.ok) return;
    this.#set({ line: withField(parsed?.value, field, choice) });
  }

  /** Lists the runs again, from now. */
  refresh(): void {
    this.#set({ from: this.#clock.instant() });
  }

  clear(): void {
    this.#set({ line: this.#state.mode === 'build' ? EVERY_MINUTE : '' });
  }

  #stateOf(inputs: Inputs): CronHelperState {
    const parsed = inputs.line.trim() === '' ? undefined : CronExpression.parse(inputs.line);
    const cron = parsed?.ok === true ? parsed.value : undefined;
    const runs =
      cron === undefined
        ? undefined
        : this.#schedule.next(cron, { from: inputs.from, zone: inputs.zone, count: inputs.count });
    return {
      ...inputs,
      deviceZone: this.#deviceZone,
      parsed,
      runs,
      choices: choicesOf(parsed),
    };
  }

  #set(patch: Partial<Inputs>): void {
    const { mode, line, zone, count, from } = this.#state;
    this.#state = this.#stateOf({ mode, line, zone, count, from, ...patch });
    for (const listener of this.#listeners) listener();
  }
}

function choicesOf(parsed: CronParsed | undefined): Choices | undefined {
  if (parsed === undefined) return everyChoice();
  if (!parsed.ok || parsed.value.isReboot) return undefined;
  const cron = parsed.value;
  return {
    minute: choiceOf(cron.field('minute')),
    hour: choiceOf(cron.field('hour')),
    dayOfMonth: choiceOf(cron.field('dayOfMonth')),
    month: choiceOf(cron.field('month')),
    dayOfWeek: choiceOf(cron.field('dayOfWeek')),
  };
}

function everyChoice(): Choices {
  const every = { kind: 'every' } as const;
  return { minute: every, hour: every, dayOfMonth: every, month: every, dayOfWeek: every };
}
