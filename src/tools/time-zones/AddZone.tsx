import { useId, useMemo, useState, type SyntheticEvent } from 'react';

import type { DateLocale } from '../../engines/dates/Reading';
import { ZoneNames } from '../../engines/dates/zones/ZoneNames';
import { TIME_ZONE_LIMITS } from '../../engines/time-zones/TimeZoneLimits';
import { ZoneSearch } from '../../engines/time-zones/ZoneSearch';
import { Icon } from '../../ui/icons';
import type { TimeZonesTexts } from './texts';
import type { AddZoneResult } from './TimeZonesSession';

/** Built the first time somebody searches: it asks the browser for the zones of every country. */
let search: ZoneSearch | undefined;
function searcher(): ZoneSearch {
  search ??= ZoneSearch.forBrowser();
  return search;
}

interface AddZoneProps {
  readonly t: TimeZonesTexts;
  readonly locale: DateLocale;
  readonly onAdd: (zone: string) => AddZoneResult;
  readonly full: boolean;
  readonly buttonRef: React.RefObject<HTMLButtonElement | null>;
}

/** « Ajouter un fuseau »: a field that searches towns and countries, and the zones it finds. */
export function AddZone({ t, locale, onAdd, full, buttonRef }: AddZoneProps): React.JSX.Element {
  const id = useId();
  const [adding, setAdding] = useState(false);
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<string>();
  const found = useMemo(
    () => (adding ? searcher().find(typed, locale) : []),
    [adding, typed, locale],
  );

  function close(): void {
    setAdding(false);
    setTyped('');
    setProblem(undefined);
    requestAnimationFrame(() => buttonRef.current?.focus());
  }

  function add(zone: string): void {
    const result = onAdd(zone);
    if (result === 'added') close();
    else if (result === 'already') setProblem(t.add.already(ZoneNames.cityOf(zone, locale)));
    else if (result === 'full') setProblem(t.add.full(TIME_ZONE_LIMITS.maxZones));
  }

  function submit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    const first = found[0];
    if (first !== undefined) add(first.zone);
  }

  function onEscape(event: React.KeyboardEvent): void {
    if (event.key === 'Escape') close();
  }

  if (!adding) {
    return (
      <div className="tz-add">
        <button
          ref={buttonRef}
          type="button"
          className="btn btn-ghost btn-small"
          // aria-disabled, not disabled: the button keeps the focus when the list is full.
          aria-disabled={full ? true : undefined}
          aria-describedby={full ? `${id}-full` : undefined}
          onClick={() => {
            if (!full) setAdding(true);
          }}
        >
          <Icon name="plus" size={18} />
          {t.add.open}
        </button>
        {full ? (
          <span className="tz-muted" id={`${id}-full`}>
            {t.add.full(TIME_ZONE_LIMITS.maxZones)}
          </span>
        ) : null}
      </div>
    );
  }

  const query = typed.trim();
  const none = query !== '' && found.length === 0;
  return (
    <form className="tz-add tz-add-form" onSubmit={submit}>
      <label htmlFor={`${id}-search`} className="tz-label">
        {t.add.label}
      </label>
      <div className="tz-add-row">
        <input
          id={`${id}-search`}
          className="tz-input tz-search"
          type="search"
          value={typed}
          placeholder={t.add.placeholder}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          maxLength={60}
          // The form opens on the user's click: the field takes the focus.
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
          onKeyDown={onEscape}
          onChange={(event) => {
            setTyped(event.target.value);
            setProblem(undefined);
          }}
        />
        <button type="button" className="btn btn-ghost btn-small" onClick={close}>
          {t.add.cancel}
        </button>
      </div>
      {found.length === 0 ? null : (
        <ul className="tz-found" aria-label={t.add.results}>
          {found.map((result) => (
            <li key={result.zone}>
              <button
                type="button"
                className="tz-found-item"
                onKeyDown={onEscape}
                onClick={() => {
                  add(result.zone);
                }}
              >
                <span className="tz-found-name">{t.add.pick(result.city, result.country)}</span>
                <small>{result.zone}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className={none || problem !== undefined ? 'tz-problem' : 'visually-hidden'} role="status">
        {problem ?? (none ? t.add.none(query) : query === '' ? '' : t.add.count(found.length))}
      </p>
    </form>
  );
}
