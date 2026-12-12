import { DateReader } from './DateReader';
import { DateFormats } from './output/DateFormats';
import { TemporalProvider, type TemporalApi } from './TemporalProvider';

describe('TemporalProvider (spec § 8)', () => {
  it('gives the native Temporal without loading the polyfill', async () => {
    const polyfill = vi.fn(() => Promise.resolve(Temporal));
    const provider = new TemporalProvider(() => Temporal, polyfill);
    expect(provider.peek()).toBe(Temporal);
    await expect(provider.load()).resolves.toBe(Temporal);
    expect(polyfill).not.toHaveBeenCalled();
  });

  it('loads the polyfill once when Temporal is missing', async () => {
    const polyfill = vi.fn(() => Promise.resolve(Temporal));
    const provider = new TemporalProvider(() => undefined, polyfill);
    expect(provider.peek()).toBeUndefined();
    await provider.load();
    await provider.load();
    expect(polyfill).toHaveBeenCalledTimes(1);
  });

  it('tries again after a failed load (offline before the first visit, E8)', async () => {
    const polyfill = vi
      .fn<() => Promise<TemporalApi>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(Temporal);
    const provider = new TemporalProvider(() => undefined, polyfill);
    await expect(provider.load()).rejects.toThrow('offline');
    await expect(provider.load()).resolves.toBe(Temporal);
  });

  it('reads the browser Temporal, else loads temporal-polyfill with the same results', async () => {
    const global = globalThis as { Temporal?: TemporalApi };
    const native = Temporal;
    expect(TemporalProvider.forBrowser().peek()).toBe(native);
    try {
      delete global.Temporal;
      const provider = TemporalProvider.forBrowser();
      expect(provider.peek()).toBeUndefined();
      const polyfill = await provider.load();
      // Without a native Temporal, the tests themselves run on the same polyfill.
      if (native !== polyfill) expect(polyfill.Instant).not.toBe(native.Instant);
      const reading = new DateReader(polyfill).read('2026-03-29 02:30', {
        locale: 'fr',
        usRegion: false,
        unit: 'auto',
        disambiguation: 'earlier',
        zone: 'Europe/Paris',
        now: polyfill.Instant.from('2026-12-11T13:32:08Z'),
      });
      if (reading.status !== 'ok') throw new Error('not read');
      expect(DateFormats.isoOffset(reading.reading.instant, 'Europe/Paris')).toBe(
        '2026-03-29T03:30:00+02:00',
      );
      expect(DateFormats.full(reading.reading.instant, 'Europe/Paris', 'fr')).toBe(
        'dimanche 29 mars 2026 à 03:30:00',
      );
      expect(
        new DateReader(polyfill).read('99999999999999999', {
          locale: 'fr',
          usRegion: false,
          unit: 'auto',
          disambiguation: 'earlier',
          zone: 'UTC',
          now: polyfill.Now.instant(),
        }),
      ).toMatchObject({ status: 'ok' });
    } finally {
      global.Temporal = native;
    }
  });
});
