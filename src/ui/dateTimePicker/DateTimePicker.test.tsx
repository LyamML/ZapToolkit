import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { CivilDateTime } from './CivilDate';
import { DateTimePicker } from './DateTimePicker';

const NOW = CivilDateTime.parse('2026-12-11T09:15:00');

function now(): CivilDateTime {
  if (NOW === undefined) throw new Error('No now');
  return NOW;
}

/** A button that opens the picker, and what « Valider » gave. */
function Harness({
  value,
  onApply,
}: {
  readonly value: string | undefined;
  readonly onApply: (value: string) => void;
}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={anchor}
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        Open
      </button>
      <DateTimePicker
        open={open}
        value={value}
        anchor={anchor}
        now={now}
        onApply={onApply}
        onClose={() => {
          setOpen(false);
        }}
      />
    </>
  );
}

async function setUp({
  value = '2026-12-14T14:32:08',
  locale = 'en',
}: { value?: string | undefined; locale?: Locale } = {}) {
  const user = userEvent.setup();
  const onApply = vi.fn();
  render(
    <LocaleContext.Provider value={locale}>
      <Harness value={value} onApply={onApply} />
    </LocaleContext.Provider>,
  );
  await user.click(screen.getByRole('button', { name: 'Open' }));
  return { user, onApply };
}

function dialog(): HTMLElement {
  return screen.getByRole('dialog');
}

function grid(): HTMLElement {
  return within(dialog()).getByRole('grid');
}

function cell(name: string | RegExp): HTMLElement {
  return within(grid()).getByRole('gridcell', { name });
}

describe('DateTimePicker', () => {
  it('opens on the value, its day chosen and focused, the month in the title', async () => {
    await setUp();
    expect(dialog()).toHaveAccessibleName('Pick a date and time');
    expect(dialog()).toHaveAttribute('aria-modal', 'true');
    expect(grid()).toHaveAccessibleName('December 2026');
    const day = cell('Monday, December 14, 2026');
    expect(day).toHaveFocus();
    expect(day).toHaveAttribute('aria-selected', 'true');
    expect(day).toHaveAttribute('tabindex', '0');
    expect(within(grid()).getAllByRole('gridcell')).toHaveLength(42);
    expect(
      within(grid())
        .getAllByRole('columnheader')
        .map((head) => head.textContent),
    ).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(screen.getByRole('spinbutton', { name: 'Hours' })).toHaveValue('14');
    expect(screen.getByRole('spinbutton', { name: 'Minutes' })).toHaveValue('32');
    expect(screen.getByRole('spinbutton', { name: 'Seconds' })).toHaveValue('08');
  });

  it('rings today, and greys the days of the months around', async () => {
    await setUp();
    expect(cell('Friday, December 11, 2026')).toHaveAttribute('aria-current', 'date');
    expect(cell('Monday, November 30, 2026')).toHaveClass('is-muted');
  });

  it('opens on now when it has no value, or one it cannot read', async () => {
    await setUp({ value: 'soon' });
    expect(cell('Friday, December 11, 2026')).toHaveFocus();
    expect(screen.getByRole('spinbutton', { name: 'Hours' })).toHaveValue('09');
  });

  it('chooses a day with a click and applies it with the time (nominal)', async () => {
    const { user, onApply } = await setUp();
    await user.click(cell('Saturday, December 19, 2026'));
    expect(cell('Saturday, December 19, 2026')).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onApply).toHaveBeenCalledWith('2026-12-19T14:32:08');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
  });

  it('moves with the keyboard and chooses with Enter (WAI-ARIA)', async () => {
    const { user, onApply } = await setUp();
    await user.keyboard('{ArrowRight}');
    expect(cell('Tuesday, December 15, 2026')).toHaveFocus();
    // Moving does not choose.
    expect(cell('Tuesday, December 15, 2026')).not.toHaveAttribute('aria-selected');
    await user.keyboard('{ArrowDown}');
    expect(cell('Tuesday, December 22, 2026')).toHaveFocus();
    await user.keyboard('{ArrowUp}{ArrowLeft}');
    expect(cell('Monday, December 14, 2026')).toHaveFocus();
    await user.keyboard('{End}');
    expect(cell('Sunday, December 20, 2026')).toHaveFocus();
    await user.keyboard('{Home}');
    expect(cell('Monday, December 14, 2026')).toHaveFocus();
    await user.keyboard('{PageDown}');
    expect(grid()).toHaveAccessibleName('January 2027');
    expect(cell('Thursday, January 14, 2027')).toHaveFocus();
    await user.keyboard('{Shift>}{PageUp}{/Shift}');
    expect(cell('Wednesday, January 14, 2026')).toHaveFocus();
    await user.keyboard('{PageUp}{Enter}');
    expect(cell('Sunday, December 14, 2025')).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowRight}[Space]');
    expect(cell('Monday, December 15, 2025')).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onApply).toHaveBeenCalledWith('2025-12-15T14:32:08');
  });

  it('steps a month with the arrows of the title', async () => {
    const { user } = await setUp();
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(grid()).toHaveAccessibleName('January 2027');
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(grid()).toHaveAccessibleName('November 2026');
  });

  it('jumps to a year and a month through the title (1970)', async () => {
    const { user, onApply } = await setUp();
    await user.click(
      screen.getByRole('button', { name: 'December 2026, choose the month and year' }),
    );
    expect(grid()).toHaveAccessibleName('2026');
    expect(cell('December 2026')).toHaveFocus();
    expect(cell('December 2026')).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('button', { name: '2026, choose the year' }));
    expect(grid()).toHaveAccessibleName('2021 – 2040');
    await user.click(screen.getByRole('button', { name: 'Previous years' }));
    await user.click(screen.getByRole('button', { name: 'Previous years' }));
    expect(grid()).toHaveAccessibleName('1981 – 2000');
    await user.click(screen.getByRole('button', { name: 'Previous years' }));
    await user.click(cell('1970'));
    expect(grid()).toHaveAccessibleName('1970');
    await user.click(cell('January 1970'));
    expect(grid()).toHaveAccessibleName('January 1970');
    await user.click(cell('Thursday, January 1, 1970'));
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(onApply).toHaveBeenCalledWith('1970-01-01T14:32:08');
  });

  it('runs the month and year grids with the keyboard (2038)', async () => {
    const { user } = await setUp();
    await user.click(screen.getByRole('button', { name: /choose the month and year/ }));
    await user.keyboard('{ArrowLeft}{ArrowUp}{ArrowDown}{ArrowRight}{PageDown}{PageUp}');
    expect(cell('December 2026')).toHaveFocus();
    await user.click(screen.getByRole('button', { name: /choose the year/ }));
    await user.keyboard(
      '{ArrowDown}{ArrowDown}{ArrowDown}{ArrowLeft}{ArrowLeft}{ArrowRight}{ArrowUp}',
    );
    expect(cell('2033')).toHaveFocus();
    await user.keyboard('{PageDown}');
    expect(cell('2053')).toHaveFocus();
    await user.keyboard(
      '{PageUp}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{Enter}',
    );
    expect(grid()).toHaveAccessibleName('2038');
    await user.keyboard(
      '{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}[Space]',
    );
    expect(grid()).toHaveAccessibleName('January 2038');
    expect(cell('Thursday, January 14, 2038')).toHaveFocus();
  });

  it('types the time, steps it with the arrows, and applies with Enter', async () => {
    const { user, onApply } = await setUp();
    const hours = screen.getByRole('spinbutton', { name: 'Hours' });
    await user.click(hours);
    await user.keyboard('07');
    expect(hours).toHaveAttribute('aria-valuenow', '7');
    const minutes = screen.getByRole('spinbutton', { name: 'Minutes' });
    await user.click(minutes);
    await user.keyboard('{ArrowUp}');
    expect(minutes).toHaveValue('33');
    await user.keyboard('{End}{ArrowUp}');
    expect(minutes).toHaveValue('00');
    await user.keyboard('{ArrowDown}');
    expect(minutes).toHaveValue('59');
    await user.keyboard('{Home}');
    const seconds = screen.getByRole('spinbutton', { name: 'Seconds' });
    await user.click(seconds);
    await user.keyboard('75');
    // 7 counts at once; 75 is too high: dropped, the field shows 07 again once left.
    expect(seconds).toHaveAttribute('aria-valuenow', '7');
    await user.tab();
    expect(seconds).toHaveValue('07');
    await user.click(seconds);
    await user.keyboard('5{Enter}');
    expect(onApply).toHaveBeenCalledWith('2026-12-14T07:00:05');
  });

  it('« Now » moves to now without applying', async () => {
    const { user, onApply } = await setUp({ value: '1999-05-05T05:05:05' });
    await user.click(screen.getByRole('button', { name: 'Now' }));
    expect(grid()).toHaveAccessibleName('December 2026');
    expect(cell('Friday, December 11, 2026')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('spinbutton', { name: 'Hours' })).toHaveValue('09');
    expect(onApply).not.toHaveBeenCalled();
  });

  it('closes with Escape without applying, the focus back on its button', async () => {
    const { user, onApply } = await setUp();
    await user.keyboard('{ArrowRight}{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
  });

  it('goes back to the days with Escape on the months or the years, then closes', async () => {
    const { user, onApply } = await setUp();
    await user.click(screen.getByRole('button', { name: /choose the month and year/ }));
    await user.keyboard('{Home}');
    expect(cell('October 2026')).toHaveFocus();
    await user.keyboard('{End}{Escape}');
    expect(grid()).toHaveAccessibleName('December 2026');
    expect(cell('Monday, December 14, 2026')).toHaveFocus();
    await user.click(screen.getByRole('button', { name: /choose the month and year/ }));
    await user.click(screen.getByRole('button', { name: /choose the year/ }));
    await user.keyboard('{End}{Escape}');
    expect(grid()).toHaveAccessibleName('December 2028');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(onApply).not.toHaveBeenCalled();
  });

  it('holds the page still while open, and lets it scroll again once closed', async () => {
    const { user } = await setUp();
    expect(document.documentElement.style.overflow).toBe('hidden');
    await user.keyboard('{Escape}');
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('keeps Tab inside the window', async () => {
    const { user } = await setUp();
    screen.getByRole('button', { name: 'Apply' }).focus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Previous month' })).toHaveFocus();
  });

  it('stops at the first and the last day it offers', async () => {
    const { user } = await setUp({ value: '0001-01-01T00:00:00' });
    await user.keyboard('{ArrowLeft}{PageUp}');
    expect(cell(/January 1, 1$/)).toHaveFocus();
    const previous = screen.getByRole('button', { name: 'Previous month' });
    expect(previous).toHaveAttribute('aria-disabled', 'true');
    await user.click(previous);
    expect(grid()).toHaveAccessibleName('January 1');
  });

  it('does not choose a day after the last one', async () => {
    const { user } = await setUp({ value: '9999-12-31T00:00:00' });
    expect(screen.getByRole('button', { name: 'Next month' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    const after = cell(/January 1, 10000/);
    expect(after).toHaveAttribute('aria-disabled', 'true');
    await user.click(after);
    expect(cell(/December 31, 9999/)).toHaveAttribute('aria-selected', 'true');
  });

  it('speaks French, Monday first', async () => {
    await setUp({ locale: 'fr' });
    expect(dialog()).toHaveAccessibleName('Choisir une date et une heure');
    expect(grid()).toHaveAccessibleName('Décembre 2026');
    expect(cell('lundi 14 décembre 2026')).toHaveFocus();
    expect(within(grid()).getAllByRole('columnheader')[0]).toHaveTextContent('Lun.');
    expect(screen.getByRole('button', { name: 'Valider' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Maintenant' })).toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: 'Heures' })).toBeInTheDocument();
  });
});
