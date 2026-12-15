import { StoredState, type Codec } from '../../app/local/StoredState';
import { TOOL_DATA_PREFIX } from '../../app/local/toolData';
import { ZoneNames } from '../../engines/dates/zones/ZoneNames';
import { TIME_ZONE_LIMITS } from '../../engines/time-zones/TimeZoneLimits';

/** The only thing the tool keeps: the names of the zones in the list. Never a date or a text. */
export const ZONES_KEY = `${TOOL_DATA_PREFIX}time-zones.zones`;

/** The list of zones of the page, in this browser's storage. */
export interface ZoneListStore {
  /** `null` until the user changes the list. */
  get(): readonly string[] | null;
  set(zones: readonly string[]): void;
}

/** A stored list is read as untrusted: only zones of the browser's list, once each. */
export const zoneListCodec: Codec<readonly string[] | null> = {
  empty: null,
  parse(data) {
    if (!Array.isArray(data)) return null;
    const known = new Set(ZoneNames.all());
    const zones = new Set<string>();
    for (const item of data as readonly unknown[]) {
      const zone = typeof item === 'string' ? ZoneNames.current(item) : '';
      if (known.has(zone)) zones.add(zone);
    }
    return [...zones].slice(0, TIME_ZONE_LIMITS.maxZones);
  },
  serialize: (zones) => zones,
};

export function zoneStore(storage: Storage): ZoneListStore {
  const stored = new StoredState(storage, ZONES_KEY, zoneListCodec);
  return {
    get: () => stored.get(),
    set: (zones) => {
      stored.set(zones);
    },
  };
}

/** Where storage is blocked, the list lasts for the visit. */
export function memoryZoneStore(): ZoneListStore {
  let zones: readonly string[] | null = null;
  return {
    get: () => zones,
    set: (next) => {
      zones = next;
    },
  };
}
