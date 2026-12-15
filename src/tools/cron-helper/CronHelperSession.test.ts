import { CronHelperSession, type Clock, type CronMode } from './CronHelperSession';

const NOW = '2026-12-15T10:00:00Z';

/** The clock the sessions of a test read; `now` moves it. */
let now = Temporal.Instant.from(NOW);
const clock: Clock = { instant: () => now, zone: () => 'Europe/Paris' };

beforeEach(() => {
  now = Temporal.Instant.from(NOW);
});

function session(mode: CronMode = 'read'): CronHelperSession {
  return new CronHelperSession(Temporal, mode, clock);
}

function shown(made: CronHelperSession): string[] {
  return (made.getState().runs?.runs ?? []).map((run) =>
    run.zoned.toString({ timeZoneName: 'never' }),
  );
}

describe('CronHelperSession', () => {
  it('starts empty, in the device time zone, with ten runs to list', () => {
    const state = session().getState();
    expect(state.line).toBe('');
    expect(state.parsed).toBeUndefined();
    expect(state.runs).toBeUndefined();
    expect(state.zone).toBe('Europe/Paris');
    expect(state.deviceZone).toBe('Europe/Paris');
    expect(state.count).toBe(10);
    expect(state.choices?.minute).toEqual({ kind: 'every' });
  });

  it('reads a line and lists its next runs in the zone chosen', () => {
    const made = session();
    made.setLine('30 8 * * 1-5');
    made.setCount(5);
    expect(shown(made)).toHaveLength(5);
    expect(shown(made)[0]).toBe('2026-12-16T08:30:00+01:00');
    made.setZone('America/New_York');
    expect(shown(made)[0]).toBe('2026-12-15T08:30:00-05:00');
  });

  it('refuses a zone it does not offer', () => {
    const made = session();
    made.setZone('Mars/Olympus');
    expect(made.getState().zone).toBe('Europe/Paris');
    expect(made.zones().slice(0, 2)).toEqual(['Europe/Paris', 'UTC']);
  });

  it('says what is wrong with a line, and has no runs nor builder for it', () => {
    const made = session();
    made.setLine('0 24 * * *');
    const { parsed, runs, choices } = made.getState();
    expect(parsed?.ok === false && parsed.problem.field).toBe('hour');
    expect(runs).toBeUndefined();
    expect(choices).toBeUndefined();
    made.choose('minute', { kind: 'every' });
    expect(made.getState().line).toBe('0 24 * * *');
  });

  it('builds the line one field at a time', () => {
    const made = session('build');
    expect(made.getState().line).toBe('* * * * *');
    made.choose('minute', { kind: 'values', values: [30] });
    made.choose('hour', { kind: 'values', values: [8] });
    made.choose('dayOfWeek', { kind: 'values', values: [1, 2, 3, 4, 5] });
    expect(made.getState().line).toBe('30 8 * * 1-5');
    expect(made.getState().choices?.hour).toEqual({ kind: 'values', values: [8] });
  });

  it('starts the builder from every minute when the line is blank', () => {
    const made = session();
    made.choose('hour', { kind: 'step', step: 2 });
    expect(made.getState().line).toBe('* */2 * * *');
    made.setLine('');
    made.setMode('build');
    expect(made.getState().line).toBe('* * * * *');
    made.setLine('0 9 * * *');
    made.setMode('read');
    made.setMode('build');
    expect(made.getState().line).toBe('0 9 * * *');
  });

  it('has no builder for @reboot', () => {
    const made = session();
    made.setLine('@reboot');
    expect(made.getState().choices).toBeUndefined();
    expect(made.getState().runs?.runs).toEqual([]);
  });

  it('lists the runs again from now', () => {
    const made = session();
    made.setLine('0 * * * *');
    expect(shown(made)[0]).toBe('2026-12-15T12:00:00+01:00');
    now = Temporal.Instant.from('2026-12-15T13:30:00Z');
    made.refresh();
    expect(shown(made)[0]).toBe('2026-12-15T15:00:00+01:00');
  });

  it('clears the line, back to every minute in the builder', () => {
    const made = session();
    made.setLine('0 9 * * *');
    made.clear();
    expect(made.getState().line).toBe('');
    made.setMode('build');
    made.setLine('0 9 * * *');
    made.clear();
    expect(made.getState().line).toBe('* * * * *');
  });

  it('tells its listeners, until they leave', () => {
    const made = session();
    const listener = vi.fn();
    const leave = made.subscribe(listener);
    made.setLine('@daily');
    expect(listener).toHaveBeenCalledTimes(1);
    leave();
    made.setLine('@hourly');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('reads the device clock without one given', () => {
    const made = new CronHelperSession(Temporal, 'read');
    made.setLine('* * * * *');
    expect(made.getState().runs?.runs).toHaveLength(10);
  });
});
