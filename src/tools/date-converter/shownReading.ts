import type { Reading } from '../../engines/dates/Reading';
import type { DateState } from './DateConverterSession';

/** The pause in typing after which an error is shown (11). */
export const ERROR_DELAY_MS = 500;

/**
 * The reading the page shows: the field's, or while an error waits to be shown, the last
 * one that gave a date (greyed).
 */
export function shownReading(state: DateState): Reading | undefined {
  const { outcome } = state;
  if (outcome.status === 'ok') return outcome.reading;
  if (outcome.status === 'error' && !state.errorShown) return state.lastReading;
  return undefined;
}
