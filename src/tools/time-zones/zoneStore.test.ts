import { memoryZoneStore, zoneListCodec, zoneStore, ZONES_KEY } from './zoneStore';

describe('zoneStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('keeps the list of zones under the key « Erase local data » forgets, and nothing else', () => {
    expect(ZONES_KEY.startsWith('zap.tool.')).toBe(true);
    const store = zoneStore(localStorage);
    expect(store.get()).toBeNull();
    store.set(['Europe/Paris', 'Asia/Tokyo']);
    expect(localStorage.getItem(ZONES_KEY)).toBe('["Europe/Paris","Asia/Tokyo"]');
    expect(zoneStore(localStorage).get()).toEqual(['Europe/Paris', 'Asia/Tokyo']);
    expect(localStorage).toHaveLength(1);
  });

  it('reads a stored list as untrusted: known zones only, once each, under their current name', () => {
    expect(
      zoneListCodec.parse([
        'Europe/Paris',
        'Europe/Paris',
        'Asia/Calcutta',
        'Mars/Olympus',
        '<script>',
        42,
        'UTC',
      ]),
    ).toEqual(['Europe/Paris', 'Asia/Kolkata', 'UTC']);
    expect(zoneListCodec.parse('Europe/Paris')).toBeNull();
    expect(zoneListCodec.parse({ zones: [] })).toBeNull();
    expect(zoneListCodec.parse(Array.from({ length: 40 }, () => 'UTC'))).toEqual(['UTC']);
  });

  it('cuts a long list to the limit', () => {
    const many = [
      'Europe/Paris',
      'Europe/London',
      'Europe/Rome',
      'Europe/Berlin',
      'Europe/Madrid',
      'Europe/Vienna',
      'Europe/Prague',
      'Europe/Dublin',
      'Europe/Athens',
      'Europe/Moscow',
      'Europe/Zurich',
      'Europe/Warsaw',
      'Europe/Lisbon',
      'Europe/Oslo',
    ];
    expect(zoneListCodec.parse(many)).toHaveLength(12);
  });

  it('lasts for the visit where storage is blocked', () => {
    const store = memoryZoneStore();
    expect(store.get()).toBeNull();
    store.set(['UTC']);
    expect(store.get()).toEqual(['UTC']);
    expect(zoneListCodec.serialize(['UTC'])).toEqual(['UTC']);
  });
});
