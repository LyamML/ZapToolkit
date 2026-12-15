import { TEMPORAL_IMPLEMENTATIONS } from '../../test-temporal';
import { MeetingPlanner } from './MeetingPlanner';

describe.each(TEMPORAL_IMPLEMENTATIONS)(
  'MeetingPlanner with the $name Temporal',
  ({ api: Temporal }) => {
    const planner = new MeetingPlanner(Temporal);

    it('lays one row per zone over the 24 hours of the day of the reference zone', () => {
      const plan = planner.plan('Europe/Paris', ['Europe/Paris', 'Asia/Tokyo'], '2026-12-11');
      expect(plan.slots).toHaveLength(24);
      expect(plan.slots[0]?.time).toBe('00:00');
      expect(plan.slots[23]?.time).toBe('23:00');
      expect(plan.rows.map((row) => row.zone)).toEqual(['Europe/Paris', 'Asia/Tokyo']);
      const tokyo = plan.rows[1]?.cells;
      expect(tokyo?.[0]).toMatchObject({ time: '08:00', dayShift: 0 });
      expect(tokyo?.[16]).toMatchObject({ time: '00:00', dayShift: 1 });
      expect(plan.rows[0]?.cells.every((cell) => cell.dayShift === 0)).toBe(true);
    });

    it('marks the working hours, 9:00 to 18:00 where each zone is', () => {
      const plan = planner.plan('Europe/Paris', ['Europe/Paris', 'America/New_York'], '2026-12-11');
      const paris = plan.rows[0]?.cells.map((cell) => cell.working);
      expect(paris?.indexOf(true)).toBe(9);
      expect(paris?.lastIndexOf(true)).toBe(17);
      // 09:00 in New York is 15:00 in Paris.
      const newYork = plan.rows[1]?.cells.map((cell) => cell.working);
      expect(newYork?.indexOf(true)).toBe(15);
      expect(newYork?.lastIndexOf(true)).toBe(23);
    });

    it('finds the hours when every zone works, from and to a time of the reference zone', () => {
      const plan = planner.plan('Europe/Paris', ['Europe/Paris', 'America/New_York'], '2026-12-11');
      expect(plan.shared).toEqual([{ from: '15:00', to: '18:00' }]);
      expect(
        planner.plan('Europe/Paris', ['Europe/Paris', 'Asia/Tokyo'], '2026-12-11').shared,
      ).toEqual([{ from: '09:00', to: '10:00' }]);
      expect(
        planner.plan('Europe/Paris', ['Europe/Paris', 'America/Los_Angeles'], '2026-12-11').shared,
      ).toEqual([]);
      expect(planner.plan('Europe/Paris', ['Europe/Paris'], '2026-12-11').shared).toEqual([
        { from: '09:00', to: '18:00' },
      ]);
    });

    it('counts the hours of a half-hour zone from where its clock starts them', () => {
      const plan = planner.plan('Europe/Paris', ['Europe/Paris', 'Asia/Kolkata'], '2026-12-11');
      const india = plan.rows[1]?.cells;
      expect(india?.[0]).toMatchObject({ time: '04:30' });
      // 09:00 in Paris is 13:30 in India: they work together until 18:00 there, slot of 13:00 here.
      expect(india?.[8]).toMatchObject({ time: '12:30', working: true });
      expect(india?.[7]).toMatchObject({ time: '11:30', working: true });
      expect(plan.shared).toEqual([{ from: '09:00', to: '14:00' }]);
    });

    it('has 23 or 25 slots on the days clocks change', () => {
      expect(planner.plan('Europe/Paris', ['Europe/Paris'], '2026-03-29').slots).toHaveLength(23);
      expect(planner.plan('Europe/Paris', ['Europe/Paris'], '2026-10-25').slots).toHaveLength(25);
      const spring = planner.plan('Europe/Paris', ['Europe/Paris'], '2026-03-29');
      expect(spring.slots.map((slot) => slot.time).slice(1, 4)).toEqual([
        '01:00',
        '03:00',
        '04:00',
      ]);
    });

    it('points at the slot of the chosen instant, if it is that day', () => {
      const at = (iso: string) =>
        planner.plan('Europe/Paris', ['Europe/Paris'], '2026-12-11', Temporal.Instant.from(iso))
          .selected;
      expect(at('2026-12-11T13:30:00Z')).toBe(14);
      expect(at('2026-12-11T23:30:00Z')).toBeUndefined();
      expect(planner.plan('Europe/Paris', ['Europe/Paris'], '2026-12-11').selected).toBeUndefined();
    });
  },
);
