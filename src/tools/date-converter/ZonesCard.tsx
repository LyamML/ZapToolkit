import { useId, useRef, useState, type SyntheticEvent } from 'react';

import { DATE_LIMITS } from '../../engines/dates/DateLimits';
import { DateFormats } from '../../engines/dates/output/DateFormats';
import type { DateLocale } from '../../engines/dates/Reading';
import { ZoneNames } from '../../engines/dates/zones/ZoneNames';
import { Icon } from '../../ui/icons';
import type { AddZoneResult, DateConverterSession, DateState } from './DateConverterSession';
import { shownReading } from './shownReading';
import type { DateTexts } from './texts';

interface ZonesCardProps {
  readonly session: DateConverterSession;
  readonly state: DateState;
  readonly t: DateTexts;
  readonly locale: DateLocale;
  readonly copied: string | undefined;
  readonly onCopy: (key: string, text: string) => void;
}

/**
 * « Dans d'autres fuseaux » (spec 2.4): the same instant in each zone of the list, with
 * its offset; the list keeps 8 zones at most, added by town or IANA name.
 */
export function ZonesCard({
  session,
  state,
  t,
  locale,
  copied,
  onCopy,
}: ZonesCardProps): React.JSX.Element {
  const id = useId();
  const [adding, setAdding] = useState(false);
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<Exclude<AddZoneResult, 'added'>>();
  const addButton = useRef<HTMLButtonElement>(null);
  const instant = shownReading(state)?.instant;
  const full = state.zones.length >= DATE_LIMITS.maxZones;
  // Without a date the offset is today's.
  const offsetAt = instant ?? state.tick;

  function close(): void {
    setAdding(false);
    setTyped('');
    setProblem(undefined);
    requestAnimationFrame(() => addButton.current?.focus());
  }

  /** Escape closes the form from its field or its buttons. */
  function onEscape(event: React.KeyboardEvent): void {
    if (event.key === 'Escape') close();
  }

  function submit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    const zone = ZoneNames.find(typed, ZoneNames.all());
    const result = zone === undefined ? 'unknown' : session.addZone(zone);
    if (result === 'added') close();
    else setProblem(result);
  }

  const problemText =
    problem === undefined
      ? undefined
      : problem === 'full'
        ? t.zones.full(DATE_LIMITS.maxZones)
        : problem === 'already'
          ? t.zones.already
          : t.zones.unknown;

  return (
    <section className="dates-card" aria-labelledby={`${id}-title`}>
      <h2 className="dates-head" id={`${id}-title`}>
        {t.zones.title}
      </h2>
      <ul className="dates-zones">
        {state.zones.map((zone) => {
          const city = ZoneNames.cityOf(zone, locale);
          const small =
            zone === state.deviceZone ? t.zones.device : zone === 'UTC' ? t.zones.utc : zone;
          const key = `zone:${zone}`;
          return (
            <li key={zone} className="dates-zone-item">
              <span className="dates-city">
                <b>{city}</b>
                <small>{small}</small>
              </span>
              <span className="dates-off">
                {DateFormats.utcOffset(DateFormats.offsetAt(offsetAt, zone))}
              </span>
              <span className="dates-zval">
                {instant === undefined ? '—' : DateFormats.short(instant, zone, locale)}
              </span>
              <button
                type="button"
                className="icon-button dates-copy dates-zcopy"
                aria-label={t.zones.copy(city)}
                title={t.zones.copy(city)}
                disabled={instant === undefined}
                onClick={() => {
                  if (instant !== undefined) onCopy(key, DateFormats.isoOffset(instant, zone));
                }}
              >
                <Icon name={copied === key ? 'check' : 'copy'} size={18} />
              </button>
              <button
                type="button"
                className="icon-button dates-copy dates-zdel"
                aria-label={t.zones.remove(city)}
                title={t.zones.remove(city)}
                onClick={() => {
                  session.removeZone(zone);
                  addButton.current?.focus();
                }}
              >
                <Icon name="close" size={18} />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="dates-add">
        {adding ? (
          <form className="dates-add-form" onSubmit={submit}>
            <label htmlFor={`${id}-zone`} className="dates-label">
              {t.zones.field}
            </label>
            <div className="dates-row">
              <input
                id={`${id}-zone`}
                className="dates-add-field"
                list={`${id}-zones`}
                value={typed}
                placeholder={t.zones.placeholder}
                autoComplete="off"
                spellCheck={false}
                // The form opens on the user's click: the field takes the focus.
                // eslint-disable-next-line jsx-a11y/no-autofocus
                autoFocus
                aria-invalid={problem === undefined ? undefined : true}
                aria-describedby={problem === undefined ? undefined : `${id}-problem`}
                onKeyDown={onEscape}
                onChange={(event) => {
                  setTyped(event.target.value);
                  setProblem(undefined);
                }}
              />
              <datalist id={`${id}-zones`}>
                {ZoneNames.all().map((zone) => (
                  <option key={zone} value={zone}>
                    {ZoneNames.cityOf(zone, locale)}
                  </option>
                ))}
              </datalist>
              <button type="submit" className="btn btn-ink btn-small" onKeyDown={onEscape}>
                {t.zones.confirm}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={close}
                onKeyDown={onEscape}
              >
                {t.zones.cancel}
              </button>
            </div>
            {problemText === undefined ? null : (
              <p className="dates-problem" id={`${id}-problem`} role="alert">
                {problemText}
              </p>
            )}
          </form>
        ) : (
          <div className="dates-row">
            <button
              ref={addButton}
              type="button"
              className="btn btn-ghost btn-small"
              // aria-disabled, not disabled: the button keeps the focus after the eighth zone.
              aria-disabled={full ? true : undefined}
              aria-describedby={full ? `${id}-full` : undefined}
              onClick={() => {
                if (!full) setAdding(true);
              }}
            >
              <Icon name="plus" size={18} />
              {t.zones.add}
            </button>
            {full ? (
              <span className="dates-muted" id={`${id}-full`}>
                {t.zones.full(DATE_LIMITS.maxZones)}
              </span>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
