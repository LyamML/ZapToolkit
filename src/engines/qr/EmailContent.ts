import { EmailAddress } from './EmailAddress';
import { FieldEscaper } from './FieldEscaper';
import type { FieldIssue } from './FieldIssue';
import type { QrContent } from './QrContent';
import { UriComponent } from './UriComponent';

export interface EmailFields {
  readonly address: string;
  readonly subject?: string;
  readonly body?: string;
}

const MAILTO = /^mailto:/i;
const MATMSG = /^MATMSG:/i;

/** An e-mail to write, as a `mailto:` link (RFC 6068). */
export class EmailContent implements QrContent {
  readonly kind = 'email';
  readonly address: string;
  readonly subject: string;
  readonly body: string;

  constructor(fields: EmailFields) {
    this.address = fields.address;
    this.subject = fields.subject ?? '';
    this.body = fields.body ?? '';
  }

  /** Reads a `mailto:` link or a `MATMSG:` text; `undefined` when it is neither or is broken. */
  static parse(text: string): EmailContent | undefined {
    if (MATMSG.test(text)) {
      return EmailContent.parseMatMsg(text);
    }
    if (!MAILTO.test(text)) {
      return undefined;
    }
    const rest = text.slice('mailto:'.length);
    const question = rest.indexOf('?');
    const address = UriComponent.decode(question === -1 ? rest : rest.slice(0, question));
    const query = UriComponent.query(question === -1 ? '' : rest.slice(question + 1));
    if (address === undefined || query === undefined) {
      return undefined;
    }
    return new EmailContent({
      address,
      subject: query.get('subject') ?? '',
      body: (query.get('body') ?? '').replace(/\r\n/g, '\n'),
    });
  }

  validate(): FieldIssue[] {
    if (this.address === '') {
      return [{ field: 'address', code: 'required' }];
    }
    return EmailAddress.isValid(this.address) ? [] : [{ field: 'address', code: 'email-format' }];
  }

  toText(): string {
    const parameters: string[] = [];
    if (this.subject !== '') {
      parameters.push(`subject=${encodeURIComponent(this.subject)}`);
    }
    if (this.body !== '') {
      // RFC 6068 § 5: line breaks in a body are written CRLF.
      parameters.push(`body=${encodeURIComponent(this.body.replace(/\r\n|\r|\n/g, '\r\n'))}`);
    }
    const query = parameters.length === 0 ? '' : `?${parameters.join('&')}`;
    // RFC 6068 § 2: the address is percent-encoded in UTF-8; `@` stays as it is.
    return `mailto:${encodeURIComponent(this.address).replace(/%40/g, '@')}${query}`;
  }

  /** `MATMSG:TO:…;SUB:…;BODY:…;;`; `undefined` without a recipient (E15). */
  private static parseMatMsg(text: string): EmailContent | undefined {
    const values = new Map<string, string>();
    for (const part of FieldEscaper.split(text.slice('MATMSG:'.length), ';')) {
      const colon = part.indexOf(':');
      if (colon > 0) {
        values.set(
          part.slice(0, colon).toUpperCase(),
          FieldEscaper.unMeCard(part.slice(colon + 1)),
        );
      }
    }
    const address = values.get('TO') ?? '';
    if (address === '') {
      return undefined;
    }
    return new EmailContent({
      address,
      subject: values.get('SUB') ?? '',
      body: values.get('BODY') ?? '',
    });
  }
}
