import { QrError } from './QrError';

const PATTERN = /^#[0-9a-fA-F]{6}$/;

/** sRGB channel (0–255) to linear light, as WCAG defines it. */
function linear(channel: number): number {
  const value = channel / 255;
  return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/**
 * A colour written `#RRGGBB`, and nothing else: it is the only text of the user that reaches
 * an SVG file, so anything that is not six hex digits is refused (spec § 4.2).
 */
export class HexColor {
  private constructor(private readonly hex: string) {}

  static isValid(text: string): boolean {
    return PATTERN.test(text);
  }

  /** Throws `invalid-color` for anything but `#RRGGBB`. */
  static parse(text: string): HexColor {
    if (!HexColor.isValid(text)) {
      throw new QrError('invalid-color', 'A colour is written #RRGGBB');
    }
    return new HexColor(text.toUpperCase());
  }

  /** Red, green and blue, 0 to 255. */
  rgb(): [number, number, number] {
    const value = Number.parseInt(this.hex.slice(1), 16);
    return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
  }

  /** Relative luminance (WCAG 2.2), from 0 (black) to 1 (white). */
  luminance(): number {
    const [red, green, blue] = this.rgb().map(linear) as [number, number, number];
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  }

  /** Contrast ratio with another colour, from 1 to 21, whatever their order. */
  contrastWith(other: HexColor): number {
    const [light, dark] = [this.luminance(), other.luminance()].sort((a, b) => b - a) as [
      number,
      number,
    ];
    return (light + 0.05) / (dark + 0.05);
  }

  equals(other: HexColor): boolean {
    return this.hex === other.hex;
  }

  /** `#RRGGBB`, upper case. */
  toString(): string {
    return this.hex;
  }
}
