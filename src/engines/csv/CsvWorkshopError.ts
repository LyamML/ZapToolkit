import { ZapError } from '../shared/ZapError';

export type CsvWorkshopErrorCode =
  /** Nothing but white space (E1). */
  | 'empty'
  /** Over the size limit (E3): `bytes`, `limit`. */
  | 'too-large'
  /** E3: `limit`. */
  | 'too-many-cells'
  | 'too-many-columns'
  /** A record longer than the limit: `line`, `limit`. */
  | 'line-too-long'
  /** A file with null bytes and no UTF-16 mark (E4). */
  | 'not-text'
  /** An operation past its time limit (E5): the table did not change. */
  | 'timeout'
  /** The output would pass the limit: `limit`. */
  | 'output-too-large'
  /** A request about a table when none is open (the worker was restarted). */
  | 'no-table';

export interface CsvWorkshopErrorDetails {
  readonly bytes?: number;
  readonly limit?: number;
  readonly line?: number;
}

/** Error raised by the CSV workshop engine. The page turns its code into a sentence. */
export class CsvWorkshopError extends ZapError {
  declare readonly code: CsvWorkshopErrorCode;
  readonly details: CsvWorkshopErrorDetails;

  constructor(code: CsvWorkshopErrorCode, details: CsvWorkshopErrorDetails = {}) {
    super(`CSV workshop: ${code}`, code);
    this.details = details;
  }
}

/**
 * A clock an operation looks at every few thousand rows: past its time it stops by itself
 * (E5) and the worker, which keeps the file, goes on. `now` is given in tests.
 */
export class Deadline {
  private readonly end: number;

  constructor(
    ms: number,
    private readonly now: () => number = () => performance.now(),
  ) {
    this.end = now() + ms;
  }

  /** A deadline that never comes, for the steps that must finish (opening). */
  static none(): Deadline {
    return new Deadline(Number.POSITIVE_INFINITY);
  }

  /** @throws CsvWorkshopError `timeout` once the time is over. */
  check(): void {
    if (this.now() > this.end) throw new CsvWorkshopError('timeout');
  }
}
