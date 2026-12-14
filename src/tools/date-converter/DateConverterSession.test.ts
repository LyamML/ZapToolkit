import { DateConverterSession, type Clock, type ZoneListStore } from './DateConverterSession';
import { memoryZoneStore, zoneListCodec, zoneStore, ZONES_KEY } from './zoneStore';

const NOW = Temporal.Instant.from('2026-12-11T13:32:08Z');

function fixedClock(at = NOW): Clock & { at: Temporal.Instant } {
  const clock = {
    at,
    instant: () => clock.at,
    zone: () => 'Europe/Paris',
  };
  return clock;
}

function setUp(options: { store?: ZoneListStore; locale?: 'en' | 'fr'; usRegion?: boolean } = {}): {
  session: DateConverterSession;
  clock: ReturnType<typeof fixedClock>;
  store: ZoneListStore;
} {
  const clock = fixedClock();
  const store = options.store ?? memoryZoneStore();
  const session = new DateConverterSession(Temporal, store, {
    locale: options.locale ?? 'fr',
    usRegion: options.usRegion ?? false,
    clock,
  });
  return { session, clock, store };
}

function reading(session: DateConverterSession) {
  const { outcome } = session.getState();
  if (outcome.status !== 'ok') throw new Error(`Not read: ${outcome.status}`);
  return outcome.reading;
}

describe('DateConverterSession', () => {
  it('opens on now, in whole seconds, already read (nominal, step 1)', () => {
    const { session } = setUp();
    const state = session.getState();
    expect(state.text).toBe('1796995928');
    expect(state.zone).toBe('Europe/Paris');
    expect(state.zones).toEqual(['Europe/Paris', 'UTC']);
    expect(reading(session).source).toMatchObject({ kind: 'timestamp', unit: 's' });
  });

  it('tells its listeners of each change, until they leave', () => {
    const { session } = setUp();
    const listener = vi.fn();
    const leave = session.subscribe(listener);
    session.setText('1700000000');
    expect(listener).toHaveBeenCalledTimes(1);
    leave();
    session.setText('1700000001');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('forces a unit, and comes back to Auto when the field is emptied (A4)', () => {
    const { session } = setUp();
    session.setText('1700000000');
    session.setUnit('ms');
    expect(reading(session).instant.toString()).toBe('1970-01-20T16:13:20Z');
    session.setText('');
    expect(session.getState().unit).toBe('auto');
    expect(session.getState().outcome.status).toBe('empty');
  });

  it('swaps day and month, and forgets it with an emptied field (A3)', () => {
    const { session } = setUp();
    session.setText('03/04/2026');
    expect(reading(session).instant.toString()).toBe('2026-04-02T22:00:00Z');
    session.swapOrder();
    expect(reading(session).instant.toString()).toBe('2026-03-03T23:00:00Z');
    session.swapOrder();
    expect(reading(session).instant.toString()).toBe('2026-04-02T22:00:00Z');
    session.swapOrder();
    session.setText('');
    expect(session.getState().order).toBeUndefined();
  });

  it('does not swap a text with no order to swap', () => {
    const { session } = setUp();
    const listener = vi.fn();
    session.subscribe(listener);
    session.swapOrder();
    session.setText('2026-04-03');
    listener.mockClear();
    session.swapOrder();
    session.setText('nonsense');
    listener.mockClear();
    session.swapOrder();
    expect(listener).not.toHaveBeenCalled();
  });

  it('reads a repeated hour as the second one on demand (A7)', () => {
    const { session } = setUp();
    session.setText('2026-10-25 02:30');
    expect(reading(session).instant.toString()).toBe('2026-10-25T00:30:00Z');
    session.setDisambiguation('later');
    expect(reading(session).instant.toString()).toBe('2026-10-25T01:30:00Z');
  });

  it('reads in another zone', () => {
    const { session } = setUp();
    session.setText('2026-12-11 09:00');
    session.setZone('UTC');
    expect(reading(session).instant.toString()).toBe('2026-12-11T09:00:00Z');
  });

  it('« Maintenant » writes now again, Auto back (A1)', () => {
    const { session, clock } = setUp();
    session.setText('03/04/2026');
    session.setUnit('ms');
    clock.at = NOW.add({ seconds: 5 });
    session.setNow();
    expect(session.getState()).toMatchObject({ text: '1796995933', unit: 'auto' });
  });

  it('keeps « dans 2 semaines » where it was, while the relative line moves (spec 2.4)', () => {
    const { session, clock } = setUp();
    session.setText('dans 2 semaines');
    const first = reading(session).instant;
    clock.at = NOW.add({ minutes: 1 });
    session.refresh();
    expect(reading(session).instant.equals(first)).toBe(true);
    expect(session.getState().tick.equals(clock.at)).toBe(true);
  });

  it('follows the page language', () => {
    const { session } = setUp({ locale: 'en', usRegion: true });
    session.setText('03/04/2026');
    expect(reading(session).instant.toString()).toBe('2026-03-03T23:00:00Z');
    session.setLocale('fr', false);
    expect(reading(session).instant.toString()).toBe('2026-04-02T22:00:00Z');
    const listener = vi.fn();
    session.subscribe(listener);
    session.setLocale('fr', false);
    expect(listener).not.toHaveBeenCalled();
  });

  describe('integrations (D-072 § 1)', () => {
    it('opens on Discord, keeps the platform chosen', () => {
      const { session } = setUp();
      expect(session.getState().integration).toBe('discord');
      session.setIntegration('slack');
      session.setText('1700000000');
      expect(session.getState().integration).toBe('slack');
    });

    it('keeps a style per platform, f until the user says otherwise', () => {
      const { session } = setUp();
      expect(session.tagStyle('telegram')).toBe('f');
      session.setTagStyle('telegram', 'R');
      session.setTagStyle('slack', 'd');
      expect(session.tagStyle('telegram')).toBe('R');
      expect(session.tagStyle('slack')).toBe('d');
      expect(session.tagStyle('discord')).toBe('f');
    });

    it('changing a style or a platform does not read the field again', () => {
      const { session } = setUp();
      const before = session.getState().outcome;
      const listener = vi.fn();
      session.subscribe(listener);
      session.setIntegration('html');
      session.setTagStyle('slack', 'R');
      expect(session.getState().outcome).toBe(before);
      expect(listener).toHaveBeenCalledTimes(2);
      session.setIntegration('html');
      session.setTagStyle('slack', 'R');
      expect(listener).toHaveBeenCalledTimes(2);
    });

    it('keeps the Discord style until a pasted tag with a style says otherwise (13)', () => {
      const { session } = setUp();
      session.setTagStyle('discord', 'D');
      session.setText('1700000000');
      expect(session.tagStyle('discord')).toBe('D');
      session.setNow();
      expect(session.tagStyle('discord')).toBe('D');
      session.setText('<t:1765497600>');
      expect(session.tagStyle('discord')).toBe('D');
      session.setText('<t:1765497600:R>');
      expect(session.tagStyle('discord')).toBe('R');
      session.setText('1700000000');
      expect(session.tagStyle('discord')).toBe('R');
    });

    it('shows Discord and its style when a new Discord tag is pasted', () => {
      const { session } = setUp();
      session.setIntegration('telegram');
      session.setText('1700000000');
      expect(session.getState().integration).toBe('telegram');
      session.setText('<t:1:R>');
      expect(session.getState().integration).toBe('discord');
      expect(session.tagStyle('discord')).toBe('R');
      // Another tag pasted over the first one, with no empty field in between.
      session.setIntegration('telegram');
      session.setText('<t:2:D>');
      expect(session.getState().integration).toBe('discord');
      expect(session.tagStyle('discord')).toBe('D');
      // The same tag edited around (spaces): the tab chosen since stays.
      session.setIntegration('slack');
      session.setText(' <t:2:D> ');
      expect(session.getState().integration).toBe('slack');
      // A new tag without a style shows Discord and keeps its style (13).
      session.setText('<t:3>');
      expect(session.getState().integration).toBe('discord');
      expect(session.tagStyle('discord')).toBe('D');
    });
  });

  describe('errors while typing (11)', () => {
    it('keeps the last results until the error is shown', () => {
      const { session } = setUp();
      session.setText('03/04/2026');
      session.setText('03/04/2026 1');
      const state = session.getState();
      expect(state.outcome.status).toBe('error');
      expect(state.errorShown).toBe(false);
      expect(state.lastReading?.instant.toString()).toBe('2026-04-02T22:00:00Z');
      session.showError();
      expect(session.getState().errorShown).toBe(true);
      session.setText('03/04/2026 14:30');
      expect(session.getState()).toMatchObject({ errorShown: false });
      expect(session.getState().lastReading?.instant.toString()).toBe('2026-04-03T12:30:00Z');
    });

    it('shows an error at once when it does not come from typing', () => {
      const { session } = setUp();
      session.setText('bonjour');
      session.setUnit('ms');
      expect(session.getState().errorShown).toBe(true);
    });
  });

  describe('time zones', () => {
    it('adds a zone, refuses a double, an unknown one and a ninth', () => {
      const { session, store } = setUp();
      expect(session.addZone('Asia/Tokyo')).toBe('added');
      expect(store.get()).toEqual(['Europe/Paris', 'UTC', 'Asia/Tokyo']);
      expect(session.addZone('Asia/Tokyo')).toBe('already');
      expect(session.addZone('Mars/Olympus')).toBe('unknown');
      for (const zone of [
        'America/New_York',
        'Asia/Kolkata',
        'Australia/Sydney',
        'Europe/London',
      ]) {
        session.addZone(zone);
      }
      expect(session.addZone('America/Sao_Paulo')).toBe('added');
      expect(session.addZone('Africa/Cairo')).toBe('full');
      expect(session.getState().zones).toHaveLength(8);
    });

    it('offers the device, UTC and the list as reading zones, once each', () => {
      const { session } = setUp();
      session.addZone('Asia/Tokyo');
      expect(session.readingZones()).toEqual(['Europe/Paris', 'UTC', 'Asia/Tokyo']);
    });

    it('reads in the device zone again when the reading zone is removed', () => {
      const { session } = setUp();
      session.addZone('Asia/Tokyo');
      session.setZone('Asia/Tokyo');
      session.removeZone('UTC');
      expect(session.getState().zone).toBe('Asia/Tokyo');
      session.removeZone('Asia/Tokyo');
      expect(session.getState().zone).toBe('Europe/Paris');
      session.setZone('UTC');
      session.removeZone('Europe/Paris');
      expect(session.getState().zone).toBe('UTC');
    });

    it('starts from the kept list, without what is not a zone', () => {
      const store = memoryZoneStore();
      store.set(['Asia/Tokyo', 'Nowhere/Land', 'asia/tokyo', '+05:00', 'Asia/Calcutta']);
      const { session } = setUp({ store });
      expect(session.getState().zones).toEqual(['Asia/Tokyo', 'Asia/Kolkata']);
    });

    it('refuses an offset and a renamed double (10)', () => {
      const { session } = setUp();
      expect(session.addZone('+05:00')).toBe('unknown');
      expect(session.addZone('Asia/Calcutta')).toBe('added');
      expect(session.getState().zones).toContain('Asia/Kolkata');
      expect(session.addZone('asia/kolkata')).toBe('already');
    });

    it('names the device zone by its current name', () => {
      const session = new DateConverterSession(Temporal, memoryZoneStore(), {
        locale: 'fr',
        usRegion: false,
        clock: { instant: () => NOW, zone: () => 'Europe/Kiev' },
      });
      expect(session.getState().deviceZone).toBe('Europe/Kyiv');
      expect(session.getState().zones).toEqual(['Europe/Kyiv', 'UTC']);
    });
  });
});

describe('zone storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('keeps zone names only, under a key that « Effacer les données locales » clears', () => {
    const store = zoneStore(localStorage);
    expect(store.get()).toBeNull();
    store.set(['Europe/Paris', 'Asia/Tokyo']);
    expect(ZONES_KEY.startsWith('zap.tool.')).toBe(true);
    expect(JSON.parse(localStorage.getItem(ZONES_KEY) ?? '')).toEqual([
      'Europe/Paris',
      'Asia/Tokyo',
    ]);
    expect(zoneStore(localStorage).get()).toEqual(['Europe/Paris', 'Asia/Tokyo']);
  });

  it('drops anything that is not a zone name', () => {
    expect(zoneListCodec.parse({})).toBeNull();
    expect(
      zoneListCodec.parse(['Asia/Tokyo', 3, '<img src=x>', 'Etc/GMT+5', '+05:00', '-0300']),
    ).toEqual(['Asia/Tokyo', 'Etc/GMT+5']);
  });
});
