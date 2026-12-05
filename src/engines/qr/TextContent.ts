import type { FieldIssue } from './FieldIssue';
import type { QrContent } from './QrContent';

export interface TextFields {
  readonly text: string;
}

/** A link or any text, encoded as typed. */
export class TextContent implements QrContent {
  readonly kind = 'text';
  readonly text: string;

  constructor(fields: TextFields) {
    this.text = fields.text;
  }

  /** Nothing to check: an empty text is refused when the payload is prepared. */
  validate(): FieldIssue[] {
    return [];
  }

  toText(): string {
    return this.text;
  }
}
