import { StoredState, type Codec } from '../../app/local/StoredState';
import { TOOL_DATA_PREFIX } from '../../app/local/toolData';
import { DATE_LIMITS } from '../../engines/dates/DateLimits';
import type { ZoneListStore } from './DateConverterSession';

/** The only thing the tool keeps (spec 2.4): zone names. « Effacer les données locales » forgets it. */
export const ZONES_KEY = `${TOOL_DATA_PREFIX}date-converter.zones`;

/** An IANA name, never a raw offset (`+05:00`); nothing that could carry anything else. */
const ZONE_NAME = /^[A-Za-z][A-Za-z0-9_+\-/]{0,63}$/;

export const zoneListCodec: Codec<readonly string[] | null> = {
  empty: null,
  parse(data) {
    if (!Array.isArray(data)) return null;
    return data
      .filter((zone): zone is string => typeof zone === 'string' && ZONE_NAME.test(zone))
      .slice(0, DATE_LIMITS.maxZones);
  },
  serialize: (zones) => zones,
};

/** The list of other time zones, in this browser's storage. */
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
