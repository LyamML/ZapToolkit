import { NAMED_COLORS } from './NamedColors';

const HEX_DIGITS = /^[0-9a-f]+$/i;
const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)(%?)$/;
const FUNCTION = /^(rgba?|hsla?)\(\s*([^()]*?)\s*\)$/i;
const ANGLE = /^([+-]?(?:\d+\.?\d*|\.\d+))(deg|grad|rad|turn)?$/i;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function byteHex(value: number): string {
  return Math.round(value).toString(16).padStart(2, '0');
}

/** A number or a percentage of `full`: `50%` of 255 is 127.5. */
function scaled(token: string, full: number): number | undefined {
  const match = NUMBER.exec(token);
  if (match === null) return undefined;
  const value = Number.parseFloat(token);
  return match[1] === '%' ? (value / 100) * full : value;
}

/** An alpha channel: a number from 0 to 1, or a percentage. */
function alphaOf(token: string | undefined): number | undefined {
  if (token === undefined) return 1;
  const value = scaled(token, 1);
  return value === undefined ? undefined : clamp(value, 0, 1);
}

/** A hue in degrees, from a number or one of the CSS angle units. */
function hueOf(token: string): number | undefined {
  const match = ANGLE.exec(token);
  if (match?.[1] === undefined) return undefined;
  const value = Number.parseFloat(match[1]);
  switch (match[2]?.toLowerCase()) {
    case 'grad':
      return value * 0.9;
    case 'rad':
      return (value * 180) / Math.PI;
    case 'turn':
      return value * 360;
    default:
      return value;
  }
}

function fromHex(digits: string): Color | undefined {
  if (!HEX_DIGITS.test(digits)) return undefined;
  const full =
    digits.length === 3 || digits.length === 4
      ? digits.replace(/./g, (digit) => digit + digit)
      : digits;
  if (full.length !== 6 && full.length !== 8) return undefined;
  const byte = (index: number): number => Number.parseInt(full.slice(index * 2, index * 2 + 2), 16);
  return new Color(byte(0), byte(1), byte(2), full.length === 8 ? byte(3) / 255 : 1);
}

function fromHsl(hue: number, saturation: number, lightness: number, alpha: number): Color {
  const s = clamp(saturation, 0, 100) / 100;
  const l = clamp(lightness, 0, 100) / 100;
  const h = (((hue % 360) + 360) % 360) / 30;
  const chroma = s * Math.min(l, 1 - l);
  const channel = (offset: number): number => {
    const k = (offset + h) % 12;
    return (l - chroma * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255;
  };
  return new Color(channel(0), channel(8), channel(4), alpha);
}

function fromFunction(name: string, body: string): Color | undefined {
  const tokens = body.split(/[\s,/]+/).filter((token) => token !== '');
  if (tokens.length !== 3 && tokens.length !== 4) return undefined;
  const [first = '', second = '', third = ''] = tokens;
  const alpha = alphaOf(tokens[3]);
  if (alpha === undefined) return undefined;
  if (name.startsWith('rgb')) {
    const [r, g, b] = [first, second, third].map((token) => scaled(token, 255));
    return r === undefined || g === undefined || b === undefined
      ? undefined
      : new Color(r, g, b, alpha);
  }
  const hue = hueOf(first);
  const saturation = scaled(second, 100);
  const lightness = scaled(third, 100);
  return hue === undefined || saturation === undefined || lightness === undefined
    ? undefined
    : fromHsl(hue, saturation, lightness, alpha);
}

/**
 * An sRGB colour with an alpha channel, immutable. Channels are whole numbers from 0 to 255,
 * as every browser keeps them; alpha goes from 0 (invisible) to 1.
 */
export class Color {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly alpha: number;

  /** Out-of-range channels are clamped and fractions rounded. */
  constructor(r: number, g: number, b: number, alpha = 1) {
    this.r = Math.round(clamp(r, 0, 255));
    this.g = Math.round(clamp(g, 0, 255));
    this.b = Math.round(clamp(b, 0, 255));
    this.alpha = clamp(alpha, 0, 1);
  }

  /**
   * Reads what a person types for a colour: hex with 3, 4, 6 or 8 digits (the `#` is optional),
   * `rgb()`/`rgba()`, `hsl()`/`hsla()` in the comma or the space syntax, a CSS colour name or
   * `transparent`. Undefined when it is none of these.
   */
  static parse(text: string): Color | undefined {
    const source = text.trim().toLowerCase();
    if (source === 'transparent') return new Color(0, 0, 0, 0);
    const named = NAMED_COLORS[source];
    if (named !== undefined) return fromHex(named);
    const call = FUNCTION.exec(source);
    if (call?.[1] !== undefined && call[2] !== undefined) return fromFunction(call[1], call[2]);
    return fromHex(source.startsWith('#') ? source.slice(1) : source);
  }

  get isOpaque(): boolean {
    return this.alpha === 1;
  }

  /** This colour laid over an opaque `background`: what the eye sees. */
  over(background: Color): Color {
    const mix = (top: number, bottom: number): number =>
      top * this.alpha + bottom * (1 - this.alpha);
    return new Color(
      mix(this.r, background.r),
      mix(this.g, background.g),
      mix(this.b, background.b),
    );
  }

  /** `#rrggbb`, or `#rrggbbaa` when translucent. */
  toHex(): string {
    const rgb = this.toHex6();
    return this.isOpaque ? rgb : rgb + byteHex(this.alpha * 255);
  }

  /** `#rrggbb` whatever the alpha: what a native colour picker holds. */
  toHex6(): string {
    return `#${byteHex(this.r)}${byteHex(this.g)}${byteHex(this.b)}`;
  }

  toRgb(): string {
    const channels = `${String(this.r)}, ${String(this.g)}, ${String(this.b)}`;
    return this.isOpaque
      ? `rgb(${channels})`
      : `rgb(${channels.replaceAll(', ', ' ')} / ${this.#percent()})`;
  }

  toHsl(): string {
    const { hue, saturation, lightness } = this.#hsl();
    const values = [String(hue), `${String(saturation)}%`, `${String(lightness)}%`];
    return this.isOpaque
      ? `hsl(${values.join(', ')})`
      : `hsl(${values.join(' ')} / ${this.#percent()})`;
  }

  #percent(): string {
    return `${String(Math.round(this.alpha * 100))}%`;
  }

  #hsl(): { hue: number; saturation: number; lightness: number } {
    const [r, g, b] = [this.r / 255, this.g / 255, this.b / 255];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    const lightness = (max + min) / 2;
    let hue = 0;
    if (delta !== 0) {
      if (max === r) hue = ((g - b) / delta) % 6;
      else if (max === g) hue = (b - r) / delta + 2;
      else hue = (r - g) / delta + 4;
    }
    const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
    return {
      hue: Math.round(hue * 60 + 360) % 360,
      saturation: Math.round(saturation * 100),
      lightness: Math.round(lightness * 100),
    };
  }
}
