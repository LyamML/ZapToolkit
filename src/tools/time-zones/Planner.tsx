import { memo, useId, useMemo } from 'react';

import type { DateLocale } from '../../engines/dates/Reading';
import { ZoneNames } from '../../engines/dates/zones/ZoneNames';
import type { MeetingPlan } from '../../engines/time-zones/MeetingPlanner';
import type { TimeZonesTexts } from './texts';
import type { TimeZonesSession } from './TimeZonesSession';
import { plainDay } from './format';

interface PlannerProps {
  readonly session: TimeZonesSession;
  readonly plan: MeetingPlan;
  /** The reference zone and its date: given apart, so that a tick of the clock redraws nothing. */
  readonly reference: string;
  readonly date: string;
  readonly t: TimeZonesTexts;
  readonly locale: DateLocale;
}

/** `04` and a small `:30` for the zones whose offset has a half hour. */
function Hour({ time }: { readonly time: string }): React.JSX.Element {
  const minutes = time.slice(3);
  return (
    <>
      {time.slice(0, 2)}
      {minutes === '00' ? null : <sup>:{minutes}</sup>}
    </>
  );
}

/**
 * The meeting planner: one row per zone over the hours of one day of the reference zone.
 * Working hours are filled; the hours when every zone works are outlined, and a click on an
 * hour sets the time to it. Drawn once a minute, not each second.
 */
export const Planner = memo(function Planner({
  session,
  plan,
  reference,
  date,
  t,
  locale,
}: PlannerProps): React.JSX.Element {
  const id = useId();
  const city = ZoneNames.cityOf(reference, locale);
  const day = plainDay(date, locale);
  const everyone = useMemo(
    () =>
      plan.slots.map((_, index) => plan.rows.every((row) => row.cells[index]?.working === true)),
    [plan],
  );
  const shared = plan.shared;

  return (
    <section className="tz-card" aria-labelledby={`${id}-title`}>
      <h2 className="tz-head" id={`${id}-title`}>
        {t.planner.title}
      </h2>
      <p className="tz-plain tz-shared">
        {shared.length === 0
          ? t.planner.noShared
          : shared.map((run) => t.planner.shared(run.from, run.to, city)).join(' ')}
      </p>
      <div className="tz-scroll" role="region" aria-label={t.planner.caption(city, day)}>
        <table className="tz-plan">
          <caption className="visually-hidden">{t.planner.caption(city, day)}</caption>
          <thead>
            <tr>
              <th scope="col" className="tz-plan-zone">
                {t.planner.hours(city)}
              </th>
              {plan.slots.map((slot, index) => (
                <th
                  key={slot.instant}
                  scope="col"
                  className={`tz-hour${everyone[index] === true ? ' is-all' : ''}${plan.selected === index ? ' is-picked' : ''}`}
                >
                  <button
                    type="button"
                    aria-label={t.planner.pick(slot.time)}
                    aria-pressed={plan.selected === index}
                    onClick={() => {
                      session.pickSlot(index);
                    }}
                  >
                    <Hour time={slot.time} />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {plan.rows.map((row) => (
              <tr key={row.zone}>
                <th scope="row" className="tz-plan-zone">
                  {ZoneNames.cityOf(row.zone, locale)}
                </th>
                {row.cells.map((cell, index) => (
                  <td
                    key={plan.slots[index]?.instant}
                    className={`tz-cell${cell.working ? ' is-work' : ''}${everyone[index] === true ? ' is-all' : ''}${plan.selected === index ? ' is-picked' : ''}`}
                  >
                    <Hour time={cell.time} />
                    {cell.dayShift === 0 ? null : (
                      <>
                        <sup aria-hidden="true" className="tz-shift">
                          {cell.dayShift > 0 ? '+' : '\u2212'}
                          {String(Math.abs(cell.dayShift))}
                        </sup>
                        <span className="visually-hidden">
                          , {cell.dayShift > 0 ? t.planner.nextDay : t.planner.previousDay}
                        </span>
                      </>
                    )}
                    {cell.working ? (
                      <span className="visually-hidden">, {t.planner.atWork}</span>
                    ) : null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="tz-legend">
        <li>
          <i className="tz-swatch is-work" aria-hidden="true" />
          {t.planner.legendWork}
        </li>
        <li>
          <i className="tz-swatch is-all" aria-hidden="true" />
          {t.planner.legendAll}
        </li>
        <li>
          <i className="tz-swatch is-picked" aria-hidden="true" />
          {t.planner.legendNow}
        </li>
      </ul>
      <p className="tz-plain tz-muted">{t.planner.hint}</p>
    </section>
  );
});
