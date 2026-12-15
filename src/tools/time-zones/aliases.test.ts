import { TIME_ZONE_ALIASES, presetOf } from './aliases';
import { timeZones } from './definition';
import { texts } from './texts';

describe('time zones aliases', () => {
  it('lives under /dates-and-times/time-zones, one page for every alias', () => {
    expect(timeZones.aliases).toBe(TIME_ZONE_ALIASES);
    for (const alias of TIME_ZONE_ALIASES) {
      expect(alias.path.startsWith('/dates-and-times/time-zones')).toBe(true);
    }
    expect(new Set(TIME_ZONE_ALIASES.map((alias) => alias.path)).size).toBe(
      TIME_ZONE_ALIASES.length,
    );
  });

  it('falls back to now for an unknown preset', () => {
    expect(presetOf('picked')).toBe('picked');
    expect(presetOf('nonsense')).toBe('now');
  });

  it('keeps no recent file', () => {
    expect(timeZones.recentFiles).toBe(false);
  });
});

describe('time zones texts', () => {
  it('say the days and durations the same way in both languages', () => {
    expect(texts.en.zones.dayShift(1)).toBe('+1 day');
    expect(texts.en.zones.dayShift(-2)).toBe('\u22122 days');
    expect(texts.fr.zones.dayShift(1)).toBe('+1 jour');
    expect(texts.fr.zones.dayShift(-2)).toBe('\u22122 jours');
    expect(texts.en.changes.shift(60)).toBe('+1 h');
    expect(texts.en.changes.shift(-30)).toBe('\u221230 min');
    expect(texts.en.changes.shift(90)).toBe('+1 h 30 min');
    expect(texts.fr.changes.shift(-60)).toBe('\u22121\u00a0h');
    expect(texts.fr.changes.shift(45)).toBe('+45\u00a0min');
    expect(texts.fr.changes.shift(90)).toBe('+1\u00a0h 30\u00a0min');
    expect(texts.en.zones.offsetName('UTC+1', 'CET')).toBe('CET, UTC+1');
    expect(texts.fr.zones.offsetName('UTC+1', undefined)).toBe('UTC+1');
    expect(texts.en.add.pick('Paris', undefined)).toBe('Add Paris');
    expect(texts.fr.add.pick('Paris', 'France')).toBe('Ajouter Paris, France');
    expect(texts.en.add.count(1)).toBe('1 zone found.');
    expect(texts.fr.add.count(2)).toBe('2 fuseaux trouvés.');
    expect(texts.fr.add.count(1)).toBe('1 fuseau trouvé.');
  });
});
