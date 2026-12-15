import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { TimeZones } from './TimeZones';
import { TimeZonesSession, type Clock } from './TimeZonesSession';
import { memoryZoneStore } from './zoneStore';

/** Friday 11 December 2026, 14:32:08 in Paris. */
const NOW = Temporal.Instant.from('2026-12-11T13:32:08Z');

function setUp({ locale = 'en', zones }: { locale?: Locale; zones?: readonly string[] } = {}) {
  const clock: Clock & { at: Temporal.Instant } = {
    at: NOW,
    instant: () => clock.at,
    zone: () => 'Europe/Paris',
  };
  const store = memoryZoneStore();
  if (zones !== undefined) store.set(zones);
  const session = new TimeZonesSession(Temporal, store, { locale, clock });
  const user = userEvent.setup();
  const writeText = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  render(
    <LocaleContext.Provider value={locale}>
      <TimeZones session={session} />
    </LocaleContext.Provider>,
  );
  return { user, session, clock, writeText };
}

/** The line of a zone in the list. */
function zone(city: string): HTMLElement {
  const line = screen
    .getAllByRole('listitem')
    .find((candidate) => within(candidate).queryByRole('button', { name: `Remove ${city}` }));
  if (line === undefined) throw new Error(`No zone ${city}`);
  return line;
}

function pick(date: string, time: string): void {
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: date } });
  fireEvent.change(screen.getByLabelText('Time'), { target: { value: time } });
}

describe('TimeZones', () => {
  it('opens on now: the clock of every zone, with its offset, ticking each second', () => {
    vi.useFakeTimers();
    try {
      const { clock } = setUp();
      expect(screen.getByRole('heading', { level: 1, name: 'Time zones' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Now' })).toHaveAttribute('aria-pressed', 'true');
      const tokyo = zone('Tokyo');
      expect(within(tokyo).getByText('10:32:08 PM')).toBeInTheDocument();
      expect(within(tokyo).getByText('UTC+9')).toBeInTheDocument();
      expect(within(zone('Paris')).getByText('Reference')).toBeInTheDocument();

      clock.at = NOW.add({ seconds: 1 });
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      expect(within(zone('Tokyo')).getByText('10:32:09 PM')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('writes a picked date and time in every zone, with the day shift and summer time', () => {
    setUp();
    pick('2026-07-01', '23:30');
    expect(screen.getByRole('button', { name: 'Now' })).toHaveAttribute('aria-pressed', 'false');
    const tokyo = zone('Tokyo');
    expect(within(tokyo).getByText('6:30 AM')).toBeInTheDocument();
    expect(within(tokyo).getByText('+1 day')).toBeInTheDocument();
    expect(within(zone('London')).getByText('10:30 PM')).toBeInTheDocument();
    expect(within(zone('London')).getByText('Summer time')).toBeInTheDocument();
    expect(within(zone('New York')).getByText('5:30 PM')).toBeInTheDocument();
    expect(within(zone('New York')).getByText('EDT, UTC\u22124')).toBeInTheDocument();
    pick('2026-12-11', '01:00');
    expect(within(zone('New York')).getByText('−1 day')).toBeInTheDocument();
    expect(within(zone('New York')).queryByText('Summer time')).toBeNull();
  });

  it('says when nothing can be shown, or the hour does not exist', () => {
    setUp();
    fireEvent.change(screen.getByLabelText('Time'), { target: { value: '' } });
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a date and a time.');
    expect(within(zone('Tokyo')).getByText('—')).toBeInTheDocument();
    pick('2026-03-29', '02:30');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText(/does not exist that day in Paris/)).toBeInTheDocument();
  });

  it('reads the date and time in another zone of the list', () => {
    const { session } = setUp();
    pick('2026-12-11', '09:00');
    fireEvent.change(screen.getByLabelText('In the time zone of'), {
      target: { value: 'Asia/Tokyo' },
    });
    expect(session.getState().reference).toBe('Asia/Tokyo');
    expect(within(zone('Paris')).getByText('1:00 AM')).toBeInTheDocument();
    expect(within(zone('Tokyo')).getByText('Reference')).toBeInTheDocument();
  });

  it('comes back to now', async () => {
    const { user } = setUp();
    pick('2026-12-11', '09:00');
    await user.click(screen.getByRole('button', { name: 'Now' }));
    expect(screen.getByRole('button', { name: 'Now' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Time')).toHaveValue('14:32');
  });

  it('adds a zone found by city or country, and says so', async () => {
    const { user, session } = setUp();
    await user.click(screen.getByRole('button', { name: 'Add a zone' }));
    const search = screen.getByRole('searchbox', { name: 'City, country or time zone name' });
    expect(search).toHaveFocus();
    await user.type(search, 'austra');
    const results = screen.getByRole('list', { name: 'Zones found' });
    expect(within(results).getAllByRole('button').length).toBeGreaterThan(1);
    await user.clear(search);
    await user.type(search, 'sydney');
    await user.click(screen.getByRole('button', { name: /Add Sydney, Australia/ }));
    expect(session.getState().zones.at(-1)).toBe('Australia/Sydney');
    expect(screen.getByText('Sydney added.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add a zone' })).toHaveFocus();
  });

  it('adds the first zone found when the form is sent, and says when none is found', async () => {
    const { user, session } = setUp();
    await user.click(screen.getByRole('button', { name: 'Add a zone' }));
    const search = screen.getByRole('searchbox');
    await user.type(search, 'atlantis');
    expect(screen.getByText('No zone found for “atlantis”.')).toBeInTheDocument();
    await user.clear(search);
    await user.type(search, 'tokyo{Enter}');
    expect(screen.getByText('Tokyo is already in the list.')).toBeInTheDocument();
    await user.clear(search);
    await user.type(search, 'dubai{Enter}');
    expect(session.getState().zones).toContain('Asia/Dubai');
  });

  it('closes the search with Escape, back on its button', async () => {
    const { user } = setUp();
    await user.click(screen.getByRole('button', { name: 'Add a zone' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(await screen.findByRole('button', { name: 'Add a zone' })).toHaveFocus();
  });

  it('says the list is full, and keeps the focus on the button', async () => {
    const { user } = setUp({
      zones: [
        'Europe/Paris',
        'Europe/London',
        'America/New_York',
        'Asia/Tokyo',
        'Asia/Dubai',
        'Asia/Seoul',
        'Europe/Rome',
        'Europe/Berlin',
        'Africa/Cairo',
        'Asia/Bangkok',
        'Pacific/Auckland',
        'America/Chicago',
      ],
    });
    const button = screen.getByRole('button', { name: 'Add a zone' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    await user.click(button);
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.getByText('The list holds 12 zones at most.')).toBeInTheDocument();
  });

  it('removes and moves zones, and keeps one', async () => {
    const { user, session } = setUp();
    await user.click(screen.getByRole('button', { name: 'Move Tokyo up' }));
    expect(session.getState().zones.slice(-2)).toEqual(['Asia/Tokyo', 'America/New_York']);
    expect(screen.getByText('Tokyo moved to position 3 of 4.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Move Paris up' }));
    expect(session.getState().zones[0]).toBe('Europe/Paris');
    await user.click(screen.getByRole('button', { name: 'Remove London' }));
    expect(session.getState().zones).not.toContain('Europe/London');
    expect(screen.getByText('London removed.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove Tokyo' }));
    await user.click(screen.getByRole('button', { name: 'Remove New York' }));
    await user.click(screen.getByRole('button', { name: 'Remove Paris' }));
    expect(session.getState().zones).toEqual(['Europe/Paris']);
    expect(screen.getByText('At least one zone stays in the list.')).toBeInTheDocument();
  });

  it('lays the planner over the day, and sets the time from an hour', async () => {
    const { user, session } = setUp({ zones: ['Europe/Paris', 'America/New_York'] });
    const table = screen.getByRole('table', {
      name: /Hours of Friday, December 11, 2026 in Paris/,
    });
    expect(within(table).getAllByRole('columnheader')).toHaveLength(25);
    expect(
      screen.getByText('Everyone is at work from 15:00 to 18:00 (Paris time).'),
    ).toBeInTheDocument();
    await user.click(within(table).getByRole('button', { name: 'Set the time to 16:00' }));
    expect(session.getState()).toMatchObject({ mode: 'picked', time: '16:00' });
    expect(within(table).getByRole('button', { name: 'Set the time to 16:00' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('says when nobody is at work together', () => {
    setUp({ zones: ['Europe/Paris', 'America/Los_Angeles'] });
    expect(screen.getByText('No hour of this day when everyone is at work.')).toBeInTheDocument();
  });

  it('lists the clock changes of the reference zone', () => {
    setUp();
    expect(
      screen.getByRole('heading', { name: 'Clock changes in Paris in 2026' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Clocks go forward')).toBeInTheDocument();
    expect(
      screen.getByText('Sunday, March 29, 2026, 02:00 becomes 03:00 (+1 h)'),
    ).toBeInTheDocument();
    expect(screen.getByText('Clocks go back')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('In the time zone of'), {
      target: { value: 'Asia/Tokyo' },
    });
    expect(screen.getByText('The clocks of Tokyo do not change in 2026.')).toBeInTheDocument();
  });

  it('copies the times of the list as text', async () => {
    const { user, writeText } = setUp();
    pick('2026-07-01', '09:30');
    await user.click(screen.getByRole('button', { name: 'Copy the times' }));
    expect(writeText).toHaveBeenCalledWith(
      [
        'Paris: Wed, Jul 1, 9:30 AM (UTC+2)',
        'London: Wed, Jul 1, 8:30 AM (UTC+1)',
        'New York: Wed, Jul 1, 3:30 AM (UTC\u22124)',
        'Tokyo: Wed, Jul 1, 4:30 PM (UTC+9)',
      ].join('\n'),
    );
    expect(await screen.findByText('Times copied.')).toBeInTheDocument();
  });

  it('says when the clipboard refuses', async () => {
    const { user, writeText } = setUp();
    writeText.mockRejectedValueOnce(new Error('no'));
    await user.click(screen.getByRole('button', { name: 'Copy the times' }));
    expect(await screen.findByText('Copying failed.')).toBeInTheDocument();
  });

  it('speaks French, in 24 hours, with the French names of the cities', () => {
    setUp({ locale: 'fr' });
    expect(screen.getByRole('heading', { level: 1, name: 'Fuseaux horaires' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retirer Londres' })).toBeInTheDocument();
    expect(screen.getByText('22:32:08')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Changements d’heure à Paris en 2026' }),
    ).toBeInTheDocument();
  });

  it('opens the help', () => {
    setUp();
    expect(screen.getByRole('heading', { name: 'How it works' })).toBeInTheDocument();
  });
});
