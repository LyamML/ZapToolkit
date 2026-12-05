import { EventContent, ICS_PRODUCT_ID } from './EventContent';
import type { EventFields } from './EventContent';

const CRLF = '\r\n';
const start = new Date(Date.UTC(2026, 11, 5, 14, 0, 0));
const end = new Date(Date.UTC(2026, 11, 5, 15, 30, 0));

function event(fields: Partial<EventFields> = {}): EventContent {
  return new EventContent({ title: 'Réunion', start, end, ...fields });
}

describe('EventContent', () => {
  describe('encoding', () => {
    it('writes a VEVENT in UTC with CRLF line ends', () => {
      expect(event({ location: 'Salle 2', description: 'Ordre du jour' }).toText()).toBe(
        [
          'BEGIN:VEVENT',
          'SUMMARY:Réunion',
          'DTSTART:20261205T140000Z',
          'DTEND:20261205T153000Z',
          'LOCATION:Salle 2',
          'DESCRIPTION:Ordre du jour',
          'END:VEVENT',
        ].join(CRLF),
      );
    });

    it('leaves out the end, location and description when empty', () => {
      expect(event({ end: undefined }).toText()).toBe(
        ['BEGIN:VEVENT', 'SUMMARY:Réunion', 'DTSTART:20261205T140000Z', 'END:VEVENT'].join(CRLF),
      );
    });

    it('writes an all-day event as local dates, the end being the day after the last one', () => {
      const content = event({
        allDay: true,
        start: new Date(2026, 11, 24),
        end: new Date(2026, 11, 26, 18, 0),
      });

      expect(content.toText()).toContain(
        `DTSTART;VALUE=DATE:20261224${CRLF}DTEND;VALUE=DATE:20261227${CRLF}`,
      );
    });

    it('escapes text values (RFC 5545)', () => {
      expect(event({ title: 'A, B; C\\D\nE' }).toText()).toContain('SUMMARY:A\\, B\\; C\\\\D\\nE');
    });

    it('folds lines longer than 75 bytes without cutting a character in two', () => {
      const description = 'é'.repeat(80);
      const lines = event({ description }).toText().split(CRLF);
      const folded = lines.slice(
        lines.findIndex((line) => line.startsWith('DESCRIPTION:')),
        -1,
      );

      expect(folded.length).toBeGreaterThan(1);
      for (const line of folded) {
        expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
      }
      expect(folded.slice(1).every((line) => line.startsWith(' '))).toBe(true);
      expect(folded.map((line, index) => (index === 0 ? line : line.slice(1))).join('')).toBe(
        `DESCRIPTION:${description}`,
      );
    });

    it('refuses to write an event without a valid start', () => {
      expect(() => event({ start: undefined }).toText()).toThrow(RangeError);
    });

    it('has the event kind and is not all-day by default', () => {
      expect(event().kind).toBe('event');
      expect(event().allDay).toBe(false);
    });
  });

  describe('validation', () => {
    it('accepts a valid event, and an end equal to the start', () => {
      expect(event().validate()).toEqual([]);
      expect(event({ end: start }).validate()).toEqual([]);
    });

    it('needs a title and a start', () => {
      expect(event({ title: ' ', start: undefined }).validate()).toEqual([
        { field: 'title', code: 'required' },
        { field: 'start', code: 'required' },
      ]);
    });

    it('refuses invalid dates', () => {
      expect(event({ start: new Date(Number.NaN), end: new Date(Number.NaN) }).validate()).toEqual([
        { field: 'start', code: 'invalid-date' },
        { field: 'end', code: 'invalid-date' },
      ]);
    });

    it('refuses an end before the start', () => {
      expect(event({ end: new Date(start.getTime() - 1000) }).validate()).toEqual([
        { field: 'end', code: 'end-before-start' },
      ]);
    });

    it('compares whole days for an all-day event', () => {
      const allDay = { allDay: true, start: new Date(2026, 11, 5, 20) };

      expect(event({ ...allDay, end: new Date(2026, 11, 5, 8) }).validate()).toEqual([]);
      expect(event({ ...allDay, end: new Date(2026, 11, 4, 23) }).validate()).toEqual([
        { field: 'end', code: 'end-before-start' },
      ]);
    });
  });

  describe('.ics file (D-043 § 6)', () => {
    const options = {
      uid: 'fixed-uid',
      stamp: new Date(Date.UTC(2026, 11, 1, 9, 0, 0)),
      productId: '-//Test//QR//EN',
    };

    it('wraps the event in a VCALENDAR with UID and DTSTAMP, CRLF after every line', () => {
      expect(event().toIcsFile(options)).toBe(
        [
          'BEGIN:VCALENDAR',
          'VERSION:2.0',
          'PRODID:-//Test//QR//EN',
          'BEGIN:VEVENT',
          'UID:fixed-uid',
          'DTSTAMP:20261201T090000Z',
          'SUMMARY:Réunion',
          'DTSTART:20261205T140000Z',
          'DTEND:20261205T153000Z',
          'END:VEVENT',
          'END:VCALENDAR',
          '',
        ].join(CRLF),
      );
    });

    it('is rewritten from the fields read, never from the raw text: read → fields → file → read', () => {
      const read = [
        'BEGIN:VEVENT',
        'SUMMARY:Pot\\, salle 2',
        'DTSTART;VALUE=DATE:20261224',
        'DTEND;VALUE=DATE:20261225',
        'ATTACH:https://piege.example/x',
        'END:VEVENT',
      ].join('\n');
      const parsed = EventContent.parse(read);
      const file = parsed?.toIcsFile(options) ?? '';

      expect(file).not.toContain('piege');
      expect(EventContent.parse(file)).toEqual(parsed);
    });
  });

  describe('parsing', () => {
    it('reads back what it writes, folded and escaped lines included', () => {
      const content = event({
        title: 'A, B; C\\D\nE',
        location: 'Salle 2',
        description: 'é'.repeat(80),
      });

      expect(EventContent.parse(content.toText())).toEqual(content);
    });

    it('reads back an all-day event', () => {
      const content = event({
        allDay: true,
        start: new Date(2026, 11, 24),
        end: new Date(2026, 11, 26),
      });

      expect(EventContent.parse(content.toText())).toEqual(content);
    });

    it('reads an event wrapped in a VCALENDAR, with LF line ends and local times', () => {
      const text = [
        'BEGIN:VCALENDAR',
        'BEGIN:VEVENT',
        'SUMMARY:Pot',
        'DTSTART;TZID=Europe/Paris:20261205T180000',
        'X-OTHER:ignored',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\n');

      expect(EventContent.parse(text)).toEqual(
        new EventContent({ title: 'Pot', start: new Date(2026, 11, 5, 18, 0, 0) }),
      );
    });

    it('gives nothing back without a valid start or without END:VEVENT', () => {
      expect(EventContent.parse('BEGIN:VEVENT\nSUMMARY:A\nEND:VEVENT')).toBeUndefined();
      expect(
        EventContent.parse('BEGIN:VEVENT\nSUMMARY:A\nDTSTART:2026-12-05\nEND:VEVENT'),
      ).toBeUndefined();
      expect(EventContent.parse('BEGIN:VEVENT\nDTSTART:20261205\n')).toBeUndefined();
      expect(EventContent.parse('SUMMARY:A')).toBeUndefined();
    });

    it('ignores an end it cannot read', () => {
      const text = 'BEGIN:VEVENT\nSUMMARY:A\nDTSTART:20261205T140000Z\nDTEND:soon\nEND:VEVENT';

      expect(EventContent.parse(text)?.end).toBeUndefined();
    });

    it.each(['20261345T120000Z', '20261231T250000Z', '20260230', '20261205T126000'])(
      'refuses an impossible date: %s',
      (value) => {
        expect(EventContent.parse(`BEGIN:VEVENT\nDTSTART:${value}\nEND:VEVENT`)).toBeUndefined();
      },
    );

    it('treats an end not after the start as no end, never rewriting DTEND = DTSTART', () => {
      const allDay =
        'BEGIN:VEVENT\nDTSTART;VALUE=DATE:20261224\nDTEND;VALUE=DATE:20261224\nEND:VEVENT';
      const timed = 'BEGIN:VEVENT\nDTSTART:20261205T140000Z\nDTEND:20261205T130000Z\nEND:VEVENT';

      expect(EventContent.parse(allDay)?.end).toBeUndefined();
      expect(EventContent.parse(timed)?.end).toBeUndefined();
    });

    it('skips nested components such as VALARM', () => {
      const text = [
        'BEGIN:VEVENT',
        'DTSTART:20261205T140000Z',
        'BEGIN:VALARM',
        'DESCRIPTION:Piège',
        'TRIGGER:-PT15M',
        'END:VALARM',
        'SUMMARY:Vrai titre',
        'END:VEVENT',
      ].join('\n');

      expect(EventContent.parse(text)).toMatchObject({ title: 'Vrai titre', description: '' });
    });
  });

  describe('fromScanned', () => {
    it('gives an event read without an end a one-hour end', () => {
      const read = new EventContent({ title: 'A', start });

      expect(EventContent.fromScanned(read).end).toEqual(new Date(start.getTime() + 3_600_000));
    });

    it('gives an all-day event read without an end its single day', () => {
      const day = new Date(2026, 11, 24);
      const filled = EventContent.fromScanned(
        new EventContent({ title: 'A', start: day, allDay: true }),
      );

      expect(filled.end).toEqual(day);
      expect(filled.toText()).toContain('DTEND;VALUE=DATE:20261225');
    });

    it('keeps an end that was read', () => {
      expect(EventContent.fromScanned(event())).toEqual(event());
    });

    it('leaves an event without a valid start as it is', () => {
      const broken = new EventContent({ title: 'A', start: undefined });

      expect(EventContent.fromScanned(broken)).toBe(broken);
    });
  });

  describe('trapped codes (spec § 6, A12)', () => {
    it('writes no VALARM, ATTENDEE, RRULE or other property it does not know into the .ics', () => {
      const read = [
        'BEGIN:VCALENDAR',
        'METHOD:REQUEST',
        'BEGIN:VEVENT',
        'SUMMARY:Pot',
        'DTSTART:20261205T170000Z',
        'RRULE:FREQ=MINUTELY',
        'ATTENDEE:mailto:victime@exemple.fr',
        'ORGANIZER:mailto:pirate@exemple.fr',
        'URL:javascript:alert(1)',
        'BEGIN:VALARM',
        'ACTION:AUDIO',
        'ATTACH:https://piege.example/son.mp3',
        'END:VALARM',
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n');
      const parsed = EventContent.parse(read);
      const file =
        parsed === undefined
          ? ''
          : EventContent.fromScanned(parsed).toIcsFile({
              uid: 'u',
              stamp: start,
              productId: ICS_PRODUCT_ID,
            });

      expect(file).not.toMatch(/VALARM|ATTENDEE|RRULE|ORGANIZER|METHOD|URL|piege|javascript/);
      expect(file).toContain('SUMMARY:Pot');
    });

    it('cannot inject a property through a title with a line break', () => {
      const file = event({ title: 'A\r\nATTENDEE:mailto:x@y' }).toIcsFile({
        uid: 'u',
        stamp: start,
        productId: ICS_PRODUCT_ID,
      });

      expect(file.split('\r\n').some((line) => line.startsWith('ATTENDEE'))).toBe(false);
    });
  });

  it('exposes the product identifier chosen by the owner (D-043 § 7)', () => {
    expect(ICS_PRODUCT_ID).toBe('-//Zap//QR codes//EN');
  });
});
