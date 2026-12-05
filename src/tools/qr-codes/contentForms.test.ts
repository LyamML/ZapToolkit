import { ContentAnalyzer } from '../../engines/qr/ContentAnalyzer';
import { EventContent } from '../../engines/qr/EventContent';
import { SAMPLE_CONTENTS } from '../../engines/qr/testing';
import {
  CONTENT_KINDS,
  EMPTY_FORMS,
  contentOf,
  formOfScanned,
  type ContentForms,
} from './contentForms';

const analyzer = new ContentAnalyzer();

function eventOf(forms: ContentForms): EventContent {
  const content = contentOf('event', forms);
  if (!(content instanceof EventContent)) {
    throw new TypeError('Not an event');
  }
  return content;
}

describe('content forms', () => {
  it('offers the seven templates of the spec, phone included', () => {
    expect(CONTENT_KINDS).toEqual(['text', 'wifi', 'contact', 'email', 'sms', 'phone', 'event']);
  });

  it.each(CONTENT_KINDS)('builds a %s content from its form', (kind) => {
    expect(contentOf(kind, EMPTY_FORMS).kind).toBe(kind);
  });

  it('reads date inputs as local time', () => {
    const forms: ContentForms = {
      ...EMPTY_FORMS,
      event: { ...EMPTY_FORMS.event, title: 'Pot', start: '2026-12-05T17:30', end: '' },
    };
    const event = eventOf(forms);

    expect(event.start).toEqual(new Date(2026, 11, 5, 17, 30));
    expect(event.end).toBeUndefined();
  });

  it('reads the dates of an all-day event as days', () => {
    const forms: ContentForms = {
      ...EMPTY_FORMS,
      event: {
        ...EMPTY_FORMS.event,
        title: 'Salon',
        start: '2026-12-05',
        end: '2026-12-06',
        allDay: true,
      },
    };
    const event = eventOf(forms);

    expect(event.start).toEqual(new Date(2026, 11, 5));
    expect(event.end).toEqual(new Date(2026, 11, 6));
  });

  it('turns a date that does not read into an invalid date, for the event to report', () => {
    const forms: ContentForms = {
      ...EMPTY_FORMS,
      event: { ...EMPTY_FORMS.event, title: 'X', start: '05/12/2026' },
    };

    expect(contentOf('event', forms).validate()).toEqual([
      { field: 'start', code: 'invalid-date' },
    ]);
  });

  it('keeps the compact MeCard option of a contact', () => {
    const forms: ContentForms = {
      ...EMPTY_FORMS,
      contact: { ...EMPTY_FORMS.contact, lastName: 'Martin', format: 'mecard' },
    };

    expect(contentOf('contact', forms).toText()).toMatch(/^MECARD:/);
  });

  it.each(SAMPLE_CONTENTS.map((content) => [content.kind, content] as const))(
    'recreates a %s code that was read, with the same text (A13)',
    (_, content) => {
      const text = content.toText();
      const { kind, change } = formOfScanned(analyzer.analyze(text));

      expect(contentOf(kind, { ...EMPTY_FORMS, ...change }).toText()).toBe(text);
    },
  );

  it.each([
    ['a link', 'https://exemple.fr'],
    ['a position', 'geo:48.85,2.35'],
    ['a plain text', 'Salle B204'],
  ])('recreates %s as a text', (_, raw) => {
    expect(formOfScanned(analyzer.analyze(raw))).toEqual({
      kind: 'text',
      change: { text: { text: raw } },
    });
  });

  it('recreates an all-day event with day inputs', () => {
    const scanned = analyzer.analyze(
      'BEGIN:VEVENT\r\nSUMMARY:Salon\r\nDTSTART;VALUE=DATE:20261205\r\nEND:VEVENT',
    );

    expect(formOfScanned(scanned).change.event).toMatchObject({
      start: '2026-12-05',
      end: '',
      allDay: true,
    });
  });
});
