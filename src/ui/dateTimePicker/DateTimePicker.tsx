import { useEffect, useRef, useState, type RefObject } from 'react';

import type { Locale } from '../../app/i18n/Locale';
import { useLocale } from '../../app/i18n/LocaleContext';
import { useMessages } from '../../app/i18n/translations';
import { Icon } from '../icons';
import { lockPageScroll } from '../lockPageScroll';
import { useModalDialog } from '../useModalDialog';
import { monthTitle, weekdays } from './calendarNames';
import { CivilDateTime } from './CivilDate';
import { pickerMessages, type PickerTexts } from './messages';
import { cellClasses, gridLabel, gridRows, keyMove } from './pickerGrid';
import { DEFAULT_RANGE, PickerState, type CalendarRange } from './PickerState';
import { placement } from './placement';
import { TimeField } from './TimeField';

export interface DateTimePickerProps {
  readonly open: boolean;
  /** The value it opens on, `YYYY-MM-DDTHH:mm[:ss]`; now when missing or unreadable. */
  readonly value: string | undefined;
  /** The button that opens it: the window is drawn under it (above it when short of room). */
  readonly anchor: RefObject<HTMLElement | null>;
  /** « Valider »: the value chosen, `YYYY-MM-DDTHH:mm:ss`. The picker then closes. */
  readonly onApply: (value: string) => void;
  /** Escape, a click outside, or after « Valider ». */
  readonly onClose: () => void;
  /** Now, as a wall time: today's ring and « Maintenant ». The device's clock by default. */
  readonly now?: () => CivilDateTime;
  /** The days offered; years 1 to 9999 by default. */
  readonly range?: CalendarRange;
}

function deviceNow(): CivilDateTime {
  return CivilDateTime.fromLocalDate(new Date());
}

/**
 * Zap's own date and time picker (D-072 § 2), in place of the browser's, which cannot be
 * styled: a modal window anchored to its button on a computer, a sheet above the bottom
 * bar on a phone. A grid of days (Monday first), of months, or of years; the time in
 * three fields; « Maintenant » and « Valider ». Keyboard of the WAI-ARIA date picker
 * dialog: arrows, Home / End, PageUp / PageDown (Shift: a year), Enter or Space, Escape.
 */
export function DateTimePicker({
  open,
  value,
  anchor,
  onApply,
  onClose,
  now = deviceNow,
  range = DEFAULT_RANGE,
}: DateTimePickerProps): React.JSX.Element | null {
  const t = useMessages(pickerMessages);
  const dialog = useModalDialog({ open, onClose });

  // After the window opened (the hook above): place it, give the focus to the day, and
  // hold the page still behind it, so that the window stays by its button.
  useEffect(() => {
    const element = dialog.current;
    const button = anchor.current;
    if (!open || element === null) return undefined;
    const unlock = lockPageScroll();
    function place(): void {
      if (element === null || button === null) return;
      const { top, left } = placement({
        anchor: button.getBoundingClientRect(),
        width: element.offsetWidth,
        height: element.offsetHeight,
        viewWidth: document.documentElement.clientWidth,
        viewHeight: window.innerHeight,
      });
      element.style.setProperty('--dtp-top', `${String(top)}px`);
      element.style.setProperty('--dtp-left', `${String(left)}px`);
    }
    place();
    element.querySelector<HTMLElement>('[data-focused="true"]')?.focus();
    window.addEventListener('resize', place);
    return () => {
      unlock();
      window.removeEventListener('resize', place);
    };
  }, [open, anchor, dialog]);

  if (!open) return null;
  return (
    <dialog ref={dialog} className="dtp" aria-label={t.dialog} aria-modal="true">
      <PickerBody
        t={t}
        value={value}
        now={now}
        range={range}
        onApply={(chosen) => {
          onApply(chosen);
          onClose();
        }}
      />
    </dialog>
  );
}

interface PickerBodyProps {
  readonly t: PickerTexts;
  readonly value: string | undefined;
  readonly now: () => CivilDateTime;
  readonly range: CalendarRange;
  readonly onApply: (value: string) => void;
}

/** The inside of the window, mounted at each opening: its state starts afresh. */
function PickerBody({ t, value, now, range, onApply }: PickerBodyProps): React.JSX.Element {
  const locale = useLocale();
  const [today] = useState(() => now().date);
  const [state, setState] = useState(() =>
    PickerState.open(
      (value === undefined ? undefined : CivilDateTime.parse(value)) ?? now(),
      range,
    ),
  );
  // Set by the keyboard and by a change of grid: the focus follows the focused cell.
  const followFocus = useRef(false);
  const grid = useRef<HTMLDivElement>(null);

  // Escape on the month or year grid goes back to the days. A listener on the grid itself:
  // it runs before the window's own, which would close the picker.
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  });
  useEffect(() => {
    const element = grid.current;
    if (element === null) return undefined;
    function handleEscape(event: KeyboardEvent): void {
      if (event.key !== 'Escape' || stateRef.current.view === 'days') return;
      event.preventDefault();
      event.stopPropagation();
      followFocus.current = true;
      setState(stateRef.current.showDays());
    }
    element.addEventListener('keydown', handleEscape);
    return () => {
      element.removeEventListener('keydown', handleEscape);
    };
  }, []);

  useEffect(() => {
    if (!followFocus.current) return;
    followFocus.current = false;
    grid.current?.querySelector<HTMLElement>('[data-focused="true"]')?.focus();
  }, [state]);

  function moveTo(next: PickerState): void {
    followFocus.current = true;
    setState(next);
  }

  function apply(): void {
    onApply(state.value.toString());
  }

  function handleGridKey(event: React.KeyboardEvent<HTMLDivElement>): void {
    const next = keyMove(state, event.key, event.shiftKey);
    if (next === undefined) return;
    event.preventDefault();
    moveTo(next);
  }

  const { view, focused } = state;
  const steps = STEP_LABELS[view];
  return (
    <div className="dtp-body">
      <div className="dtp-head">
        <StepButton
          label={t[steps.previous]}
          icon="chevron-left"
          enabled={state.canGo(-1)}
          onClick={() => {
            setState(state.step(-1));
          }}
        />
        <h2 className="dtp-title" aria-live="polite">
          {view === 'years' ? (
            <span className="dtp-title-text">
              {`${String(state.yearPage().first)} – ${String(state.yearPage().last)}`}
            </span>
          ) : (
            <button
              type="button"
              className="dtp-title-button"
              onClick={() => {
                moveTo(view === 'days' ? state.showMonths() : state.showYears());
              }}
            >
              {view === 'days'
                ? monthTitle(locale, focused.year, focused.month)
                : String(focused.year)}
              <span className="visually-hidden">
                {`, ${view === 'days' ? t.chooseMonth : t.chooseYear}`}
              </span>
              <Icon name="chevron-down" size={16} />
            </button>
          )}
        </h2>
        <StepButton
          label={t[steps.next]}
          icon="chevron-right"
          enabled={state.canGo(1)}
          onClick={() => {
            setState(state.step(1));
          }}
        />
      </div>
      {/* eslint-disable-next-line jsx-a11y/interactive-supports-focus -- its cells take the focus (roving tabindex) */}
      <div
        ref={grid}
        role="grid"
        className={`dtp-grid dtp-grid-${view}`}
        aria-label={gridLabel(state, locale)}
        onKeyDown={handleGridKey}
      >
        {view === 'days' ? <WeekdayHead locale={locale} /> : null}
        {gridRows(state, today, locale).map((row) => (
          <div key={row[0]?.key} role="row" className="dtp-row">
            {row.map((cell) => (
              // Keys bubble to the grid, which moves the focus (WAI-ARIA date picker).
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events
              <div
                role="gridcell"
                key={cell.key}
                className={cellClasses(cell)}
                tabIndex={cell.focused ? 0 : -1}
                data-focused={cell.focused ? 'true' : undefined}
                aria-label={cell.name}
                aria-selected={cell.selected ? true : undefined}
                aria-current={cell.today ? 'date' : undefined}
                aria-disabled={cell.disabled ? true : undefined}
                onClick={() => {
                  if (!cell.disabled) moveTo(cell.pick(state));
                }}
              >
                <span aria-hidden="true">{cell.text}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="dtp-time" role="group" aria-label={t.time}>
        <span className="dtp-time-label" aria-hidden="true">
          {t.time}
        </span>
        <span className="dtp-time-fields">
          {(['hour', 'minute', 'second'] as const).map((part, index) => (
            <span key={part} className="dtp-time-part">
              {index > 0 ? (
                <span className="dtp-time-sep" aria-hidden="true">
                  :
                </span>
              ) : null}
              <TimeField
                part={part}
                label={t[TIME_LABELS[part]]}
                value={state.value[part]}
                onChange={(next) => {
                  setState(state.setTime(part, next));
                }}
                onEnter={apply}
              />
            </span>
          ))}
        </span>
      </div>
      <div className="dtp-foot">
        <button
          type="button"
          className="btn btn-ghost btn-small"
          onClick={() => {
            setState(state.setNow(now()));
          }}
        >
          {t.now}
        </button>
        <button type="button" className="btn btn-accent btn-small" onClick={apply}>
          {t.apply}
        </button>
      </div>
    </div>
  );
}

const STEP_LABELS = {
  days: { previous: 'previousMonth', next: 'nextMonth' },
  months: { previous: 'previousYear', next: 'nextYear' },
  years: { previous: 'previousYears', next: 'nextYears' },
} as const;

const TIME_LABELS = { hour: 'hours', minute: 'minutes', second: 'seconds' } as const;

function StepButton({
  label,
  icon,
  enabled,
  onClick,
}: {
  readonly label: string;
  readonly icon: 'chevron-left' | 'chevron-right';
  readonly enabled: boolean;
  readonly onClick: () => void;
}): React.JSX.Element {
  // aria-disabled, not disabled: the button keeps the focus at the end of the range.
  return (
    <button
      type="button"
      className="icon-button dtp-step"
      aria-label={label}
      title={label}
      aria-disabled={enabled ? undefined : true}
      onClick={() => {
        if (enabled) onClick();
      }}
    >
      <Icon name={icon} size={20} />
    </button>
  );
}

function WeekdayHead({ locale }: { readonly locale: Locale }): React.JSX.Element {
  return (
    <div role="row" className="dtp-row dtp-weekdays">
      {weekdays(locale).map((day) => (
        <span key={day.long} role="columnheader" aria-label={day.long}>
          {day.short}
        </span>
      ))}
    </div>
  );
}
