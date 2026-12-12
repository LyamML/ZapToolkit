import { ZapError } from '../shared/ZapError';

/** Why a text gives no date (spec § 2.8). The page turns each into one sentence. */
export type DateErrorCode =
  /** E1, E6: neither a date, a timestamp nor a relative expression of the list. */
  | 'unrecognised'
  /** E2: a day the month does not have: `year`, `month`, `day`. */
  | 'invalid-day'
  /** E2: a month past 12 (or 0): `month`. */
  | 'invalid-month'
  /** E2: an hour, minute or second out of range: `time`, as written. */
  | 'invalid-time'
  /** E2: an ISO week the year does not have: `year`, `week`. */
  | 'invalid-week'
  /** E2: an ordinal day the year does not have: `year`, `day`. */
  | 'invalid-day-of-year'
  /** E3: a year on two digits: `year`, the full year it most likely means. */
  | 'two-digit-year'
  /** E4: 20 digits or more. */
  | 'too-many-digits'
  /** E5: outside the range of Temporal. */
  | 'out-of-range'
  /** E7: more than the length limit. */
  | 'too-long'
  /** A time zone written in brackets that does not exist: `zone`. */
  | 'unknown-zone'
  /** An offset no zone can have (`+25:00`, `+99:99`): `offset`, as written. */
  | 'invalid-offset'
  /** An offset and a zone that disagree (RFC 9557): `offset`, `zone`. */
  | 'offset-mismatch';

export interface DateErrorDetails {
  readonly year?: number;
  readonly month?: number;
  readonly day?: number;
  readonly week?: number;
  readonly time?: string;
  readonly zone?: string;
  readonly offset?: string;
}

/** Raised by the readers; `DateReader.read` turns it into an outcome. */
export class DateError extends ZapError {
  declare readonly code: DateErrorCode;
  readonly details: DateErrorDetails;

  constructor(code: DateErrorCode, details: DateErrorDetails = {}) {
    super(`Dates: ${code}`, code);
    this.details = details;
  }
}
