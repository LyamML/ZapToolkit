import type { Reading, ReadingNote, RelativeUnit } from '../Reading';
import type { TemporalApi } from '../TemporalProvider';
import { alternation, ONE_WORDS, own, RELATIVE_UNITS, RELATIVE_WORDS } from './DateWords';
import type { InputReader, ReaderInput } from './InputReader';
import { WallClock } from './WallClock';

const AMOUNT = `(\\d{1,9}|${ONE_WORDS.join('|')})`;
const UNIT = `(${alternation(RELATIVE_UNITS)})`;

/** The closed list of spec § 2.6, point 5, in French and English. */
const FORMS: readonly { readonly pattern: RegExp; readonly sign: 1 | -1 | 0 }[] = [
  { pattern: new RegExp(`^(?:dans|in) ${AMOUNT} ?${UNIT}$`), sign: 1 },
  { pattern: new RegExp(`^il y a ${AMOUNT} ?${UNIT}$`), sign: -1 },
  { pattern: new RegExp(`^${AMOUNT} ?${UNIT} ago$`), sign: -1 },
  // `+2 sem`, `-3 j`: the sign is read from the text.
  { pattern: new RegExp(`^([+-]) ?(\\d{1,9}) ?${UNIT}$`), sign: 0 },
];

/**
 * « maintenant », « hier », « dans 2 semaines », « 3 days ago », « +2 sem »… Counted on
 * the wall clock of the reading zone (`ZonedDateTime.add`): « dans 1 jour » keeps the
 * hour across a change of clocks. The day words (« demain ») mean that day at midnight.
 */
export class RelativeReader implements InputReader {
  private readonly clock: WallClock;

  constructor(temporal: TemporalApi) {
    this.clock = new WallClock(temporal);
  }

  read({ folded, options }: ReaderInput): Reading | undefined {
    // From the whole second: « maintenant » has no decimals to copy (spec 2.4).
    const start = options.now
      .round({ smallestUnit: 'second', roundingMode: 'floor' })
      .toZonedDateTimeISO(options.zone);
    const word = own(RELATIVE_WORDS, folded);
    if (word !== undefined) {
      if (!word.midnight) {
        return this.reading(start, 0, 'seconds', false, []);
      }
      const day = this.clock.inRange(() => start.add({ days: word.days }).startOfDay());
      return this.reading(day, word.days, 'days', true, []);
    }
    for (const { pattern, sign } of FORMS) {
      const parts = pattern.exec(folded);
      if (parts === null) continue;
      const [signText, amountText, unitText] =
        sign === 0 ? parts.slice(1) : ['', ...parts.slice(1)];
      const count = ONE_WORDS.includes(amountText ?? '') ? 1 : Number(amountText);
      const amount = (sign === 0 ? (signText === '-' ? -1 : 1) : sign) * count;
      const unit = own(RELATIVE_UNITS, unitText ?? '') ?? 'days';
      const end = this.clock.inRange(() => start.add({ [unit]: amount }));
      const notes: ReadingNote[] =
        (unit === 'months' || unit === 'years') && end.day !== start.day
          ? [{ code: 'month-end', day: start.day, taken: end.toPlainDate() }]
          : [];
      return this.reading(end, amount, unit, false, notes);
    }
    return undefined;
  }

  private reading(
    at: Temporal.ZonedDateTime,
    amount: number,
    unit: RelativeUnit,
    midnight: boolean,
    notes: readonly ReadingNote[],
  ): Reading {
    return { instant: at.toInstant(), source: { kind: 'relative', amount, unit, midnight }, notes };
  }
}
