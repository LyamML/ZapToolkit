import { useEffect, useId, useRef, useState } from 'react';

import { DATE_LIMITS } from '../../engines/dates/DateLimits';
import type { DateLocale, ReadingNote, UnitChoice } from '../../engines/dates/Reading';
import { DateFormats } from '../../engines/dates/output/DateFormats';
import { ZoneNames } from '../../engines/dates/zones/ZoneNames';
import { CivilDate, CivilDateTime } from '../../ui/dateTimePicker/CivilDate';
import { DateTimePicker } from '../../ui/dateTimePicker/DateTimePicker';
import { Icon } from '../../ui/icons';
import type { DateConverterSession, DateState } from './DateConverterSession';
import { EXAMPLES } from './locale';
import { ERROR_DELAY_MS, shownReading } from './shownReading';
import { dayMonthName, errorText, noteText, readAsText } from './messages';
import type { DateTexts } from './texts';

const UNITS: readonly UnitChoice[] = ['auto', 's', 'ms', 'us', 'ns'];
const UNIT_SHORT: Readonly<Record<UnitChoice, string>> = {
  auto: 'Auto',
  s: 's',
  ms: 'ms',
  us: 'µs',
  ns: 'ns',
};

interface EntryCardProps {
  readonly session: DateConverterSession;
  readonly state: DateState;
  readonly t: DateTexts;
  readonly narrow: boolean;
  readonly fieldRef: React.RefObject<HTMLInputElement | null>;
}

/** The wall time of an instant in a zone, as the calendar holds it. */
function wallTime(instant: Temporal.Instant, zone: string): CivilDateTime {
  const wall = instant.toZonedDateTimeISO(zone).toPlainDateTime();
  return CivilDateTime.of(
    CivilDate.of(wall.year, wall.month, wall.day),
    wall.hour,
    wall.minute,
    wall.second,
  );
}

/** The value the calendar opens on: the date read, when it has a four-digit year; else now. */
function pickerValue(state: DateState): string | undefined {
  if (state.outcome.status !== 'ok') return undefined;
  const wall = wallTime(state.outcome.reading.instant, state.zone);
  return wall.date.year < 1 || wall.date.year > 9999 ? undefined : wall.toString();
}

/**
 * The field, its unit, « Maintenant » and the calendar, then « Lu comme » with the
 * reading zone, and the notes or the error (spec § 3).
 */
export function EntryCard({
  session,
  state,
  t,
  narrow,
  fieldRef,
}: EntryCardProps): React.JSX.Element {
  const id = useId();
  const fieldId = `${id}-field`;
  const errorId = `${id}-error`;
  const notesId = `${id}-notes`;
  const calendarButton = useRef<HTMLButtonElement>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const { outcome, locale } = state;
  const waiting = outcome.status === 'error' && !state.errorShown;
  const error = outcome.status === 'error' && state.errorShown ? outcome.error : undefined;

  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setTimeout(() => {
      session.showError();
    }, ERROR_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [waiting, state.text, session]);

  /** Now in the reading zone: today in the calendar, and its « Maintenant ». */
  function pickerNow(): CivilDateTime {
    return wallTime(session.now(), state.zone);
  }

  const calendar = (
    <>
      <button
        ref={calendarButton}
        type="button"
        className="icon-button icon-button-outlined dates-cal"
        aria-label={t.calendar}
        title={t.calendar}
        aria-haspopup="dialog"
        aria-expanded={pickerOpen}
        onClick={(event) => {
          // Safari does not focus a clicked button: the focus comes back to it on close.
          event.currentTarget.focus();
          setPickerOpen(true);
        }}
      >
        <Icon name="calendar" size={20} />
      </button>
      <DateTimePicker
        open={pickerOpen}
        value={pickerValue(state)}
        anchor={calendarButton}
        now={pickerNow}
        onApply={(value) => {
          session.setText(value);
        }}
        onClose={() => {
          setPickerOpen(false);
        }}
      />
    </>
  );

  const nowButton = (
    <button
      type="button"
      className="btn btn-ghost dates-now"
      onClick={() => {
        session.setNow();
      }}
    >
      <Icon name="clock" size={18} />
      {t.now}
    </button>
  );

  const units = (
    <div className="dates-units" role="radiogroup" aria-label={t.units}>
      {UNITS.map((unit) => (
        <label key={unit} title={t.unitNames[unit]}>
          <input
            type="radio"
            name={`${id}-unit`}
            checked={state.unit === unit}
            onChange={() => {
              session.setUnit(unit);
            }}
          />
          <span aria-hidden="true">{UNIT_SHORT[unit]}</span>
          <span className="visually-hidden">{t.unitNames[unit]}</span>
        </label>
      ))}
    </div>
  );

  const reading = shownReading(state);
  const readAs = reading === undefined ? undefined : readAsText(reading, state.zone, t, locale);
  const source = reading?.source;
  const alternative = source?.kind === 'date' ? source.order?.alternative : undefined;
  const notes = reading?.notes ?? [];
  const describedBy = [error !== undefined ? errorId : '', notes.length > 0 ? notesId : '']
    .filter((part) => part !== '')
    .join(' ');

  return (
    <section className="dates-card dates-entry" aria-label={t.entry}>
      <label className="dates-label" htmlFor={fieldId}>
        {t.field}
      </label>
      <div className="dates-row">
        <input
          id={fieldId}
          ref={fieldRef}
          className="dates-field"
          value={state.text}
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          maxLength={DATE_LIMITS.maxInputLength * 2}
          aria-invalid={error !== undefined ? true : undefined}
          aria-describedby={describedBy === '' ? undefined : describedBy}
          onChange={(event) => {
            session.setText(event.target.value);
          }}
          onBlur={() => {
            session.showError();
          }}
        />
        {narrow ? null : calendar}
      </div>
      {narrow ? (
        <>
          {units}
          <div className="dates-row dates-row-phone">
            {nowButton}
            {calendar}
          </div>
        </>
      ) : (
        <div className="dates-row">
          {units}
          {nowButton}
        </div>
      )}
      {/* Announced only when the kind of reading changes, not at each key (spec § 4). */}
      <p className="visually-hidden" role="status">
        {readAs?.announce ?? ''}
      </p>
      {readAs === undefined ? null : (
        <div className={waiting ? 'dates-read is-stale' : 'dates-read'}>
          <span className="dates-read-k">{t.readAs}</span>
          <b>{readAs.main}</b>
          {readAs.details.map((detail) => (
            <span key={detail} className="dates-muted">
              {detail}
            </span>
          ))}
          <span className="dates-sep" aria-hidden="true">
            ·
          </span>
          <ZoneSelect session={session} state={state} t={t} />
          {alternative === undefined ? null : (
            <button
              type="button"
              className="dates-text-btn dates-alt"
              onClick={() => {
                session.swapOrder();
              }}
            >
              {t.readOther(dayMonthName(locale, alternative.month, alternative.day))}
            </button>
          )}
        </div>
      )}
      {notes.length === 0 ? null : (
        <div id={notesId} className="dates-notes">
          {notes.map((note) => (
            <Note key={note.code} note={note} session={session} t={t} locale={locale} />
          ))}
        </div>
      )}
      {error !== undefined ? (
        <div className="dates-note is-error" id={errorId} role="alert">
          <Icon name="info" size={18} />
          <div>
            {errorText(error, t, locale)}
            {error.code === 'unrecognised' ? (
              <>
                {' '}
                {t.errors.examples}
                <br />
                {EXAMPLES[locale].map((example) => (
                  <button
                    key={example}
                    type="button"
                    className="dates-ex"
                    onClick={() => {
                      session.setText(example);
                      // The button goes with the error: the focus goes back to the field (14).
                      fieldRef.current?.focus();
                    }}
                  >
                    {example}
                  </button>
                ))}
              </>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}

function ZoneSelect({
  session,
  state,
  t,
}: Pick<EntryCardProps, 'session' | 'state' | 't'>): React.JSX.Element {
  const id = useId();
  return (
    <>
      <span className="dates-muted">{t.zone}</span>
      <span className="dates-zone">
        <label htmlFor={id} className="visually-hidden">
          {t.zoneLabel}
        </label>
        <select
          id={id}
          value={state.zone}
          onChange={(event) => {
            session.setZone(event.target.value);
          }}
        >
          {session.readingZones().map((zone) => (
            <option key={zone} value={zone}>
              {zone === state.deviceZone
                ? t.device(ZoneNames.cityOf(zone, state.locale))
                : ZoneNames.cityOf(zone, state.locale)}
            </option>
          ))}
        </select>
        <Icon name="chevron-down" size={16} />
      </span>
    </>
  );
}

function Note({
  note,
  session,
  t,
  locale,
}: {
  readonly note: ReadingNote;
  readonly session: DateConverterSession;
  readonly t: DateTexts;
  readonly locale: DateLocale;
}): React.JSX.Element {
  const other =
    note.code === 'overlap' ? (note.chosen === 'earlier' ? 'later' : 'earlier') : undefined;
  return (
    <div className="dates-note">
      <Icon name="info" size={18} />
      <div>
        {noteText(note, t, locale)}
        {note.code === 'overlap' && other !== undefined ? (
          <>
            <br />
            <button
              type="button"
              className="dates-text-btn dates-inline"
              onClick={() => {
                session.setDisambiguation(other);
              }}
            >
              {t.notes.takeOther(
                other,
                DateFormats.utcOffset(other === 'earlier' ? note.earlierOffset : note.laterOffset),
              )}
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}
