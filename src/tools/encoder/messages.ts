import type { Locale } from '../../app/i18n/Locale';
import type {
  CodecFault,
  CodecId,
  CodecNote,
  Direction,
} from '../../engines/encoding/EncodingTypes';
import type { DetectedFile } from '../../engines/encoding/FileSignature';
import type { EncoderNotice, EncoderOutput } from './EncoderSession';
import type { EncoderTexts } from './texts';

const KB = 1024;
const MB = KB * 1024;

/** A size the local way: `512 octets`, `1,9 Ko`, `14,2 Mo` (1 Ko = 1 024 octets, like Zap). */
export function sizeText(bytes: number, locale: Locale): string {
  const one = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const space = '\u00a0';
  if (bytes < KB) {
    const unit =
      locale === 'fr' ? (bytes === 1 ? 'octet' : 'octets') : bytes === 1 ? 'byte' : 'bytes';
    return `${new Intl.NumberFormat(locale).format(bytes)}${space}${unit}`;
  }
  if (bytes < MB) return `${one.format(bytes / KB)}${space}${locale === 'fr' ? 'Ko' : 'KB'}`;
  return `${one.format(bytes / MB)}${space}${locale === 'fr' ? 'Mo' : 'MB'}`;
}

/** The sentence of a fault (spec E2, E4–E6), with the character and its position. */
export function faultText(
  fault: CodecFault,
  codec: CodecId,
  t: EncoderTexts,
  locale: Locale,
): string {
  switch (fault.code) {
    case 'invalid-char':
      return t.faults.invalidChar(fault.char, fault.position, codec);
    case 'missing-end':
      return t.faults.missingEnd(codec === 'base32' ? 8 : 4, t.codecs[codec]);
    case 'odd-digits':
      return t.faults.oddDigits;
    case 'byte-too-large':
      return t.faults.byteTooLarge(fault.value, fault.max, fault.position);
    case 'beyond-unicode':
      return t.faults.beyondUnicode(fault.value);
    case 'lone-half':
      return t.faults.loneHalf(fault.value);
    case 'bad-escape':
      return t.faults.badEscape(fault.value, fault.position);
    case 'output-too-large':
      return t.faults.outputTooLarge;
    case 'input-too-large':
      return fault.limit > 10 * MB
        ? t.faults.fileTooLarge(sizeText(fault.bytes, locale))
        : t.faults.textTooLarge(sizeText(fault.bytes, locale));
  }
}

/** Where a fault is in the input, to select it; none for a fault of size. */
export function faultRange(fault: CodecFault): { offset: number; length: number } | undefined {
  if (!('offset' in fault)) return undefined;
  const length =
    fault.code === 'invalid-char' ? fault.char.length : 'value' in fault ? fault.value.length : 1;
  return { offset: fault.offset, length };
}

/** The sentence of a notice: a file or paste refused, a failure of the worker. */
export function noticeText(notice: EncoderNotice, t: EncoderTexts, locale: Locale): string {
  switch (notice.code) {
    case 'too-large':
      return notice.limit > 10 * MB
        ? t.faults.fileTooLarge(sizeText(notice.bytes, locale))
        : t.faults.textTooLarge(sizeText(notice.bytes, locale));
    case 'not-utf8-file':
      return t.notUtf8File;
    case 'timeout':
      return t.timeout;
    case 'no-worker':
      return t.noWorker;
    case 'worker-failed':
    case 'superseded':
      return t.workerFailed;
  }
}

/** The sentence of a note shown next to a result. */
export function noteText(note: CodecNote, t: EncoderTexts): string {
  switch (note.code) {
    case 'invisible':
      return t.notes.invisible(note.count);
    case 'unknown-entity':
      return t.notes.unknownEntity(
        t.list(note.names),
        note.count,
        Math.max(0, note.count - note.names.length),
      );
    case 'data-uri-not-base64':
      return t.notes.dataUriNotBase64;
    case 'declared-type':
      return t.notes.declaredType(note.declared, note.detected);
    case 'lone-surrogates':
      return t.notes.loneSurrogates(note.count);
  }
}

/** « Image PNG », or « Type inconnu ». */
export function kindText(detected: DetectedFile | undefined, t: EncoderTexts): string {
  return detected === undefined ? t.unknownType : t.kinds[detected.kind];
}

/** `64 × 64 px`, or nothing to say. */
export function dimensionsText(
  detected: DetectedFile | undefined,
  t: EncoderTexts,
  locale: Locale,
): string | undefined {
  if (detected === undefined || !detected.image) return undefined;
  const { size } = detected;
  if (size === undefined) return detected.kind === 'svg' ? t.noFixedSize : undefined;
  const n = new Intl.NumberFormat(locale);
  return `${n.format(size.width)}\u00a0×\u00a0${n.format(size.height)}\u00a0px`;
}

/** « Image PNG · 64 × 64 px · 1,9 Ko » */
export function fileLine(
  detected: DetectedFile | undefined,
  bytes: number,
  t: EncoderTexts,
  locale: Locale,
): string {
  return [kindText(detected, t), dimensionsText(detected, t, locale), sizeText(bytes, locale)]
    .filter((part) => part !== undefined)
    .join(' · ');
}

/** What the status line says about a result (spec 2.3): one useful fact. */
export function statusText(
  output: EncoderOutput,
  t: EncoderTexts,
  locale: Locale,
  fileName: string | undefined,
  dataUri: boolean,
): string {
  const n = (count: number): string => new Intl.NumberFormat(locale).format(count);
  const { stats } = output;
  const s = t.status;
  if (output.kind === 'file') {
    const kind = output.detected === undefined ? s.unknown : kindText(output.detected, t);
    return `${sizeText(stats.inputChars, locale)} → ${sizeText(stats.outputBytes, locale)} · ${lower(kind, locale)}`;
  }
  if (output.kind === 'not-utf8') {
    return `${s.chars(stats.inputChars, n)} → ${s.bytes(stats.outputBytes, n)}`;
  }
  if (output.tab === 'file' && output.direction === 'encode') {
    return `${fileName ?? ''} · ${sizeText(stats.inputBytes, locale)} → ${sizeText(stats.outputChars, locale)} ${s.of(dataUri ? 'uri' : 'base64')}`;
  }
  return textStatus(output.codec, output.direction, output, t, n);
}

function textStatus(
  codec: CodecId,
  direction: Direction,
  output: EncoderOutput,
  t: EncoderTexts,
  n: (count: number) => string,
): string {
  const { stats } = output;
  const s = t.status;
  const points = stats.codePoints ?? 0;
  if (codec === 'code-points') {
    return direction === 'encode'
      ? `${s.chars(stats.inputChars, n)} → ${s.points(points, n)}`
      : `${s.points(points, n)} → ${s.chars(stats.outputChars, n)}, ${s.bytes(stats.outputBytes, n)}`;
  }
  const bytesCodec = ['base64', 'base32', 'hex', 'binary', 'octal', 'decimal'].includes(codec);
  if (bytesCodec && direction === 'encode') {
    return `${s.bytes(stats.inputBytes, n)} → ${s.chars(stats.outputChars, n)}`;
  }
  if (bytesCodec) {
    return `${s.chars(stats.inputChars, n)} → ${s.bytes(stats.outputBytes, n)}, ${s.utf8}`;
  }
  return `${s.chars(stats.inputChars, n)} → ${s.chars(stats.outputChars, n)}`;
}

/** « image PNG » in the middle of a sentence; the English names keep their case. */
function lower(text: string, locale: Locale): string {
  return locale === 'fr' ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}
