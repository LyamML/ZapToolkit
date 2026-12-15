import type { TemporalApi } from '../dates/TemporalProvider';
import { TIME_ZONE_LIMITS } from './TimeZoneLimits';

/** One hour of the reference zone's day. */
export interface PlannerSlot {
  /** The reference zone's clock at the start of the slot, `14:00`. */
  readonly time: string;
  readonly instant: string;
}

/** What one zone's clock says during a slot. */
export interface PlannerCell {
  /** `09:30`: a zone with a half-hour offset starts its slots at :30. */
  readonly time: string;
  /** Calendar days from the planned day: `1` is the next day there. */
  readonly dayShift: number;
  /** Within working hours (9:00 to 18:00) where the zone is. */
  readonly working: boolean;
}

export interface PlannerRow {
  readonly zone: string;
  readonly cells: readonly PlannerCell[];
}

/** A stretch of the reference zone's day when every zone works, `from` to `to` (excluded). */
export interface SharedHours {
  readonly from: string;
  readonly to: string;
}

export interface MeetingPlan {
  readonly slots: readonly PlannerSlot[];
  readonly rows: readonly PlannerRow[];
  readonly shared: readonly SharedHours[];
  /** The slot holding the chosen instant, when it falls on the planned day. */
  readonly selected: number | undefined;
}

/**
 * The meeting planner: for each zone, its clock during every hour of one day of the
 * reference zone, the working hours, and when they all overlap. The day has 23 or 25 slots
 * where the reference zone changes its clocks.
 */
export class MeetingPlanner {
  constructor(private readonly temporal: TemporalApi) {}

  /** `date` is the reference zone's day, `2026-12-11`; `selected` is the instant to point at. */
  plan(
    reference: string,
    zones: readonly string[],
    date: string,
    selected?: Temporal.Instant,
  ): MeetingPlan {
    const day = this.temporal.PlainDate.from(date);
    const start = day.toZonedDateTime(reference);
    const end = day.add({ days: 1 }).toZonedDateTime(reference);
    const instants: Temporal.Instant[] = [];
    for (
      let slot = start;
      this.temporal.ZonedDateTime.compare(slot, end) < 0;
      slot = slot.add({ hours: 1 })
    ) {
      instants.push(slot.toInstant());
    }
    const rows = zones.map((zone) => ({
      zone,
      cells: instants.map((at) => cellOf(at, zone, day)),
    }));
    const slots = instants.map((at) => ({
      time: clockOf(at.toZonedDateTimeISO(reference)),
      instant: at.toString(),
    }));
    return {
      slots,
      rows,
      shared: sharedHours(rows, slots, clockOf(end)),
      selected: slotOf(instants, end.toInstant(), selected),
    };
  }
}

function clockOf(at: Temporal.ZonedDateTime): string {
  return at.toPlainTime().toString({ smallestUnit: 'minute' });
}

function cellOf(at: Temporal.Instant, zone: string, day: Temporal.PlainDate): PlannerCell {
  const local = at.toZonedDateTimeISO(zone);
  const minutes = local.hour * 60 + local.minute;
  return {
    time: clockOf(local),
    dayShift: local.toPlainDate().since(day, { largestUnit: 'days' }).days,
    working: minutes >= TIME_ZONE_LIMITS.workStart * 60 && minutes < TIME_ZONE_LIMITS.workEnd * 60,
  };
}

/** The last slot that starts at or before `selected`, when it is within the day. */
function slotOf(
  instants: readonly Temporal.Instant[],
  end: Temporal.Instant,
  selected: Temporal.Instant | undefined,
): number | undefined {
  if (selected === undefined || selected.epochNanoseconds >= end.epochNanoseconds) return undefined;
  const index = instants.findLastIndex((at) => at.epochNanoseconds <= selected.epochNanoseconds);
  return index < 0 ? undefined : index;
}

/** The runs of slots where every row works; a run ends when the next slot starts. */
function sharedHours(
  rows: readonly PlannerRow[],
  slots: readonly PlannerSlot[],
  endOfDay: string,
): readonly SharedHours[] {
  const runs: SharedHours[] = [];
  let from: string | undefined;
  slots.forEach((slot, index) => {
    const everyone = rows.every((row) => row.cells[index]?.working === true);
    if (everyone && from === undefined) from = slot.time;
    if (!everyone && from !== undefined) {
      runs.push({ from, to: slot.time });
      from = undefined;
    }
  });
  if (from !== undefined) runs.push({ from, to: endOfDay });
  return runs;
}
