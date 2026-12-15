import type { TemporalApi } from '../../engines/dates/TemporalProvider';
import type { DateLocale } from '../../engines/dates/Reading';
import { knowsZone } from '../../engines/dates/input/WallClock';
import { ZoneNames } from '../../engines/dates/zones/ZoneNames';
import { ClockChanges, type ClockChange } from '../../engines/time-zones/ClockChanges';
import { MeetingPlanner, type MeetingPlan } from '../../engines/time-zones/MeetingPlanner';
import { TIME_ZONE_LIMITS } from '../../engines/time-zones/TimeZoneLimits';
import { ZoneClock, type ZoneMoment } from '../../engines/time-zones/ZoneClock';
import type { Store } from '../../ui/store';
import type { ZoneListStore } from './zoneStore';

/** The zones of a first visit, after the device's. */
const DEFAULT_ZONES = ['Europe/London', 'America/New_York', 'Asia/Tokyo'] as const;

/** Where "now" and the device's zone come from; tests give a fixed one. */
export interface Clock {
  instant(): Temporal.Instant;
  zone(): string;
}

export type AddZoneResult = 'added' | 'already' | 'full' | 'unknown';

export interface TimeZonesState {
  readonly locale: DateLocale;
  readonly deviceZone: string;
  /** The zones of the list, in the order shown. */
  readonly zones: readonly string[];
  /** The zone the date and time are read in. One of the list. */
  readonly reference: string;
  /** `now` follows the clock; `picked` keeps the date and time of the fields. */
  readonly mode: 'now' | 'picked';
  /** The fields: `2026-12-11` and `14:30`, as the inputs hold them. */
  readonly date: string;
  readonly time: string;
  /** The clock, refreshed by `tick`. */
  readonly now: Temporal.Instant;
  readonly status: 'ok' | 'invalid' | 'out-of-range';
  /** The picked time does not exist in the reference zone (`gap`) or happens twice. */
  readonly note: 'gap' | 'overlap' | undefined;
  readonly instant: Temporal.Instant | undefined;
  /** What each zone of the list says at that instant, in the order of the list. */
  readonly moments: readonly ZoneMoment[];
  readonly plan: MeetingPlan | undefined;
  /** The clock changes of the reference zone in the year of the date. */
  readonly changes:
    | { readonly zone: string; readonly year: number; readonly list: readonly ClockChange[] }
    | undefined;
}

type Fields = Pick<TimeZonesState, 'mode' | 'date' | 'time' | 'reference' | 'zones' | 'now'>;

/**
 * The state of the time zones page, outside React: the list of zones, the date and time
 * (or now), and what the planner and the clock changes say about them.
 */
export class TimeZonesSession implements Store<TimeZonesState> {
  private state: TimeZonesState;
  private readonly listeners = new Set<() => void>();
  private readonly clock: Clock;
  private readonly zoneClock: ZoneClock;
  private readonly planner: MeetingPlanner;
  private readonly changes: ClockChanges;
  /** The plan and the changes only change with their key: a tick of a second does not redo them. */
  private lastPlan: { readonly key: string; readonly plan: MeetingPlan } | undefined;
  private lastChanges:
    { readonly key: string; readonly changes: TimeZonesState['changes'] } | undefined;

  constructor(
    private readonly temporal: TemporalApi,
    private readonly store: ZoneListStore,
    settings: {
      readonly locale: DateLocale;
      readonly clock?: Clock;
      /** What the page opens on: now, or the time of now kept as a picked one. */
      readonly mode?: 'now' | 'picked';
    },
  ) {
    this.clock = settings.clock ?? {
      instant: () => temporal.Now.instant(),
      zone: () => temporal.Now.timeZoneId(),
    };
    this.zoneClock = new ZoneClock(temporal);
    this.planner = new MeetingPlanner(temporal);
    this.changes = new ClockChanges(temporal);
    const deviceZone = ZoneNames.current(this.clock.zone());
    const kept = this.known(store.get() ?? []);
    const zones = kept.length > 0 ? kept : this.known([deviceZone, ...DEFAULT_ZONES]);
    const reference = zones.includes(deviceZone) ? deviceZone : (zones[0] ?? deviceZone);
    const now = this.clock.instant();
    this.state = this.derive(
      { locale: settings.locale, deviceZone },
      { mode: 'now', date: '', time: '', reference, zones, now },
    );
    if (settings.mode === 'picked')
      this.state = this.derive(this.state, { ...this.state, mode: 'picked' });
  }

  getState(): TimeZonesState {
    return this.state;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  setLocale(locale: DateLocale): void {
    if (locale === this.state.locale) return;
    this.state = { ...this.state, locale };
    this.notify();
  }

  /** The clock moved on: follows it while the page shows now. */
  tick(): void {
    this.update({ now: this.clock.instant() });
  }

  setNow(): void {
    this.update({ mode: 'now', now: this.clock.instant() });
  }

  setDate(date: string): void {
    this.update({ mode: 'picked', date, time: this.state.time });
  }

  setTime(time: string): void {
    this.update({ mode: 'picked', date: this.state.date, time });
  }

  /** The planner's hour: the time of the slot, on the planned day. */
  pickSlot(index: number): void {
    const slot = this.state.plan?.slots[index];
    if (slot !== undefined) this.setTime(slot.time);
  }

  /** The zone the date and time are read in; the clock time is kept, not the instant. */
  setReference(zone: string): void {
    if (this.state.zones.includes(zone)) this.update({ reference: zone });
  }

  addZone(zone: string): AddZoneResult {
    const named = ZoneNames.current(zone);
    if (!this.knows(named)) return 'unknown';
    if (this.state.zones.includes(named)) return 'already';
    if (this.state.zones.length >= TIME_ZONE_LIMITS.maxZones) return 'full';
    this.setZones([...this.state.zones, named]);
    return 'added';
  }

  /** The last zone stays: the planner needs a reference. */
  removeZone(zone: string): void {
    const { zones, reference } = this.state;
    if (zones.length <= 1 || !zones.includes(zone)) return;
    const rest = zones.filter((other) => other !== zone);
    this.setZones(rest, zone === reference ? rest[0] : undefined);
  }

  /** One place up (`-1`) or down (`1`) in the list. */
  moveZone(zone: string, step: -1 | 1): void {
    const zones = [...this.state.zones];
    const from = zones.indexOf(zone);
    const to = from + step;
    if (from < 0 || to < 0 || to >= zones.length) return;
    [zones[from], zones[to]] = [zones[to] ?? zone, zones[from] ?? zone];
    this.setZones(zones);
  }

  private setZones(zones: readonly string[], reference?: string): void {
    this.store.set(zones);
    this.update({ zones, ...(reference === undefined ? {} : { reference }) });
  }

  private known(zones: readonly string[]): readonly string[] {
    const named = zones.map((zone) => ZoneNames.current(zone));
    return [...new Set(named)]
      .filter((zone) => this.knows(zone))
      .slice(0, TIME_ZONE_LIMITS.maxZones);
  }

  private knows(zone: string): boolean {
    return knowsZone(this.temporal, zone);
  }

  private update(change: Partial<Fields>): void {
    const { state } = this;
    this.state = this.derive(state, { ...state, ...change });
    this.notify();
  }

  /** Everything the page shows, from the fields. */
  private derive(
    base: Pick<TimeZonesState, 'locale' | 'deviceZone'>,
    fields: Fields,
  ): TimeZonesState {
    const { reference, zones, now } = fields;
    const wallNow = now.toZonedDateTimeISO(reference);
    const date = fields.mode === 'now' ? wallNow.toPlainDate().toString() : fields.date;
    const time =
      fields.mode === 'now'
        ? wallNow.toPlainTime().toString({ smallestUnit: 'minute' })
        : fields.time;
    const placed =
      fields.mode === 'now'
        ? ({ status: 'ok', instant: now, note: undefined } as const)
        : this.zoneClock.place(date, time, reference);
    const instant = placed.status === 'ok' ? placed.instant : undefined;
    return {
      ...base,
      ...fields,
      date,
      time,
      status: placed.status,
      note: placed.status === 'ok' ? placed.note : undefined,
      instant,
      moments:
        instant === undefined
          ? []
          : zones.map((zone) => this.zoneClock.moment(instant, zone, reference)),
      plan: instant === undefined ? undefined : this.planFor(reference, zones, instant),
      changes: instant === undefined ? undefined : this.changesFor(reference, instant),
    };
  }

  private planFor(
    reference: string,
    zones: readonly string[],
    instant: Temporal.Instant,
  ): MeetingPlan {
    const day = instant.toZonedDateTimeISO(reference).toPlainDate().toString();
    const minute = instant.round({ smallestUnit: 'minute', roundingMode: 'floor' }).toString();
    const key = [reference, ...zones, day, minute].join('|');
    if (this.lastPlan?.key !== key) {
      this.lastPlan = { key, plan: this.planner.plan(reference, zones, day, instant) };
    }
    return this.lastPlan.plan;
  }

  private changesFor(reference: string, instant: Temporal.Instant): TimeZonesState['changes'] {
    const year = instant.toZonedDateTimeISO(reference).year;
    const key = `${reference}|${String(year)}`;
    if (this.lastChanges?.key !== key) {
      this.lastChanges = {
        key,
        changes: { zone: reference, year, list: this.changes.of(reference, year) },
      };
    }
    return this.lastChanges.changes;
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}
