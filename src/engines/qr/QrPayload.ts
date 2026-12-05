import type { ErrorCorrectionLevel } from './ErrorCorrection';
import { QrCapacity } from './QrCapacity';
import type { QrContent } from './QrContent';
import { QrError } from './QrError';

/** The single gate between a content model and an encoder. */
export const QrPayload = {
  /**
   * Gives the text to encode, or throws: `invalid-content` (with the field issues),
   * `content-empty`, or `content-too-long` (with the numbers).
   */
  prepare(content: QrContent, correction: ErrorCorrectionLevel): string {
    const issues = content.validate();
    if (issues.length > 0) {
      throw new QrError('invalid-content', `${String(issues.length)} invalid field(s)`, { issues });
    }
    const text = content.toText();
    if (text.trim() === '') {
      throw new QrError('content-empty', 'Nothing to encode');
    }
    QrCapacity.assertFits(text, correction);
    return text;
  },
};
