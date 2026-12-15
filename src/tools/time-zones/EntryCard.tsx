import { useId } from 'react';

import { ZoneNames } from '../../engines/dates/zones/ZoneNames';
import { TIME_ZONE_LIMITS } from '../../engines/time-zones/TimeZoneLimits';
import { Icon } from '../../ui/icons';
import type { TimeZonesTexts } from './texts';
import type { TimeZonesSession, TimeZonesState } from './TimeZonesSession';

interface EntryCardProps {
  readonly session: TimeZonesSession;
  readonly state: TimeZonesState;
  readonly t: TimeZonesTexts;
}

/** « Maintenant », the date, the time and the zone they are read in, then what to know about them. */
export function EntryCard({ session, state, t }: EntryCardProps): React.JSX.Element {
  const id = useId();
  const { locale, mode, status, note } = state;
  const city = ZoneNames.cityOf(state.reference, locale);
  const problem =
    status === 'invalid'
      ? t.entry.invalid
      : status === 'out-of-range'
        ? t.entry.outOfRange(TIME_ZONE_LIMITS.firstYear, TIME_ZONE_LIMITS.lastYear)
        : undefined;
  const noteText = note === undefined ? undefined : t.entry[note](state.time, city);

  return (
    <section className="tz-card tz-entry" aria-label={t.entry.title}>
      <div className="tz-fields">
        <div className="tz-field">
          <label className="tz-label" htmlFor={`${id}-date`}>
            {t.entry.date}
          </label>
          <input
            id={`${id}-date`}
            className="tz-input"
            type="date"
            value={state.date}
            min={`${String(TIME_ZONE_LIMITS.firstYear)}-01-01`}
            max={`${String(TIME_ZONE_LIMITS.lastYear)}-12-31`}
            aria-invalid={problem === undefined ? undefined : true}
            aria-describedby={problem === undefined ? undefined : `${id}-problem`}
            onChange={(event) => {
              session.setDate(event.target.value);
            }}
          />
        </div>
        <div className="tz-field">
          <label className="tz-label" htmlFor={`${id}-time`}>
            {t.entry.time}
          </label>
          <input
            id={`${id}-time`}
            className="tz-input"
            type="time"
            value={state.time}
            aria-invalid={problem === undefined ? undefined : true}
            aria-describedby={problem === undefined ? undefined : `${id}-problem`}
            onChange={(event) => {
              session.setTime(event.target.value);
            }}
          />
        </div>
        <div className="tz-field tz-field-zone">
          <label className="tz-label" htmlFor={`${id}-zone`}>
            {t.entry.zone}
          </label>
          <span className="tz-select">
            <select
              id={`${id}-zone`}
              value={state.reference}
              onChange={(event) => {
                session.setReference(event.target.value);
              }}
            >
              {state.zones.map((zone) => {
                const name = ZoneNames.cityOf(zone, locale);
                return (
                  <option key={zone} value={zone}>
                    {zone === state.deviceZone ? t.entry.device(name) : name}
                  </option>
                );
              })}
            </select>
            <Icon name="chevron-down" size={16} />
          </span>
        </div>
        <button
          type="button"
          className={mode === 'now' ? 'btn btn-ink tz-now' : 'btn btn-ghost tz-now'}
          aria-pressed={mode === 'now'}
          onClick={() => {
            session.setNow();
          }}
        >
          {t.entry.now}
        </button>
      </div>
      {problem === undefined ? null : (
        <p className="tz-problem" id={`${id}-problem`} role="alert">
          {problem}
        </p>
      )}
      {noteText === undefined ? null : <p className="tz-note">{noteText}</p>}
    </section>
  );
}
