import type { FieldIssue } from './FieldIssue';

export type ContentKind = 'text' | 'wifi' | 'contact' | 'email' | 'sms' | 'phone' | 'event';

/**
 * What a QR code can be made from: a content model knows its fields, checks them and
 * writes the text the code will hold. Each model also has a static `parse`, its inverse.
 */
export interface QrContent {
  readonly kind: ContentKind;
  /** Problems that prevent encoding; empty when the content is ready. */
  validate(): FieldIssue[];
  /** The text to encode. Only meaningful once {@link QrContent.validate} returns nothing. */
  toText(): string;
}
