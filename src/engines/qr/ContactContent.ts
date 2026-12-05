import { ContentLines } from './ContentLines';
import { EmailAddress } from './EmailAddress';
import { FieldEscaper } from './FieldEscaper';
import type { FieldIssue } from './FieldIssue';
import { PhoneNumber } from './PhoneNumber';
import type { QrContent } from './QrContent';
import { QuotedPrintable } from './QuotedPrintable';
import { UrlInspector } from './UrlInspector';

export interface ContactFields {
  readonly firstName: string;
  readonly lastName: string;
  readonly organization: string;
  readonly title: string;
  readonly mobilePhone: string;
  readonly workPhone: string;
  readonly email: string;
  readonly website: string;
  /** Free text, line breaks allowed. */
  readonly address: string;
  readonly note: string;
}

/** vCard 3.0 by default; MeCard is the compact option (D-043). */
export type ContactFormat = 'vcard3' | 'mecard';

const EMPTY: ContactFields = {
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
};

const MECARD_PREFIX = /^MECARD:/i;
const VCARD_BEGIN = /^BEGIN:VCARD$/i;
const VCARD_END = /^END:VCARD$/i;

type MutableFields = { -readonly [K in keyof ContactFields]: ContactFields[K] };

/** Fields a reading may hold in a form that is never written back (spec A12). */
export type DroppedContactField = 'mobilePhone' | 'workPhone' | 'email' | 'website';

export interface SanitizedContact {
  readonly content: ContactContent;
  /** Fields left out, for the remark shown to the user. */
  readonly dropped: readonly DroppedContactField[];
}

const urlInspector = new UrlInspector();

/** A business card. */
export class ContactContent implements QrContent {
  readonly kind = 'contact';
  readonly fields: ContactFields;

  constructor(
    fields: Partial<ContactFields>,
    readonly format: ContactFormat = 'vcard3',
  ) {
    this.fields = { ...EMPTY, ...fields };
  }

  /** Reads a vCard or a MeCard back into its fields; `undefined` when it is neither. */
  static parse(text: string): ContactContent | undefined {
    return MECARD_PREFIX.test(text)
      ? ContactContent.parseMeCard(text)
      : ContactContent.parseVCard(text);
  }

  /**
   * The contact to show and save after a reading: invalid phones and e-mail, and any
   * website that is not a plain http(s) link, are left out and listed (spec A12).
   */
  static fromScanned(content: ContactContent): SanitizedContact {
    const dropped = content.invalidFields();
    if (dropped.length === 0) {
      return { content, dropped };
    }
    const fields: MutableFields = { ...content.fields };
    for (const field of dropped) {
      fields[field] = '';
    }
    return { content: new ContactContent(fields, content.format), dropped };
  }

  validate(): FieldIssue[] {
    const { firstName, lastName, organization, email, mobilePhone, workPhone } = this.fields;
    const issues: FieldIssue[] = [];
    if ([firstName, lastName, organization].every((value) => value.trim() === '')) {
      issues.push({ field: 'name', code: 'name-or-organization' });
    }
    if (email !== '' && !EmailAddress.isValid(email)) {
      issues.push({ field: 'email', code: 'email-format' });
    }
    for (const [field, number] of [
      ['mobilePhone', mobilePhone],
      ['workPhone', workPhone],
    ] as const) {
      if (number !== '' && !PhoneNumber.isValid(number)) {
        issues.push({ field, code: 'phone-characters' });
      }
    }
    return issues;
  }

  toText(): string {
    return this.format === 'mecard' ? this.toMeCard() : ContentLines.join(this.vCardLines());
  }

  /**
   * A `.vcf` file rewritten from the fields (never the raw text that was read), always in
   * vCard 3.0 whatever the format of the code, with folded lines and a final CRLF.
   */
  toVcfFile(): string {
    return ContentLines.file(ContactContent.fromScanned(this).content.vCardLines());
  }

  /** Fields that must not reach a file: bad phones or e-mail, website other than http(s). */
  private invalidFields(): DroppedContactField[] {
    const { mobilePhone, workPhone, email, website } = this.fields;
    const invalid: [DroppedContactField, boolean][] = [
      ['mobilePhone', mobilePhone !== '' && !PhoneNumber.isValid(mobilePhone)],
      ['workPhone', workPhone !== '' && !PhoneNumber.isValid(workPhone)],
      ['email', email !== '' && !EmailAddress.isValid(email)],
      [
        'website',
        // The URL parser drops line breaks, so they are refused before it sees them.
        website !== '' && (/[\r\n\t]/.test(website) || !urlInspector.inspect(website).linkable),
      ],
    ];
    return invalid.filter(([, bad]) => bad).map(([field]) => field);
  }

  private vCardLines(): string[] {
    const f = this.fields;
    const text = FieldEscaper.vText;
    const fullName = [f.firstName, f.lastName].filter((part) => part !== '').join(' ');
    const optional: [string, string][] = [
      ['ORG', text(f.organization)],
      ['TITLE', text(f.title)],
      ['TEL;TYPE=CELL', PhoneNumber.normalize(f.mobilePhone)],
      ['TEL;TYPE=WORK', PhoneNumber.normalize(f.workPhone)],
      ['EMAIL', text(f.email)],
      // A URL is a URI value, not text: it is not escaped (RFC 2426 § 3.6.8).
      ['URL', f.website.replace(/[\r\n]/g, '')],
      ['ADR', f.address === '' ? '' : `;;${text(f.address)};;;;`],
      ['NOTE', text(f.note)],
    ];
    return [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `N:${text(f.lastName)};${text(f.firstName)};;;`,
      `FN:${text(fullName === '' ? f.organization : fullName)}`,
      ...optional.filter(([, value]) => value !== '').map(([name, value]) => `${name}:${value}`),
      'END:VCARD',
    ];
  }

  private toMeCard(): string {
    const f = this.fields;
    const escape = FieldEscaper.meCard;
    const hasName = f.firstName !== '' || f.lastName !== '';
    const parts: [string, string][] = [
      ['N', hasName ? `${escape(f.lastName)},${escape(f.firstName)}` : ''],
      ['ORG', escape(f.organization)],
      ['TEL', PhoneNumber.normalize(f.mobilePhone)],
      ['TEL', PhoneNumber.normalize(f.workPhone)],
      ['EMAIL', escape(f.email)],
      ['URL', escape(f.website)],
      ['ADR', escape(f.address)],
      ['NOTE', escape(f.note)],
    ];
    const body = parts
      .filter(([, value]) => value !== '')
      .map(([key, value]) => `${key}:${value};`);
    return `MECARD:${body.join('')};`;
  }

  private static parseMeCard(text: string): ContactContent | undefined {
    const fields: MutableFields = { ...EMPTY };
    for (const part of FieldEscaper.split(text.slice('MECARD:'.length), ';')) {
      const colon = part.indexOf(':');
      if (colon <= 0) {
        continue;
      }
      const key = part.slice(0, colon).toUpperCase();
      const raw = part.slice(colon + 1);
      const value = FieldEscaper.unMeCard(raw);
      switch (key) {
        case 'N': {
          const [last = '', first = ''] = FieldEscaper.split(raw, ',').map(FieldEscaper.unMeCard);
          fields.lastName = last;
          fields.firstName = first;
          break;
        }
        case 'TEL':
          ContactContent.addPhone(fields, value, undefined);
          break;
        case 'ORG':
          fields.organization = value;
          break;
        case 'EMAIL':
          fields.email = value;
          break;
        case 'URL':
          fields.website = value;
          break;
        case 'ADR':
          fields.address = value;
          break;
        case 'NOTE':
          fields.note = value;
          break;
      }
    }
    return ContactContent.withName(fields, 'mecard');
  }

  private static parseVCard(text: string): ContactContent | undefined {
    const lines = ContactContent.joinSoftBreaks(ContentLines.unfold(text.trim()));
    if (!VCARD_BEGIN.test(lines[0] ?? '') || !lines.some((line) => VCARD_END.test(line))) {
      return undefined;
    }
    const fields: MutableFields = { ...EMPTY };
    let fullName = '';
    const components = (value: string): string[] =>
      FieldEscaper.split(value, ';').map(FieldEscaper.unVText);
    for (const line of lines) {
      const property = ContentLines.parse(line);
      if (property === undefined) {
        continue;
      }
      const { name, params } = property;
      const value = QuotedPrintable.isEncoded(params)
        ? QuotedPrintable.decode(property.value, ContactContent.charsetOf(params))
        : property.value;
      switch (name) {
        case 'N': {
          const [last = '', first = ''] = components(value);
          fields.lastName = last;
          fields.firstName = first;
          break;
        }
        case 'FN':
          fullName = FieldEscaper.unVText(value);
          break;
        case 'ORG':
          fields.organization = ContactContent.joinFilled(components(value), ', ');
          break;
        case 'ADR':
          fields.address = ContactContent.joinFilled(components(value), ', ');
          break;
        case 'TITLE':
          fields.title = FieldEscaper.unVText(value);
          break;
        case 'NOTE':
          fields.note = FieldEscaper.unVText(value);
          break;
        case 'EMAIL':
          fields.email = FieldEscaper.unVText(value);
          break;
        case 'URL':
          fields.website = value;
          break;
        case 'TEL':
          ContactContent.addPhone(fields, value, params.join(';'));
          break;
      }
    }
    if (fields.firstName === '' && fields.lastName === '' && fullName !== fields.organization) {
      fields.firstName = fullName;
    }
    return ContactContent.withName(fields, 'vcard3');
  }

  /** vCard 2.1: a quoted-printable value ending with `=` goes on with the next line. */
  private static joinSoftBreaks(lines: readonly string[]): string[] {
    const joined: string[] = [];
    for (let index = 0; index < lines.length; index += 1) {
      let line = lines[index] ?? '';
      const params = ContentLines.parse(line)?.params ?? [];
      if (QuotedPrintable.isEncoded(params)) {
        while (line.endsWith('=') && index + 1 < lines.length) {
          index += 1;
          line = line.slice(0, -1) + (lines[index] ?? '');
        }
      }
      joined.push(line);
    }
    return joined;
  }

  private static charsetOf(params: readonly string[]): string | undefined {
    return params.find((param) => param.startsWith('CHARSET='))?.slice('CHARSET='.length);
  }

  /** Puts a phone in the slot its type names, or in the first free slot (mobile, then work). */
  private static addPhone(fields: MutableFields, number: string, params: string | undefined): void {
    const types = params ?? '';
    if (/\bCELL\b/.test(types)) {
      fields.mobilePhone = number;
    } else if (/\bWORK\b/.test(types)) {
      fields.workPhone = number;
    } else if (fields.mobilePhone === '') {
      fields.mobilePhone = number;
    } else if (fields.workPhone === '') {
      fields.workPhone = number;
    }
  }

  private static joinFilled(parts: readonly string[], separator: string): string {
    return parts.filter((part) => part !== '').join(separator);
  }

  private static withName(
    fields: ContactFields,
    format: ContactFormat,
  ): ContactContent | undefined {
    const named = fields.firstName !== '' || fields.lastName !== '' || fields.organization !== '';
    return named ? new ContactContent(fields, format) : undefined;
  }
}
