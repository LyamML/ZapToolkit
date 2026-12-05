import {
  ContactContent,
  type ContactFields,
  type ContactFormat,
} from '../../engines/qr/ContactContent';
import type { ScannedContent } from '../../engines/qr/ContentAnalyzer';
import { EmailContent } from '../../engines/qr/EmailContent';
import { EventContent } from '../../engines/qr/EventContent';
import { PhoneContent } from '../../engines/qr/PhoneContent';
import type { ContentKind, QrContent } from '../../engines/qr/QrContent';
import { SmsContent } from '../../engines/qr/SmsContent';
import { TextContent } from '../../engines/qr/TextContent';
import { WifiContent, type WifiSecurity } from '../../engines/qr/WifiContent';

/** What each form holds: the strings of its inputs, as typed. */
export interface ContentForms {
  readonly text: { readonly text: string };
  readonly wifi: {
    readonly ssid: string;
    readonly security: WifiSecurity;
    readonly password: string;
    readonly hidden: boolean;
  };
  readonly contact: ContactFields & { readonly format: ContactFormat };
  readonly email: { readonly address: string; readonly subject: string; readonly body: string };
  readonly sms: { readonly number: string; readonly message: string };
  readonly phone: { readonly number: string };
  readonly event: {
    readonly title: string;
    /** `YYYY-MM-DDTHH:mm` (local time), or `YYYY-MM-DD` for an all-day event. */
    readonly start: string;
    readonly end: string;
    readonly allDay: boolean;
    readonly location: string;
    readonly description: string;
  };
}

/** The templates of the type picker, in the order shown (spec A3, D-043 § 6). */
export const CONTENT_KINDS = [
  'text',
  'wifi',
  'contact',
  'email',
  'sms',
  'phone',
  'event',
] as const satisfies readonly ContentKind[];

export const EMPTY_FORMS: ContentForms = {
  text: { text: '' },
  wifi: { ssid: '', security: 'WPA', password: '', hidden: false },
  contact: {
    firstName: '',
    lastName: '',
    organization: '',
    title: '',
    mobilePhone: '',
    workPhone: '',
    email: '',
    website: '',
    address: '',
    note: '',
    format: 'vcard3',
  },
  email: { address: '', subject: '', body: '' },
  sms: { number: '', message: '' },
  phone: { number: '' },
  event: { title: '', start: '', end: '', allDay: false, location: '', description: '' },
};

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/**
 * A date input's value as a local date; `undefined` when empty, an invalid date when it does
 * not read (the event's own check then reports it).
 */
function localDate(value: string, allDay: boolean): Date | undefined {
  if (value === '') {
    return undefined;
  }
  const match = (allDay ? DATE : DATE_TIME).exec(value);
  if (match === null) {
    return new Date(Number.NaN);
  }
  const [year = 0, month = 1, day = 1, hours = 0, minutes = 0] = match.slice(1).map(Number);
  return new Date(year, month - 1, day, hours, minutes);
}

const pad = (value: number): string => String(value).padStart(2, '0');

/** A date as a date input shows it, in local time. */
function inputDate(date: Date | undefined, allDay: boolean): string {
  if (date === undefined || Number.isNaN(date.getTime())) {
    return '';
  }
  const day = `${String(date.getFullYear()).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return allDay ? day : `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** The content model of a form, ready to check and encode. */
export function contentOf(kind: ContentKind, forms: ContentForms): QrContent {
  switch (kind) {
    case 'text':
      return new TextContent(forms.text);
    case 'wifi':
      return new WifiContent(forms.wifi);
    case 'contact': {
      const { format, ...fields } = forms.contact;
      return new ContactContent(fields, format);
    }
    case 'email':
      return new EmailContent(forms.email);
    case 'sms':
      return new SmsContent(forms.sms);
    case 'phone':
      return new PhoneContent(forms.phone);
    case 'event': {
      const { allDay } = forms.event;
      return new EventContent({
        ...forms.event,
        start: localDate(forms.event.start, allDay),
        end: localDate(forms.event.end, allDay),
      });
    }
  }
}

/** The template and form that recreate a code that was read (A13, the reverse way of D-025). */
export function formOfScanned(scanned: ScannedContent): {
  readonly kind: ContentKind;
  readonly change: Partial<ContentForms>;
} {
  switch (scanned.kind) {
    case 'url':
    case 'geo':
    case 'text':
      return { kind: 'text', change: { text: { text: scanned.raw } } };
    case 'wifi': {
      const { ssid, security, password, hidden } = scanned.content;
      return { kind: 'wifi', change: { wifi: { ssid, security, password, hidden } } };
    }
    case 'contact':
      return {
        kind: 'contact',
        change: { contact: { ...scanned.content.fields, format: scanned.content.format } },
      };
    case 'email': {
      const { address, subject, body } = scanned.content;
      return { kind: 'email', change: { email: { address, subject, body } } };
    }
    case 'sms': {
      const { number, message } = scanned.content;
      return { kind: 'sms', change: { sms: { number, message } } };
    }
    case 'phone':
      return { kind: 'phone', change: { phone: { number: scanned.content.number } } };
    case 'event': {
      const event = scanned.content;
      return {
        kind: 'event',
        change: {
          event: {
            title: event.title,
            start: inputDate(event.start, event.allDay),
            end: inputDate(event.end, event.allDay),
            allDay: event.allDay,
            location: event.location,
            description: event.description,
          },
        },
      };
    }
  }
}
