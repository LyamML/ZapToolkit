import { HexColor } from './HexColor';

/** Size of the logo in the middle of a code, as a share of the symbol's side (D-043 § 6). */
export type LogoSize = 'none' | 'small' | 'medium' | 'large';

/** Why a style may make a code hard to read. A remark, never a refusal. */
export type StyleWarning = 'low-contrast' | 'inverted' | 'small-margin';

export interface QrStyleValues {
  readonly foreground: HexColor;
  readonly background: HexColor;
  /** Quiet zone around the symbol, 0 to 10 modules. */
  readonly marginModules: number;
  readonly logoSize: LogoSize;
}

/** Where the logo sits, in modules, from the top-left corner of the symbol (margin excluded). */
export interface LogoBox {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

/**
 * The logo never covers more than a quarter of the side (≈ 6 % of the surface), well under
 * the 30 % that level H rebuilds.
 */
const LOGO_RATIO: Readonly<Record<LogoSize, number>> = {
  none: 0,
  small: 0.14,
  medium: 0.2,
  large: 0.25,
};

const SMALLER_LOGO: Readonly<Partial<Record<LogoSize, LogoSize>>> = {
  large: 'medium',
  medium: 'small',
};

/** The margin the QR standard asks for, in modules. */
export const STANDARD_MARGIN = 4;
export const MAX_MARGIN = 10;
/** Under this ratio, phone cameras start to miss modules. */
const MIN_CONTRAST = 4;

/** How a code looks: two colours, a margin and the size of its logo. Immutable. */
export class QrStyle implements QrStyleValues {
  readonly foreground: HexColor;
  readonly background: HexColor;
  readonly marginModules: number;
  readonly logoSize: LogoSize;

  private constructor(values: QrStyleValues) {
    if (
      !Number.isInteger(values.marginModules) ||
      values.marginModules < 0 ||
      values.marginModules > MAX_MARGIN
    ) {
      throw new RangeError(`The margin is 0 to 10 modules, got ${String(values.marginModules)}`);
    }
    ({
      foreground: this.foreground,
      background: this.background,
      marginModules: this.marginModules,
      logoSize: this.logoSize,
    } = values);
  }

  /** Defaults of D-043: ink `#1C1A14` on white, the standard margin of 4 modules, no logo. */
  static standard(): QrStyle {
    return new QrStyle({
      foreground: HexColor.parse('#1C1A14'),
      background: HexColor.parse('#FFFFFF'),
      marginModules: STANDARD_MARGIN,
      logoSize: 'none',
    });
  }

  /** The next smaller logo, or `undefined` when the logo is already the smallest. */
  static smallerLogo(size: LogoSize): LogoSize | undefined {
    return SMALLER_LOGO[size];
  }

  with(changes: Partial<QrStyleValues>): QrStyle {
    return new QrStyle({
      foreground: changes.foreground ?? this.foreground,
      background: changes.background ?? this.background,
      marginModules: changes.marginModules ?? this.marginModules,
      logoSize: changes.logoSize ?? this.logoSize,
    });
  }

  /** Side of the logo, as a share of the symbol's side; 0 without a logo. */
  logoRatio(): number {
    return LOGO_RATIO[this.logoSize];
  }

  contrastRatio(): number {
    return this.foreground.contrastWith(this.background);
  }

  /** Remarks, in order; the automatic read-back stays the final judge. */
  warnings(): StyleWarning[] {
    const warnings: StyleWarning[] = [];
    if (this.contrastRatio() < MIN_CONTRAST) {
      warnings.push('low-contrast');
    }
    if (this.foreground.luminance() > this.background.luminance()) {
      warnings.push('inverted');
    }
    if (this.marginModules < STANDARD_MARGIN) {
      warnings.push('small-margin');
    }
    return warnings;
  }

  /** The logo's square, centred on a symbol of that many modules; none without a logo. */
  logoBox(symbolSize: number): LogoBox | undefined {
    if (this.logoSize === 'none') {
      return undefined;
    }
    const size = symbolSize * this.logoRatio();
    const start = (symbolSize - size) / 2;
    return { x: start, y: start, size };
  }
}
