/** The formats Zap writes: JPEG, PNG and WebP by the browser, AVIF (and WebP on Safari) by WASM. */
export type OutputFormat = 'jpeg' | 'png' | 'webp' | 'avif';

export const OUTPUT_FORMATS: readonly OutputFormat[] = ['jpeg', 'png', 'webp', 'avif'];

/** The format buttons: "Keep" (the input's format when Zap can write it), then each format. */
export type FormatChoice = 'keep' | OutputFormat;

/** How big the result is (spec A5). An image is never enlarged, except an SVG. */
export type SizeRule =
  | { readonly kind: 'original' }
  /** "Longest side": 3 840, 2 560, 1 920… */
  | { readonly kind: 'longest'; readonly side: number }
  | { readonly kind: 'percent'; readonly percent: number }
  /**
   * Width and height. With the lock (`keepRatio`), the image fits inside them; without it, it
   * is cropped in the middle to exactly that shape, never stretched.
   */
  | {
      readonly kind: 'exact';
      readonly width: number;
      readonly height: number;
      readonly keepRatio: boolean;
    };

/** The settings of the panel, shared by every image of a batch. */
export interface EncodeSettings {
  readonly format: FormatChoice;
  /** 1 to 100; ignored for PNG. */
  readonly quality: number;
  readonly size: SizeRule;
  /** `#RRGGBB`: what transparent areas become in a JPEG (A2). */
  readonly background: string;
  /** Added at the end of each output name, before the extension; empty by default. */
  readonly suffix: string;
}

/** Keep, 80 %, original size, white background, no suffix (D-050 § 3). */
export const DEFAULT_SETTINGS: EncodeSettings = {
  format: 'keep',
  quality: 80,
  size: { kind: 'original' },
  background: '#FFFFFF',
  suffix: '',
};

const HEX = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i;

/** Checks and tidies the values typed in the panel. */
export const SettingValues = {
  /** A whole percentage from 1 to 100; anything else is brought back into that range. */
  quality(value: number): number {
    if (!Number.isFinite(value)) {
      return DEFAULT_SETTINGS.quality;
    }
    return Math.min(100, Math.max(1, Math.round(value)));
  },

  /** `#RRGGBB` in capitals from "#fff", "ffffff"…; `undefined` when it is not a colour. */
  background(value: string): string | undefined {
    const digits = HEX.exec(value.trim())?.[1];
    if (digits === undefined) {
      return undefined;
    }
    const full = digits.length === 3 ? digits.replace(/./g, '$&$&') : digits;
    return `#${full.toUpperCase()}`;
  },

  /** A side in pixels typed by hand ("1 600"): a whole number of 1 or more, or `undefined`. */
  side(value: string): number | undefined {
    const number = Number(value.replace(/\s/g, ''));
    return Number.isInteger(number) && number >= 1 ? number : undefined;
  },
};
