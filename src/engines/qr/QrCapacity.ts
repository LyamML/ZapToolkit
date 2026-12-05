import type { ErrorCorrectionLevel } from './ErrorCorrection';
import { QrError } from './QrError';

/**
 * Byte-mode capacity (UTF-8, no ECI header) of versions 1 to 40, per level.
 * Derived from ISO/IEC 18004 tables 7 and 9: data codewords × 8, minus the 4-bit mode
 * indicator and the 8-bit (versions 1–9) or 16-bit (versions 10–40) length field.
 */
const CAPACITY: Readonly<Record<ErrorCorrectionLevel, readonly number[]>> = {
  L: [
    17, 32, 53, 78, 106, 134, 154, 192, 230, 271, 321, 367, 425, 458, 520, 586, 644, 718, 792, 858,
    929, 1003, 1091, 1171, 1273, 1367, 1465, 1528, 1628, 1732, 1840, 1952, 2068, 2188, 2303, 2431,
    2563, 2699, 2809, 2953,
  ],
  M: [
    14, 26, 42, 62, 84, 106, 122, 152, 180, 213, 251, 287, 331, 362, 412, 450, 504, 560, 624, 666,
    711, 779, 857, 911, 997, 1059, 1125, 1190, 1264, 1370, 1452, 1538, 1628, 1722, 1809, 1911, 1989,
    2099, 2213, 2331,
  ],
  Q: [
    11, 20, 32, 46, 60, 74, 86, 108, 130, 151, 177, 203, 241, 258, 292, 322, 364, 394, 442, 482,
    509, 565, 611, 661, 715, 751, 805, 868, 908, 982, 1030, 1112, 1168, 1228, 1283, 1351, 1423,
    1499, 1579, 1663,
  ],
  H: [
    7, 14, 24, 34, 44, 58, 64, 84, 98, 119, 137, 155, 177, 194, 220, 250, 280, 310, 338, 382, 403,
    439, 461, 511, 535, 593, 625, 658, 698, 742, 790, 842, 898, 958, 983, 1051, 1093, 1139, 1219,
    1273,
  ],
};

const MAX_VERSION = 40;
/** Beyond this version a small printed code reads badly on a phone (remark only). */
const DENSE_AFTER_VERSION = 10;

const utf8 = new TextEncoder();

/**
 * How much a QR code holds. Checked by the engine before the encoder is called, so the
 * user gets exact numbers and the engine does not depend on a library's error message.
 */
export const QrCapacity = {
  MAX_VERSION,
  DENSE_AFTER_VERSION,

  /** Bytes a version holds at a level (version 40 when omitted). */
  maxBytes(level: ErrorCorrectionLevel, version: number = MAX_VERSION): number {
    if (!Number.isInteger(version) || version < 1 || version > MAX_VERSION) {
      throw new RangeError(`QR version must be 1 to 40, got ${String(version)}`);
    }
    return CAPACITY[level][version - 1] ?? 0;
  },

  /** Smallest version holding that many bytes, or `undefined` when none does. */
  smallestVersion(bytes: number, level: ErrorCorrectionLevel): number | undefined {
    const index = CAPACITY[level].findIndex((capacity) => capacity >= bytes);
    return index === -1 ? undefined : index + 1;
  },

  byteLength(text: string): number {
    return utf8.encode(text).length;
  },

  /** Throws `content-too-long`, with the numbers, when the text does not fit version 40. */
  assertFits(text: string, level: ErrorCorrectionLevel): void {
    const bytes = QrCapacity.byteLength(text);
    const maxBytes = QrCapacity.maxBytes(level);
    if (bytes > maxBytes) {
      throw new QrError('content-too-long', `${String(bytes)} bytes, at most ${String(maxBytes)}`, {
        bytes,
        maxBytes,
      });
    }
  },

  /** True when the text needs a version above 10: worth a remark, not an error. */
  isDense(text: string, level: ErrorCorrectionLevel): boolean {
    return QrCapacity.byteLength(text) > QrCapacity.maxBytes(level, DENSE_AFTER_VERSION);
  },
};
