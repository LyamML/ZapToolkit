import type { FieldIssue } from './FieldIssue';
import { PhoneNumber } from './PhoneNumber';
import type { QrContent } from './QrContent';
import { UriComponent } from './UriComponent';

export interface SmsFields {
  readonly number: string;
  readonly message?: string;
}

const COLON_FORM = /^(SMSTO|SMS):/i;

/** A text message to send, as `SMSTO:number:message` (D-043). */
export class SmsContent implements QrContent {
  readonly kind = 'sms';
  readonly number: string;
  readonly message: string;

  constructor(fields: SmsFields) {
    this.number = fields.number;
    this.message = fields.message ?? '';
  }

  /**
   * Reads `SMSTO:number:message`, `SMS:number:message` or the URI `sms:number?body=…`;
   * `undefined` when it is none of them or has no number.
   */
  static parse(text: string): SmsContent | undefined {
    const prefix = COLON_FORM.exec(text);
    if (prefix === null) {
      return undefined;
    }
    const rest = text.slice(prefix[0].length);
    const parsed = SmsContent.isUri(prefix[1] ?? '', rest)
      ? SmsContent.parseUri(rest)
      : SmsContent.parseColon(rest);
    return parsed === undefined || parsed.number === '' ? undefined : parsed;
  }

  validate(): FieldIssue[] {
    return PhoneNumber.issues('number', this.number);
  }

  toText(): string {
    return `SMSTO:${PhoneNumber.normalize(this.number)}:${this.message}`;
  }

  /** `sms:number?body=…` (RFC 5724): never `SMSTO:`, and no colon before the `?`. */
  private static isUri(scheme: string, rest: string): boolean {
    const question = rest.indexOf('?');
    return (
      scheme.toUpperCase() === 'SMS' && question !== -1 && !rest.slice(0, question).includes(':')
    );
  }

  private static parseColon(rest: string): SmsContent {
    const colon = rest.indexOf(':');
    return colon === -1
      ? new SmsContent({ number: rest })
      : new SmsContent({ number: rest.slice(0, colon), message: rest.slice(colon + 1) });
  }

  private static parseUri(rest: string): SmsContent | undefined {
    const question = rest.indexOf('?');
    const number = UriComponent.decode(rest.slice(0, question));
    const query = UriComponent.query(rest.slice(question + 1));
    if (number === undefined || query === undefined) {
      return undefined;
    }
    return new SmsContent({ number, message: query.get('body') ?? '' });
  }
}
