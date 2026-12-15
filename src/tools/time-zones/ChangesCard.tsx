import { useId } from 'react';

import { DateFormats } from '../../engines/dates/output/DateFormats';
import type { DateLocale } from '../../engines/dates/Reading';
import { ZoneNames } from '../../engines/dates/zones/ZoneNames';
import { offsetOf, plainDay } from './format';
import type { TimeZonesTexts } from './texts';
import type { TimeZonesState } from './TimeZonesSession';

interface ChangesCardProps {
  readonly changes: NonNullable<TimeZonesState['changes']>;
  readonly t: TimeZonesTexts;
  readonly locale: DateLocale;
}

/** « Changements d'heure à Paris en 2026 »: when the clocks of the reference zone jump. */
export function ChangesCard({ changes, t, locale }: ChangesCardProps): React.JSX.Element {
  const id = useId();
  const city = ZoneNames.cityOf(changes.zone, locale);
  return (
    <section className="tz-card" aria-labelledby={`${id}-title`}>
      <h2 className="tz-head" id={`${id}-title`}>
        {t.changes.title(city, changes.year)}
      </h2>
      {changes.list.length === 0 ? (
        <p className="tz-plain">{t.changes.none(city, changes.year)}</p>
      ) : (
        <ul className="tz-changes">
          {changes.list.map((change) => {
            return (
              <li key={change.instant}>
                <b>{t.changes.kind[change.shiftMinutes > 0 ? 'forward' : 'back']}</b>
                <span>
                  {t.changes.line(
                    plainDay(change.before.date, locale),
                    change.before.time,
                    change.after.time,
                    t.changes.shift(change.shiftMinutes),
                  )}
                </span>
                <small>
                  {DateFormats.utcOffset(offsetOf(change.before.offsetMinutes))} →{' '}
                  {DateFormats.utcOffset(offsetOf(change.after.offsetMinutes))}
                </small>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
