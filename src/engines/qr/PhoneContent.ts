import type { FieldIssue } from './FieldIssue';
import { PhoneNumber } from './PhoneNumber';
import type { QrContent } from './QrContent';
import { UriComponent } from './UriComponent';

export interface PhoneFields {
  readonly number: string;
}

const PREFIX = /^tel:/i;

/** A number to call, as `tel:`. */
export class PhoneContent implements QrContent {
  readonly kind = 'phone';
  readonly number: string;

  constructor(fields: PhoneFields) {
    this.number = fields.number;
  }

  /** Reads a `tel:` link; `undefined` when it is not one, is empty or badly encoded. */
  static parse(text: string): PhoneContent | undefined {
    if (!PREFIX.test(text)) {
      return undefined;
    }
    const number = UriComponent.decode(text.slice('tel:'.length));
    return number === undefined || number === '' ? undefined : new PhoneContent({ number });
  }

  validate(): FieldIssue[] {
    return PhoneNumber.issues('number', this.number);
  }

  toText(): string {
    return `tel:${PhoneNumber.normalize(this.number)}`;
  }
}
