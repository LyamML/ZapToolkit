import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Locale } from '../../app/i18n/Locale';
import { LocaleContext } from '../../app/i18n/LocaleContext';
import { CronHelper } from './CronHelper';
import { CronHelperSession, type Clock, type CronMode } from './CronHelperSession';

const clock: Clock = {
  instant: () => Temporal.Instant.from('2026-12-15T10:00:00Z'),
  zone: () => 'Europe/Paris',
};

function setup({ locale = 'en', mode = 'read' }: { locale?: Locale; mode?: CronMode } = {}) {
  const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  const session = new CronHelperSession(Temporal, mode, clock);
  const user = userEvent.setup();
  const view = render(
    <LocaleContext.Provider value={locale}>
      <CronHelper session={session} clipboard={{ writeText }} />
    </LocaleContext.Provider>,
  );
  return { ...view, user, session, writeText };
}

async function typeLine(user: ReturnType<typeof userEvent.setup>, line: string): Promise<void> {
  const field = screen.getByRole('textbox', { name: 'Cron line' });
  await user.clear(field);
  await user.click(field);
  await user.paste(line);
}

describe('CronHelper, reading a line', () => {
  it('explains the line, field by field, and lists its next runs', async () => {
    const { user } = setup();
    await typeLine(user, '30 8 * * 1-5');
    expect(screen.getByText('At 08:30, Monday to Friday')).toBeInTheDocument();
    const fields = screen.getByRole('list', { name: 'Its fields' });
    expect(within(fields).getAllByRole('listitem')).toHaveLength(5);
    const table = screen.getByRole('table');
    expect(
      within(table).getByRole('row', { name: /Day of the week 1-5 Monday to Friday/ }),
    ).toBeInTheDocument();
    const runs = screen.getByRole('list', { name: 'Next runs' });
    expect(within(runs).getAllByRole('listitem')).toHaveLength(10);
    expect(within(runs).getAllByRole('listitem')[0]?.querySelector('time')?.dateTime).toBe(
      '2026-12-16T08:30:00+01:00',
    );
  });

  it('names the field at fault', async () => {
    const { user } = setup();
    await typeLine(user, '0 24 * * *');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Field 2 (hour): “24” is out of range, which goes from 0 to 23.',
    );
    expect(screen.getByRole('textbox', { name: 'Cron line' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(screen.queryByRole('list', { name: 'Next runs' })).not.toBeInTheDocument();
    await typeLine(user, '0 0 * * MON-');
    expect(screen.getByRole('alert')).toHaveTextContent('Field 5 (day of the week): “MON-”');
    await typeLine(user, '0 0 * * 9');
    expect(screen.getByRole('alert')).toHaveTextContent('0 to 7, or SUN to SAT');
    await typeLine(user, '* * *');
    expect(screen.getByRole('alert')).toHaveTextContent('Only 3 fields');
  });

  it('explains the OR rule of the two day fields', async () => {
    const { user } = setup();
    await typeLine(user, '0 0 13 * 5');
    expect(screen.getByText(/runs on a day that matches either of them/)).toBeInTheDocument();
    await typeLine(user, '0 0 */2 * 1');
    expect(screen.getByText(/only runs on days that match both fields/)).toBeInTheDocument();
  });

  it('says what a macro, seconds, Quartz and a command are', async () => {
    const { user } = setup();
    await typeLine(user, '@weekly /opt/backup.sh');
    expect(screen.getByText('@weekly stands for 0 0 * * 0.')).toBeInTheDocument();
    expect(screen.getByText('/opt/backup.sh')).toBeInTheDocument();
    await typeLine(user, '0 0 10 ? * FRI#2');
    expect(screen.getByText(/the first one is the seconds/)).toBeInTheDocument();
    expect(screen.getByText(/L, W and # come from Quartz/)).toBeInTheDocument();
    await typeLine(user, '@reboot');
    expect(screen.getByText(/@reboot runs once/)).toBeInTheDocument();
    expect(
      screen.getByText('No schedule: @reboot only runs when cron starts.'),
    ).toBeInTheDocument();
  });

  it('says when a line never runs', async () => {
    const { user } = setup();
    await typeLine(user, '0 0 30 2 *');
    expect(screen.getByText(/this date never comes/)).toBeInTheDocument();
  });

  it('marks a run moved by the change to summer time', async () => {
    const { user } = setup();
    await typeLine(user, '30 2 28 3 *');
    const runs = screen.getByRole('list', { name: 'Next runs' });
    expect(within(runs).getAllByText('Clocks go forward').length).toBeGreaterThan(0);
    expect(within(runs).getAllByText('asked for 02:30').length).toBeGreaterThan(0);
  });

  it('reads the runs in another zone, fewer or more of them', async () => {
    const { user, session } = setup();
    await typeLine(user, '0 9 * * *');
    expect(screen.getByRole('option', { name: 'Europe/Paris (this device)' })).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Time zone' }), 'UTC');
    await user.selectOptions(screen.getByRole('combobox', { name: 'How many' }), '5');
    const runs = screen.getByRole('list', { name: 'Next runs' });
    expect(within(runs).getAllByRole('listitem')).toHaveLength(5);
    expect(session.getState().zone).toBe('UTC');
    await user.click(screen.getByRole('button', { name: 'From now' }));
    expect(within(runs).getAllByRole('listitem')[0]?.querySelector('time')?.dateTime).toBe(
      '2026-12-16T09:00:00+00:00',
    );
  });

  it('copies the sentence and the dates, and says so', async () => {
    const { user, writeText } = setup();
    await typeLine(user, '0 9 * * *');
    await user.click(screen.getByRole('button', { name: 'Copy the sentence · The sentence' }));
    expect(writeText).toHaveBeenLastCalledWith('At 09:00');
    expect(screen.getByText('The sentence copied.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copy the dates · The dates' }));
    expect(writeText.mock.lastCall?.[0]).toMatch(/^2026-12-16T09:00:00\+01:00\n/);
  });

  it('starts from an example, and clears it', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /Weekdays at 08:30/ }));
    expect(screen.getByRole('textbox', { name: 'Cron line' })).toHaveValue('30 8 * * 1-5');
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByRole('textbox', { name: 'Cron line' })).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'Cron line' })).toHaveFocus();
  });

  it('speaks French', async () => {
    const { user } = setup({ locale: 'fr' });
    const field = screen.getByRole('textbox', { name: 'Ligne cron' });
    await user.click(field);
    await user.paste('30 8 * * 1-5');
    expect(screen.getByText('À 08:30, du lundi au vendredi')).toBeInTheDocument();
  });
});

describe('CronHelper, building a line', () => {
  it('writes the line from the fields picked', async () => {
    const { user, writeText } = setup({ mode: 'build' });
    const minute = screen.getByRole('group', { name: 'Minute' });
    await user.click(within(minute).getByRole('radio', { name: 'Only these' }));
    await user.click(within(minute).getByRole('button', { name: '30' }));
    await user.click(within(minute).getByRole('button', { name: '0' }));
    const hour = screen.getByRole('group', { name: 'Hour' });
    await user.click(within(hour).getByRole('radio', { name: 'Every…' }));
    await user.selectOptions(within(hour).getByRole('combobox'), '6');
    const days = screen.getByRole('group', { name: 'Day of the week' });
    await user.click(within(days).getByRole('radio', { name: 'Only these' }));
    for (const day of ['Tue', 'Wed', 'Thu', 'Fri']) {
      await user.click(within(days).getByRole('button', { name: day }));
    }
    expect(screen.getByText('30 */6 * * 1-5', { selector: 'code' })).toBeInTheDocument();
    expect(
      screen.getByText('At 00:30, 06:30, 12:30 and 18:30, Monday to Friday'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copy the line · The line' }));
    expect(writeText).toHaveBeenLastCalledWith('30 */6 * * 1-5');
    await user.click(within(hour).getByRole('radio', { name: 'Every hour' }));
    expect(screen.getByText('30 * * * 1-5', { selector: 'code' })).toBeInTheDocument();
  });

  it('keeps a field written by hand until another option is picked', async () => {
    const { user, session } = setup({ mode: 'build' });
    session.setLine('0 0 L * *');
    expect(await screen.findByText(/Written by hand as L/)).toBeInTheDocument();
    await user.click(
      within(screen.getByRole('group', { name: 'Day of the month' })).getByRole('radio', {
        name: 'Every day',
      }),
    );
    expect(session.getState().line).toBe('0 0 * * *');
  });

  it('cannot build a wrong line, nor @reboot', async () => {
    const { session } = setup({ mode: 'build' });
    session.setLine('0 99 * * *');
    expect(await screen.findByText(/Fix the line, or clear it/)).toBeInTheDocument();
    session.setLine('@reboot');
    expect(await screen.findByText(/@reboot has no fields to pick/)).toBeInTheDocument();
  });

  it('switches modes', async () => {
    const { user, session } = setup();
    await user.click(screen.getByRole('radio', { name: 'Build a line' }));
    expect(session.getState().mode).toBe('build');
    expect(screen.getByText('* * * * *', { selector: 'code' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await user.click(screen.getByRole('radio', { name: 'Read a line' }));
    expect(screen.getByRole('textbox', { name: 'Cron line' })).toHaveValue('* * * * *');
  });
});
