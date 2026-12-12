import { DATE_LIMITS } from '../../engines/dates/DateLimits';
import { DateReader } from '../../engines/dates/DateReader';
import { DateFormats } from '../../engines/dates/output/DateFormats';
import type {
  DateLocale,
  DayMonthOrder,
  Disambiguation,
  DiscordStyle,
  ReadOutcome,
  Reading,
  UnitChoice,
} from '../../engines/dates/Reading';
import type { TemporalApi } from '../../engines/dates/TemporalProvider';
import { knowsZone } from '../../engines/dates/input/WallClock';
import { ZoneNames } from '../../engines/dates/zones/ZoneNames';
import type { Store } from '../../ui/store';

/** The list of other time zones, kept in the browser; `null` until the user changes it. */
export interface ZoneListStore {
  get(): readonly string[] | null;
  set(zones: readonly string[]): void;
}

export interface DateState {
  readonly text: string;
  readonly unit: UnitChoice;
  /** The order the user chose (A3); kept until the field is emptied. */
  readonly order: DayMonthOrder | undefined;
  readonly disambiguation: Disambiguation;
  /** The reading zone (spec 2.3, point 5): the device's at first. */
  readonly zone: string;
  readonly deviceZone: string;
  /** The zones under the results: the device's and UTC, then those the user added. */
  readonly zones: readonly string[];
  /** The Discord style the user picked, if any. */
  readonly discordStyle: DiscordStyle | undefined;
  readonly locale: DateLocale;
  readonly usRegion: boolean;
  /** "Now" when the text was last changed: « dans 2 semaines » does not move on its own. */
  readonly readAt: Temporal.Instant;
  /** "Now" for the relative line, refreshed every 30 seconds. */
  readonly tick: Temporal.Instant;
  readonly outcome: ReadOutcome;
  /**
   * Whether an error is shown (11): an error met while typing waits for a pause or for the
   * field to be left, and the last results stay meanwhile.
   */
  readonly errorShown: boolean;
  /** The last text that gave a date, kept while an error is not shown yet. */
  readonly lastReading: Reading | undefined;
}

/** Where "now" and the device's zone come from; tests give a fixed one. */
export interface Clock {
  instant(): Temporal.Instant;
  zone(): string;
}

export type AddZoneResult = 'added' | 'unknown' | 'already' | 'full';

const DEFAULT_STYLE: DiscordStyle = 'f';

/**
 * The state of the converter page, outside React: what is typed, how it is read, the
 * zones. Each change reads the field again (well under 5 ms, spec § 4).
 */
export class DateConverterSession implements Store<DateState> {
  private state: DateState;
  private readonly reader: DateReader;
  private readonly listeners = new Set<() => void>();
  private readonly clock: Clock;

  constructor(
    private readonly temporal: TemporalApi,
    private readonly store: ZoneListStore,
    settings: { readonly locale: DateLocale; readonly usRegion: boolean; readonly clock?: Clock },
  ) {
    this.reader = new DateReader(temporal);
    this.clock = settings.clock ?? {
      instant: () => temporal.Now.instant(),
      zone: () => temporal.Now.timeZoneId(),
    };
    const now = this.clock.instant();
    const deviceZone = ZoneNames.current(this.clock.zone());
    const state = {
      // Arrival: the page opens on now, in seconds, already converted (spec 2.1).
      text: DateFormats.seconds(now).split('.')[0] ?? '',
      unit: 'auto',
      order: undefined,
      disambiguation: 'earlier',
      zone: deviceZone,
      deviceZone,
      zones: this.validZones(store.get()) ?? unique([deviceZone, 'UTC']),
      discordStyle: undefined,
      locale: settings.locale,
      usRegion: settings.usRegion,
      readAt: now,
      tick: now,
    } as const;
    const outcome = this.read(state);
    this.state = {
      ...state,
      outcome,
      errorShown: outcome.status === 'error',
      lastReading: outcome.status === 'ok' ? outcome.reading : undefined,
    };
  }

  getState(): DateState {
    return this.state;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** The Discord style shown: the last one chosen or pasted with a tag, else `f` (13). */
  discordStyle(): DiscordStyle {
    return this.state.discordStyle ?? DEFAULT_STYLE;
  }

  /** Shows the error of the field: after a pause in typing, or when the field is left. */
  showError(): void {
    if (this.state.errorShown || this.state.outcome.status !== 'error') return;
    this.state = { ...this.state, errorShown: true };
    this.notify();
  }

  /** The zones the reading zone can be: the device's, UTC and the list, once each. */
  readingZones(): readonly string[] {
    const { deviceZone, zones, zone } = this.state;
    return unique([deviceZone, 'UTC', ...zones, zone]);
  }

  setText(text: string): void {
    const now = this.clock.instant();
    if (text.trim() === '') {
      // An emptied field forgets the choices made for the last text (A3, spec 2.5).
      this.update(
        { text, unit: 'auto', order: undefined, disambiguation: 'earlier', readAt: now, tick: now },
        'typing',
      );
      return;
    }
    this.update({ text, readAt: now, tick: now }, 'typing');
    // Only a pasted tag with its style changes the style (13).
    const { outcome } = this.state;
    const pasted =
      outcome.status === 'ok' && outcome.reading.source.kind === 'timestamp'
        ? outcome.reading.source.discord?.style
        : undefined;
    if (pasted !== undefined && pasted !== this.state.discordStyle) {
      this.state = { ...this.state, discordStyle: pasted };
      this.notify();
    }
  }

  /** « Maintenant » (A1): now in seconds, the unit back to Auto. */
  setNow(): void {
    const now = this.clock.instant();
    this.update({
      text: DateFormats.seconds(now).split('.')[0] ?? '',
      unit: 'auto',
      order: undefined,
      disambiguation: 'earlier',
      readAt: now,
      tick: now,
    });
  }

  setUnit(unit: UnitChoice): void {
    this.update({ unit });
  }

  /** « Lire 4 mars » (A3): the other order, for this text. */
  swapOrder(): void {
    const { outcome } = this.state;
    if (outcome.status !== 'ok' || outcome.reading.source.kind !== 'date') return;
    const used = outcome.reading.source.order?.used;
    if (used === undefined) return;
    this.update({ order: used === 'day-month' ? 'month-day' : 'day-month' });
  }

  /** « Prendre la seconde » (A7). */
  setDisambiguation(disambiguation: Disambiguation): void {
    this.update({ disambiguation });
  }

  setZone(zone: string): void {
    this.update({ zone });
  }

  setDiscordStyle(style: DiscordStyle): void {
    this.update({ discordStyle: style });
  }

  setLocale(locale: DateLocale, usRegion: boolean): void {
    if (locale === this.state.locale && usRegion === this.state.usRegion) return;
    this.update({ locale, usRegion });
  }

  /** The relative line counts from a fresh "now" (every 30 s, without being announced). */
  refresh(): void {
    this.state = { ...this.state, tick: this.clock.instant() };
    this.notify();
  }

  addZone(zone: string): AddZoneResult {
    const { zones } = this.state;
    if (!isNamedZone(this.temporal, zone)) return 'unknown';
    const named = ZoneNames.current(zone);
    if (zones.some((kept) => sameZone(kept, named))) return 'already';
    if (zones.length >= DATE_LIMITS.maxZones) return 'full';
    this.saveZones([...zones, named]);
    return 'added';
  }

  removeZone(zone: string): void {
    this.saveZones(this.state.zones.filter((kept) => kept !== zone));
  }

  private saveZones(zones: readonly string[]): void {
    this.store.set(zones);
    // The reading zone stays one of the offered ones.
    const zone =
      this.state.zone === this.state.deviceZone ||
      this.state.zone === 'UTC' ||
      zones.includes(this.state.zone)
        ? this.state.zone
        : this.state.deviceZone;
    this.update({ zones, zone });
  }

  private validZones(zones: readonly string[] | null): readonly string[] | null {
    if (zones === null) return null;
    const valid: string[] = [];
    for (const zone of zones) {
      const named = ZoneNames.current(zone);
      if (isNamedZone(this.temporal, named) && !valid.some((kept) => sameZone(kept, named))) {
        valid.push(named);
      }
    }
    return valid.slice(0, DATE_LIMITS.maxZones);
  }

  /**
   * Reads the field again. While typing, an error waits to be shown (11); a choice made
   * on the page (unit, order, zone) shows it at once.
   */
  private update(
    change: Partial<Omit<DateState, 'outcome' | 'errorShown' | 'lastReading'>>,
    cause: 'typing' | 'choice' = 'choice',
  ): void {
    const next = { ...this.state, ...change };
    const outcome = this.read(next);
    this.state = {
      ...next,
      outcome,
      errorShown: outcome.status === 'error' && cause === 'choice',
      lastReading: outcome.status === 'ok' ? outcome.reading : this.state.lastReading,
    };
    this.notify();
  }

  private read(state: Omit<DateState, 'outcome' | 'errorShown' | 'lastReading'>): ReadOutcome {
    return this.reader.read(state.text, {
      locale: state.locale,
      usRegion: state.usRegion,
      unit: state.unit,
      order: state.order,
      disambiguation: state.disambiguation,
      zone: state.zone,
      now: state.readAt,
    });
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}

function unique(zones: readonly string[]): readonly string[] {
  return [...new Set(zones)];
}

/** A zone with a name (an offset such as `+05:00` is not a place). */
function isNamedZone(temporal: TemporalApi, zone: string): boolean {
  return !/^[+-]/.test(zone) && knowsZone(temporal, zone);
}

/** Zone names compared as IANA does, without case. */
function sameZone(a: string, b: string): boolean {
  return ZoneNames.current(a).toLowerCase() === ZoneNames.current(b).toLowerCase();
}
