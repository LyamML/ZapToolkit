import type { Reading } from '../Reading';
import type { TemporalApi } from '../TemporalProvider';
import type { InputReader, ReaderInput } from './InputReader';
import { readTime, TIME_PATTERN } from './TimeOfDay';
import { WallClock } from './WallClock';

const TIME_ALONE = new RegExp(`^${TIME_PATTERN}$`);

/**
 * A time alone (`14:30`, `9h`, `2:30 pm`): today at that time, in the reading zone. A
 * time that cannot be (`25:00`) says so (E2) rather than « not a date ».
 */
export class TimeReader implements InputReader {
  private readonly clock: WallClock;

  constructor(temporal: TemporalApi) {
    this.clock = new WallClock(temporal);
  }

  read({ folded, options }: ReaderInput): Reading | undefined {
    const parts = TIME_ALONE.exec(folded);
    if (parts === null) return undefined;
    const time = readTime(parts[1] ?? '');
    const today = options.now.toZonedDateTimeISO(options.zone);
    const wall = this.clock.dateTime(today, time);
    const placed = this.clock.place(wall, options.zone, options.disambiguation);
    return {
      ...placed,
      source: { kind: 'date', hasTime: true, zone: options.zone, timeOnly: true },
    };
  }
}
