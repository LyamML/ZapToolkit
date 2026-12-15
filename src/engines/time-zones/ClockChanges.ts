import type { TemporalApi } from '../dates/TemporalProvider';

/** The wall clock of a zone on one side of a change. */
export interface ClockSide {
  readonly date: string;
  /** `02:00`. */
  readonly time: string;
  readonly offsetMinutes: number;
}

/** A moment when the clocks of a zone jump: summer time starts or ends, or a law changes. */
export interface ClockChange {
  /** The instant of the change, in UTC. */
  readonly instant: string;
  readonly before: ClockSide;
  readonly after: ClockSide;
  /** Minutes the clocks move: `60` forward, `-60` back. */
  readonly shiftMinutes: number;
}

/** A zone changes its clocks a few times a year at most; this stops a runaway loop. */
const MAX_CHANGES = 12;

const MINUTE_NS = 60_000_000_000;

/** The clock changes of a zone over a year, from the tz database Temporal reads. */
export class ClockChanges {
  constructor(private readonly temporal: TemporalApi) {}

  /** The changes in local year `year` of `zone`, in order. */
  of(zone: string, year: number): readonly ClockChange[] {
    const end = this.temporal.PlainDate.from({ year: year + 1, month: 1, day: 1 }).toZonedDateTime(
      zone,
    );
    let cursor = this.temporal.PlainDate.from({ year, month: 1, day: 1 })
      .toZonedDateTime(zone)
      .subtract({ nanoseconds: 1 });
    const found: ClockChange[] = [];
    while (found.length < MAX_CHANGES) {
      const next = cursor.getTimeZoneTransition('next');
      if (next === null || this.temporal.ZonedDateTime.compare(next, end) >= 0) break;
      found.push(this.describe(next));
      cursor = next;
    }
    return found;
  }

  private describe(after: Temporal.ZonedDateTime): ClockChange {
    const before = after.subtract({ nanoseconds: 1 });
    return {
      instant: after.toInstant().toString(),
      // The clocks read the change time, 02:00, then jump: the last nanosecond before it plus one.
      before: side(before.toPlainDateTime().add({ nanoseconds: 1 }), before.offsetNanoseconds),
      after: side(after.toPlainDateTime(), after.offsetNanoseconds),
      shiftMinutes: (after.offsetNanoseconds - before.offsetNanoseconds) / MINUTE_NS,
    };
  }
}

/** The clock on one side of a change. */
function side(wall: Temporal.PlainDateTime, offsetNanoseconds: number): ClockSide {
  return {
    date: wall.toPlainDate().toString(),
    time: wall.toPlainTime().toString({ smallestUnit: 'minute' }),
    offsetMinutes: offsetNanoseconds / MINUTE_NS,
  };
}
