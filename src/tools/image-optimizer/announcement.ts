import type { Locale } from '../../app/i18n/Locale';
import { numbersFor } from './format';
import {
  finishedCount,
  isFresh,
  readyItems,
  shownItem,
  viewOf,
  type ImageItem,
  type OptimizerState,
} from './ImageOptimizerSession';
import { errorMessage, refusalSentence } from './messages';
import { FORMAT_NAMES, texts } from './texts';

/** The sentence under the comparison: the encoder loading, the work, a failure, a remark. */
export function statusOf(state: OptimizerState, item: ImageItem, locale: Locale): string {
  const t = texts[locale];
  if (state.preparing !== undefined) {
    return t.status.preparing(FORMAT_NAMES[state.preparing]);
  }
  if (item.status === 'running') {
    return t.status.working;
  }
  if (item.error !== undefined && item.status !== 'done') {
    return errorMessage(locale, item.error);
  }
  if (item.result?.kept === true) {
    return t.notes.kept;
  }
  const notes = [
    item.result?.animated === true ? t.notes.animated : '',
    item.result?.heavier === true ? t.notes.heavier : '',
  ];
  return notes.filter((note) => note !== '').join(' ');
}

/** One image: its status, or once done "298 KB, −89 %" and its remark. */
function singleAnnouncement(state: OptimizerState, item: ImageItem, locale: Locale): string {
  const status = statusOf(state, item, locale);
  const { result } = item;
  if (!isFresh(state, item) || result === undefined) {
    return status;
  }
  const numbers = numbersFor(locale);
  const sizes = `${numbers.bytes(result.bytes.length)}, ${numbers.gain(item.file.size, result.bytes.length)}`;
  return status === '' ? sizes : `${sizes}. ${status}`;
}

/** A batch, soberly: its start, every tenth of the way, then its summary. */
function batchAnnouncement(state: OptimizerState, locale: Locale): string {
  const t = texts[locale].batch;
  const numbers = numbersFor(locale);
  if (state.batch === 'running') {
    const total = state.runIds.length;
    const tenths = total === 0 ? 0 : Math.floor((finishedCount(state) / total) * 10);
    return tenths === 0 ? t.running : t.runningAt(numbers.percent(tenths * 10));
  }
  if (state.batch === 'cancelled') {
    return t.stopped;
  }
  const ready = readyItems(state);
  if (state.batch === 'done' && ready.length > 0) {
    const before = ready.reduce((total, item) => total + item.file.size, 0);
    const after = ready.reduce((total, item) => total + (item.result?.bytes.length ?? 0), 0);
    return `${t.summary(ready.length, numbers.number(ready.length))}, ${numbers.bytes(after)}, ${numbers.gain(before, after)}`;
  }
  return '';
}

export interface AnnouncementExtras {
  readonly exampleFailed: boolean;
  readonly zipError: string | undefined;
}

/**
 * The text of the one live region of the tool (spec § 6): it changes only when there is
 * something to say, so a screen reader hears the refusals, the result of one image, and the
 * start, progress by tenths and summary of a batch, not every line that moves.
 */
export function announcementOf(
  state: OptimizerState,
  locale: Locale,
  extras: AnnouncementExtras,
): string {
  const t = texts[locale];
  const parts: string[] = [];
  const view = viewOf(state);
  const shown = shownItem(state);
  if (view === 'empty') {
    parts.push(...state.refusals.map((error) => refusalSentence(locale, error)));
  } else if (view === 'single' && shown !== undefined) {
    parts.push(singleAnnouncement(state, shown, locale));
  } else {
    parts.push(batchAnnouncement(state, locale));
  }
  if (state.leftOut > 0) {
    parts.push(t.leftOut(numbersFor(locale).number(state.leftOut)));
  }
  if (extras.exampleFailed) {
    parts.push(t.empty.exampleFailed);
  }
  if (extras.zipError !== undefined) {
    parts.push(extras.zipError);
  }
  return parts.filter((part) => part !== '').join(' ');
}
