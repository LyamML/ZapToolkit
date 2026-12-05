import type { ErrorCorrectionLevel } from './ErrorCorrection';
import type { QrMatrix } from './QrMatrix';

/**
 * Turns a text into the modules of a QR code (UTF-8, byte mode).
 *
 * Declared by the engine, implemented by an adapter, so that no other part of the engine
 * knows which QR library is used (dependency inversion).
 */
export interface QrEncoder {
  encode(text: string, correction: ErrorCorrectionLevel): QrMatrix;
}
