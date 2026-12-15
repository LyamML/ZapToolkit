/** The limits and fixed choices of the time zones tool. */
export const TIME_ZONE_LIMITS = {
  /** Zones in the list at most: a row of the planner each. */
  maxZones: 12,
  /** Years the planner reads: tz data before 1900 is not worth being trusted. */
  firstYear: 1900,
  lastYear: 2200,
  /** Working hours of the planner, in the local time of each zone: from 9:00 to 18:00. */
  workStart: 9,
  workEnd: 18,
  /** Zones the search lists at most. */
  maxResults: 8,
} as const;
