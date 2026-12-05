// RFC 3492 parameters.
const BASE = 36;
const T_MIN = 1;
const T_MAX = 26;
const SKEW = 38;
const DAMP = 700;
const INITIAL_BIAS = 72;
const INITIAL_N = 128;
const MAX_CODE_POINT = 0x10ffff;
const ACE_PREFIX = 'xn--';

function adapt(delta: number, points: number, firstTime: boolean): number {
  let scaled = firstTime ? Math.floor(delta / DAMP) : Math.floor(delta / 2);
  scaled += Math.floor(scaled / points);
  let k = 0;
  while (scaled > ((BASE - T_MIN) * T_MAX) / 2) {
    scaled = Math.floor(scaled / (BASE - T_MIN));
    k += BASE;
  }
  return k + Math.floor(((BASE - T_MIN + 1) * scaled) / (scaled + SKEW));
}

function digitOf(code: number): number {
  if (code >= 0x30 && code <= 0x39) {
    return code - 22; // '0'..'9' → 26..35
  }
  if (code >= 0x41 && code <= 0x5a) {
    return code - 0x41; // 'A'..'Z' → 0..25
  }
  if (code >= 0x61 && code <= 0x7a) {
    return code - 0x61; // 'a'..'z' → 0..25
  }
  return BASE;
}

/** Decodes one Punycode string (without `xn--`); throws `RangeError` on bad input. */
function decode(input: string): string {
  const output: number[] = [];
  const delimiter = input.lastIndexOf('-');
  for (let index = 0; index < Math.max(delimiter, 0); index += 1) {
    const code = input.charCodeAt(index);
    if (code >= 0x80) {
      throw new RangeError('Non-ASCII basic code point');
    }
    output.push(code);
  }
  let n = INITIAL_N;
  let bias = INITIAL_BIAS;
  let i = 0;
  let position = delimiter > 0 ? delimiter + 1 : 0;
  while (position < input.length) {
    const previous = i;
    let weight = 1;
    for (let k = BASE; ; k += BASE) {
      const digit = digitOf(input.charCodeAt(position));
      position += 1;
      if (digit >= BASE) {
        throw new RangeError('Invalid Punycode digit');
      }
      i += digit * weight;
      const threshold = k <= bias ? T_MIN : k >= bias + T_MAX ? T_MAX : k - bias;
      if (digit < threshold) {
        break;
      }
      // Past the end, charCodeAt gives NaN, read as an invalid digit above.
      weight *= BASE - threshold;
    }
    const length = output.length + 1;
    bias = adapt(i - previous, length, previous === 0);
    n += Math.floor(i / length);
    i %= length;
    if (n > MAX_CODE_POINT) {
      throw new RangeError('Punycode overflow');
    }
    output.splice(i, 0, n);
    i += 1;
  }
  return String.fromCodePoint(...output);
}

/** Reading of internationalised domain names written in Punycode (RFC 3492). */
export const Punycode = {
  /** Decodes each `xn--` label of a host; a label that cannot be decoded is kept as is. */
  toUnicodeHost(host: string): string {
    return host
      .split('.')
      .map((label) => {
        if (!label.toLowerCase().startsWith(ACE_PREFIX)) {
          return label;
        }
        try {
          return decode(label.slice(ACE_PREFIX.length));
        } catch (error) {
          if (error instanceof RangeError) {
            return label;
          }
          throw error;
        }
      })
      .join('.');
  },

  /** True when a label of the host is written in Punycode (`xn--…`). */
  hasAceLabel(host: string): boolean {
    return host.split('.').some((label) => label.toLowerCase().startsWith(ACE_PREFIX));
  },
};
