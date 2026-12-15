import { TimeZonesSession, type Clock } from './TimeZonesSession';
import { memoryZoneStore, type ZoneListStore } from './zoneStore';

/** Friday 11 December 2026, 14:32:08 in Paris. */
const NOW = Temporal.Instant.from('2026-12-11T13:32:08Z');

function setUp(options: { store?: ZoneListStore; zone?: string; mode?: 'now' | 'picked' } = {}): {
  session: TimeZonesSession;
  clock: Clock & { at: Temporal.Instant };
  store: ZoneListStore;
} {
  const clock = {
    at: NOW,
    instant: () => clock.at,
    zone: () => options.zone ?? 'Europe/Paris',
  };
  const store = options.store ?? memoryZoneStore();
  return {
    session: new TimeZonesSession(Temporal, store, {
      locale: 'fr',
      clock,
      ...(options.mode === undefined ? {} : { mode: options.mode }),
    }),
    clock,
    store,
  };
}

function rows(session: TimeZonesSession): string[] {
  return session.getState().moments.map((moment) => `${moment.zone} ${moment.time}`);
}

describe('TimeZonesSession', () => {
  it('opens on now, in the zone of the device, with a few zones beside it', () => {
    const { session } = setUp();
    const state = session.getState();
    expect(state).toMatchObject({
      mode: 'now',
      reference: 'Europe/Paris',
      date: '2026-12-11',
      time: '14:32',
      status: 'ok',
    });
    expect(state.zones).toEqual([
      'Europe/Paris',
      'Europe/London',
      'America/New_York',
      'Asia/Tokyo',
    ]);
    expect(rows(session)).toEqual([
      'Europe/Paris 14:32:08',
      'Europe/London 13:32:08',
      'America/New_York 08:32:08',
      'Asia/Tokyo 22:32:08',
    ]);
  });

  it('puts the device zone first, once, under its current name', () => {
    expect(setUp({ zone: 'Asia/Tokyo' }).session.getState().zones).toEqual([
      'Asia/Tokyo',
      'Europe/London',
      'America/New_York',
    ]);
    expect(setUp({ zone: 'Asia/Calcutta' }).session.getState().reference).toBe('Asia/Kolkata');
  });

  it('ticks while it shows now, and stays on the chosen time otherwise', () => {
    const { session, clock } = setUp();
    clock.at = NOW.add({ seconds: 1 });
    session.tick();
    expect(rows(session)[0]).toBe('Europe/Paris 14:32:09');

    session.setTime('09:00');
    expect(session.getState().mode).toBe('picked');
    clock.at = NOW.add({ hours: 1 });
    session.tick();
    expect(rows(session)[0]).toBe('Europe/Paris 09:00:00');
    expect(session.getState().now).toEqual(NOW.add({ hours: 1 }));
  });

  it('converts a date and time picked in the reference zone', () => {
    const { session } = setUp();
    session.setDate('2026-07-01');
    session.setTime('09:30');
    expect(session.getState()).toMatchObject({ mode: 'picked', date: '2026-07-01', time: '09:30' });
    expect(rows(session)).toEqual([
      'Europe/Paris 09:30:00',
      'Europe/London 08:30:00',
      'America/New_York 03:30:00',
      'Asia/Tokyo 16:30:00',
    ]);
  });

  it('can open on a picked time, the one of now, ready to change', () => {
    const { session, clock } = setUp({ mode: 'picked' });
    expect(session.getState()).toMatchObject({ mode: 'picked', date: '2026-12-11', time: '14:32' });
    clock.at = NOW.add({ hours: 3 });
    session.tick();
    expect(session.getState().time).toBe('14:32');
  });

  it('comes back to now', () => {
    const { session } = setUp();
    session.setTime('09:30');
    session.setNow();
    expect(session.getState()).toMatchObject({ mode: 'now', time: '14:32' });
  });

  it('keeps the time of day, and takes the date of now, when only one field is picked', () => {
    const { session } = setUp();
    session.setDate('2027-01-05');
    expect(session.getState()).toMatchObject({ date: '2027-01-05', time: '14:32', mode: 'picked' });
  });

  it('shows nothing while a field is empty or out of range, and says why', () => {
    const { session } = setUp();
    session.setTime('');
    expect(session.getState()).toMatchObject({ status: 'invalid', moments: [], plan: undefined });
    session.setTime('10:00');
    session.setDate('');
    expect(session.getState().status).toBe('invalid');
    session.setDate('1850-01-01');
    expect(session.getState().status).toBe('out-of-range');
    session.setDate('2026-12-24');
    expect(session.getState().status).toBe('ok');
  });

  it('says when the picked time does not exist or happens twice in the reference zone', () => {
    const { session } = setUp();
    session.setDate('2026-03-29');
    session.setTime('02:30');
    expect(session.getState().note).toBe('gap');
    session.setDate('2026-10-25');
    expect(session.getState().note).toBe('overlap');
    session.setDate('2026-10-26');
    expect(session.getState().note).toBeUndefined();
  });

  it('keeps the picked clock time when the reference zone changes', () => {
    const { session } = setUp();
    session.setTime('09:30');
    session.setReference('Asia/Tokyo');
    expect(session.getState().reference).toBe('Asia/Tokyo');
    expect(rows(session)).toContain('Asia/Tokyo 09:30:00');
    expect(rows(session)).toContain('Europe/Paris 01:30:00');
    session.setReference('Mars/Olympus');
    expect(session.getState().reference).toBe('Asia/Tokyo');
  });

  it('adds, removes and moves zones, and keeps the list in the browser', () => {
    const { session, store } = setUp();
    expect(session.addZone('Australia/Sydney')).toBe('added');
    expect(session.addZone('Australia/Sydney')).toBe('already');
    expect(session.addZone('Mars/Olympus')).toBe('unknown');
    expect(session.getState().zones.at(-1)).toBe('Australia/Sydney');
    expect(store.get()).toEqual(session.getState().zones);

    session.moveZone('Australia/Sydney', -1);
    expect(session.getState().zones.slice(-2)).toEqual(['Australia/Sydney', 'Asia/Tokyo']);
    session.moveZone('Europe/Paris', -1);
    session.moveZone('Asia/Tokyo', 1);
    expect(session.getState().zones[0]).toBe('Europe/Paris');
    expect(session.getState().zones.at(-1)).toBe('Asia/Tokyo');

    session.removeZone('Europe/London');
    expect(session.getState().zones).not.toContain('Europe/London');
    expect(store.get()).toEqual(session.getState().zones);
  });

  it('refuses a zone past the limit, and never empties the list', () => {
    const { session } = setUp();
    for (const zone of [
      'Asia/Dubai',
      'Asia/Seoul',
      'Europe/Rome',
      'Europe/Berlin',
      'Africa/Cairo',
      'Asia/Bangkok',
      'Pacific/Auckland',
      'America/Chicago',
    ]) {
      expect(session.addZone(zone)).toBe('added');
    }
    expect(session.getState().zones).toHaveLength(12);
    expect(session.addZone('Asia/Karachi')).toBe('full');
    for (const zone of [...session.getState().zones]) session.removeZone(zone);
    expect(session.getState().zones).toHaveLength(1);
  });

  it('moves the reference to the first zone when its own is removed', () => {
    const { session } = setUp();
    session.setReference('Europe/London');
    session.removeZone('Europe/London');
    expect(session.getState().reference).toBe('Europe/Paris');
  });

  it('starts from the list kept in the browser, the first zone being the reference if the device is not in it', () => {
    const store = memoryZoneStore();
    store.set(['Asia/Tokyo', 'America/New_York']);
    const { session } = setUp({ store });
    expect(session.getState().zones).toEqual(['Asia/Tokyo', 'America/New_York']);
    expect(session.getState().reference).toBe('Asia/Tokyo');
    store.set(['America/New_York', 'Europe/Paris']);
    expect(setUp({ store }).session.getState().reference).toBe('Europe/Paris');
    store.set([]);
    expect(setUp({ store }).session.getState().zones).toHaveLength(4);
  });

  it('plans the day of the reference zone, pointing at the chosen time', () => {
    const { session } = setUp();
    const plan = session.getState().plan;
    expect(plan?.slots).toHaveLength(24);
    expect(plan?.rows.map((row) => row.zone)).toEqual(session.getState().zones);
    expect(plan?.selected).toBe(14);
    session.setTime('09:15');
    expect(session.getState().plan?.selected).toBe(9);
  });

  it('sets the time to the start of a slot of the planner', () => {
    const { session } = setUp();
    session.pickSlot(16);
    expect(session.getState()).toMatchObject({ mode: 'picked', time: '16:00' });
    session.pickSlot(99);
    expect(session.getState().time).toBe('16:00');
  });

  it('lists the clock changes of the reference zone in the year of the date', () => {
    const { session } = setUp();
    expect(session.getState().changes).toMatchObject({ zone: 'Europe/Paris', year: 2026 });
    expect(session.getState().changes?.list).toHaveLength(2);
    session.setDate('2027-02-01');
    expect(session.getState().changes?.year).toBe(2027);
    session.setReference('Asia/Tokyo');
    expect(session.getState().changes?.list).toEqual([]);
  });

  it('tells its listeners of each change, until they leave', () => {
    const { session } = setUp();
    const listener = vi.fn();
    const leave = session.subscribe(listener);
    session.setTime('10:00');
    expect(listener).toHaveBeenCalledTimes(1);
    leave();
    session.setTime('11:00');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
