import { useId, useRef } from 'react';

import { DateFormats } from '../../engines/dates/output/DateFormats';
import { ZoneNames } from '../../engines/dates/zones/ZoneNames';
import { TIME_ZONE_LIMITS } from '../../engines/time-zones/TimeZoneLimits';
import { Icon } from '../../ui/icons';
import { AddZone } from './AddZone';
import type { TimeZonesTexts } from './texts';
import type { TimeZonesSession, TimeZonesState } from './TimeZonesSession';

interface ZoneListProps {
  readonly session: TimeZonesSession;
  readonly state: TimeZonesState;
  readonly t: TimeZonesTexts;
  readonly onStatus: (message: string) => void;
}

/**
 * The zones of the list, each with its clock, its day, its offset and whether summer time
 * is on; they can be added, removed and put in order.
 */
export function ZoneList({ session, state, t, onStatus }: ZoneListProps): React.JSX.Element {
  const id = useId();
  const addButton = useRef<HTMLButtonElement>(null);
  const { locale, instant, zones, moments } = state;
  const seconds = state.mode === 'now';

  async function copy(): Promise<void> {
    if (instant === undefined) return;
    const lines = moments.map((moment) =>
      t.zones.copyLine(
        ZoneNames.cityOf(moment.zone, locale),
        DateFormats.day(instant, moment.zone, locale),
        DateFormats.clock(instant, moment.zone, locale, false),
        DateFormats.utcOffset(moment.offset),
      ),
    );
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      onStatus(t.zones.copied);
    } catch {
      onStatus(t.zones.copyFailed);
    }
  }

  function move(zone: string, step: -1 | 1): void {
    const from = zones.indexOf(zone);
    const to = from + step;
    if (to < 0 || to >= zones.length) return;
    session.moveZone(zone, step);
    onStatus(t.zones.moved(ZoneNames.cityOf(zone, locale), to + 1, zones.length));
  }

  return (
    <section className="tz-card" aria-labelledby={`${id}-title`}>
      <div className="tz-head-row">
        <h2 className="tz-head" id={`${id}-title`}>
          {t.zones.title}
        </h2>
        <button
          type="button"
          className="tz-text-btn"
          disabled={instant === undefined}
          onClick={() => {
            void copy();
          }}
        >
          <Icon name="copy" size={16} />
          {t.zones.copy}
        </button>
      </div>
      <ul className="tz-zones">
        {zones.map((zone, index) => {
          const city = ZoneNames.cityOf(zone, locale);
          const moment = moments[index];
          const reference = zone === state.reference;
          return (
            <li key={zone} className={reference ? 'tz-zone is-reference' : 'tz-zone'}>
              <span className="tz-where">
                <b>{city}</b>
                <small>
                  {zone}
                  {reference ? <span className="tz-badge">{t.zones.reference}</span> : null}
                </small>
              </span>
              <span className="tz-when">
                <span className="tz-clock">
                  {instant === undefined ? '—' : DateFormats.clock(instant, zone, locale, seconds)}
                </span>
                <small>
                  {instant === undefined ? '' : DateFormats.day(instant, zone, locale)}
                  {moment === undefined || moment.dayShift === 0 ? null : (
                    <span className="tz-badge is-shift">{t.zones.dayShift(moment.dayShift)}</span>
                  )}
                </small>
              </span>
              <span className="tz-offset">
                {moment === undefined ? null : (
                  <>
                    <span>
                      {t.zones.offsetName(
                        DateFormats.utcOffset(moment.offset),
                        moment.abbreviation,
                      )}
                    </span>
                    {moment.dst ? (
                      <span className="tz-badge is-summer">{t.zones.summer}</span>
                    ) : null}
                  </>
                )}
              </span>
              <span className="tz-actions">
                <button
                  type="button"
                  className="icon-button tz-icon"
                  aria-label={t.zones.moveUp(city)}
                  title={t.zones.moveUp(city)}
                  aria-disabled={index === 0 ? true : undefined}
                  onClick={() => {
                    move(zone, -1);
                  }}
                >
                  <Icon name="chevron-up" size={18} />
                </button>
                <button
                  type="button"
                  className="icon-button tz-icon"
                  aria-label={t.zones.moveDown(city)}
                  title={t.zones.moveDown(city)}
                  aria-disabled={index === zones.length - 1 ? true : undefined}
                  onClick={() => {
                    move(zone, 1);
                  }}
                >
                  <Icon name="chevron-down" size={18} />
                </button>
                <button
                  type="button"
                  className="icon-button tz-icon"
                  aria-label={t.zones.remove(city)}
                  title={t.zones.remove(city)}
                  aria-disabled={zones.length === 1 ? true : undefined}
                  onClick={() => {
                    if (zones.length === 1) {
                      onStatus(t.zones.lastZone);
                      return;
                    }
                    session.removeZone(zone);
                    onStatus(t.zones.removed(city));
                    addButton.current?.focus();
                  }}
                >
                  <Icon name="close" size={18} />
                </button>
              </span>
            </li>
          );
        })}
      </ul>
      <AddZone
        t={t}
        locale={locale}
        buttonRef={addButton}
        full={zones.length >= TIME_ZONE_LIMITS.maxZones}
        onAdd={(zone) => {
          const result = session.addZone(zone);
          if (result === 'added') onStatus(t.zones.added(ZoneNames.cityOf(zone, locale)));
          return result;
        }}
      />
    </section>
  );
}
