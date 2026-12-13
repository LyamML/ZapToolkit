import type { Locale } from '../../app/i18n/Locale';
import { LOSS_SAMPLES, type Loss, type LossKind } from '../../engines/data/model/Loss';
import { formatSize, WorkshopMessages } from '../json-workshop/messages';
import type { DataNotice } from './DataFormatsSession';
import type { LossView, texts } from './texts';

export type DataTexts = (typeof texts)['en'];

/** Losses shown by name before "and N more". */
export const SHOWN_LOSSES = 3;

/** Losses that are not a loss: what Zap did on purpose (a note, not a loss). */
const INFORMATIVE: ReadonlySet<LossKind> = new Set(['type-guessed', 'yaml-boolean-word']);

/** The losses that are real ones, without the notes (the pill counts these). */
export function realLosses(losses: readonly Loss[]): readonly Loss[] {
  return losses.filter((loss) => !INFORMATIVE.has(loss.kind));
}

/** "a, b and c". */
function listOf(items: readonly string[], and: string): string {
  if (items.length < 2) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${and} ${items[items.length - 1] ?? ''}`;
}

/** What a loss message needs, written for the page. */
function viewOf(loss: Loss, t: DataTexts, limit: number): LossView {
  const shown = (items: readonly string[] | undefined) => (items ?? []).slice(0, limit);
  const breakdown = loss.breakdown ?? {};
  const parts = [
    breakdown.number === undefined ? '' : t.losses.numbers(breakdown.number),
    breakdown.boolean === undefined ? '' : t.losses.booleans(breakdown.boolean),
    breakdown.null === undefined ? '' : t.losses.nulls(breakdown.null),
  ].filter((part) => part !== '');
  const lines = shown(loss.where);
  return {
    count: loss.count,
    items: listOf(shown(loss.items), t.losses.and),
    breakdown: parts.join(', '),
    where:
      lines.length === 0
        ? ''
        : lines.length === 1
          ? t.losses.line(lines.join(''))
          : t.losses.lines(listOf(lines, t.losses.and)),
  };
}

/** The sentence of one loss: its first names and places, or all that are kept in the list. */
export function lossMessage(loss: Loss, t: DataTexts, detailed = false): string {
  return t.losses.kinds[loss.kind](viewOf(loss, t, detailed ? LOSS_SAMPLES : SHOWN_LOSSES));
}

/**
 * The line under the output (spec 2.7): at most three messages, then "and N more"; the
 * real losses start with "Lost on the way", what Zap did on purpose follows as a "Note".
 */
export function lossLine(losses: readonly Loss[], t: DataTexts): string {
  const lost = losses.filter((loss) => !INFORMATIVE.has(loss.kind));
  const informative = losses.filter((loss) => INFORMATIVE.has(loss.kind));
  const shown = lost.slice(0, SHOWN_LOSSES).map((loss) => lossMessage(loss, t));
  const more = lost.length - shown.length;
  const parts: string[] = [];
  if (lost.length > 0) {
    parts.push(
      `${t.losses.prefix}${shown.join(' ')}${more > 0 ? ` ${t.losses.others(more)}.` : ''}`,
    );
  }
  if (informative.length > 0) {
    parts.push(
      `${t.losses.notePrefix}${informative.map((loss) => lossMessage(loss, t)).join(' ')}`,
    );
  }
  return parts.join(' ');
}

/** The first line number of a ragged-row loss, for "See line 3". */
export function firstRaggedLine(losses: readonly Loss[]): number | undefined {
  const where = losses.find((loss) => loss.kind === 'ragged-row')?.where?.[0];
  const line = Number(/\d+/.exec(where ?? '')?.[0]);
  return Number.isInteger(line) && line > 0 ? line : undefined;
}

/**
 * The sentence of a failure; a source that does not read is told by its banner (position
 * first), by {@link invalidSourceText}.
 */
export function failureText(
  failure: DataNotice,
  t: DataTexts,
  locale: Locale,
  format: string,
): string {
  const details = 'details' in failure ? failure.details : {};
  const path = details.path ?? '';
  switch (failure.code) {
    case 'too-large':
      return t.failures.tooLarge(
        formatSize(details.bytes ?? 0, locale),
        formatSize(details.limit ?? 0, locale),
      );
    case 'too-deep':
      return t.failures.tooDeep;
    case 'too-many-cells':
      return t.failures.tooManyCells;
    case 'too-many-columns':
      return t.failures.tooManyColumns;
    case 'too-many-elements':
      return t.failures.tooManyElements;
    case 'line-too-long':
      return t.failures.lineTooLong;
    case 'alias-limit':
      return t.failures.aliasLimit;
    case 'anchor-limit':
      return t.failures.anchorLimit;
    case 'xml-entities':
      return t.failures.xmlEntities;
    case 'not-tabular':
      return t.failures.notTabular;
    case 'toml-root':
      return t.failures.tomlRoot;
    case 'toml-null':
      return t.failures.tomlNull(path);
    case 'not-representable':
      switch (details.unrepresentable) {
        case 'xml-character':
          return t.failures.xmlCharacter(details.character ?? '', path);
        case 'toml-character':
          return t.failures.tomlCharacter(details.character ?? '', path);
        case 'integer-range':
          return t.failures.integerRange(path);
        default:
          return t.failures.notRepresentable(path);
      }
    case 'output-too-large':
      return t.failures.outputTooLarge;
    case 'not-text':
      return t.failures.notText;
    case 'unknown-format':
      return t.failures.unknownFormat;
    case 'same-format':
      return t.failures.sameFormat;
    case 'forbidden-key':
      return t.failures.forbiddenKey(details.key ?? '');
    case 'header-conflict':
      return t.failures.headerConflict(details.key ?? '');
    case 'reader-unavailable':
      return t.failures.readerUnavailable(format);
    case 'timeout':
      return t.failures.timeout;
    case 'worker-failed':
      return t.failures.workerFailed;
    case 'no-worker':
      return t.failures.noWorker;
    case 'first-only':
      return t.failures.firstOnly;
    case 'not-utf8':
      return t.failures.notUtf8;
    case 'too-big-to-pass':
      return t.failures.tooBigToPass;
    case 'empty':
    case 'invalid-source':
    case 'superseded':
      return '';
  }
}

/** The place and the sentence of a source that does not read (E2). */
export function invalidSource(
  failure: DataNotice,
  t: DataTexts,
  locale: Locale,
):
  | {
      readonly title: string;
      readonly text: string;
      readonly line: number;
      readonly column: number;
    }
  | undefined {
  if (failure.code !== 'invalid-source' || !('details' in failure)) return undefined;
  const { position, reason, jsonIssue } = failure.details;
  if (position === undefined) return undefined;
  const text =
    jsonIssue !== undefined
      ? new WorkshopMessages(locale).issue(jsonIssue)
      : t.reasons[reason ?? 'json'];
  return {
    title: t.position(position.line, position.column),
    text,
    line: position.line,
    column: position.column,
  };
}
