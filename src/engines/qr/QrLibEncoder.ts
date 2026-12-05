import encodeQR from 'qr';
import type { ErrorCorrection as LibraryCorrection, QrOpts } from 'qr';

import type { ErrorCorrectionLevel } from './ErrorCorrection';
import { QrCapacity } from './QrCapacity';
import type { QrEncoder } from './QrEncoder';
import { QrError } from './QrError';
import { QrMatrix } from './QrMatrix';

/** The library's raw output: rows of modules, quiet zone included. */
export type RawEncode = (text: string, options: QrOpts) => boolean[][];

const LIBRARY_LEVEL: Readonly<Record<ErrorCorrectionLevel, LibraryCorrection>> = {
  L: 'low',
  M: 'medium',
  Q: 'quartile',
  H: 'high',
};

/** The library refuses a quiet zone of 0: ask for 1 module and cut it off. */
const LIBRARY_BORDER = 1;

/**
 * {@link QrEncoder} on top of the `qr` library (paulmillr, D-043).
 * Always UTF-8 in byte mode, without ECI header, so the engine's capacity check is exact.
 */
export class QrLibEncoder implements QrEncoder {
  constructor(
    private readonly encodeRaw: RawEncode = (text, options) => encodeQR(text, 'raw', options),
  ) {}

  encode(text: string, correction: ErrorCorrectionLevel): QrMatrix {
    if (text === '') {
      throw new QrError('content-empty', 'Nothing to encode');
    }
    QrCapacity.assertFits(text, correction);
    let rows: boolean[][];
    try {
      rows = this.encodeRaw(text, {
        ecc: LIBRARY_LEVEL[correction],
        encoding: 'byte',
        border: LIBRARY_BORDER,
      });
    } catch (error) {
      throw new QrError('encode-failed', 'The QR library could not encode the text', {
        cause: error,
      });
    }
    return QrMatrix.fromRows(
      rows
        .slice(LIBRARY_BORDER, -LIBRARY_BORDER)
        .map((row) => row.slice(LIBRARY_BORDER, -LIBRARY_BORDER)),
    );
  }
}
