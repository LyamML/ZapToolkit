import type { ErrorCorrectionLevel } from './ErrorCorrection';
import { QrCapacity } from './QrCapacity';
import type { QrDecoder } from './QrDecoder';
import { QrStyle } from './QrStyle';
import type { RgbaImage } from './RgbaImage';

/** The most likely reason a created code does not read back, in the order of spec A6. */
export type ReadabilityCause =
  'logo-too-large' | 'low-contrast' | 'inverted' | 'small-margin' | 'too-dense';

/** The one-click correction offered for a cause (spec A6). */
export type ReadabilityFix =
  'shrink-logo' | 'remove-logo' | 'default-colors' | 'default-margin' | 'raise-correction';

export type ReadabilityResult =
  | { readonly status: 'verified' }
  | {
      readonly status: 'unverified';
      readonly cause: ReadabilityCause | undefined;
      readonly fix: ReadabilityFix | undefined;
    }
  /** The decoder could not run (E7): nothing is known, saving stays possible. */
  | { readonly status: 'unchecked' };

/** What the code was made from, to guess why it does not read back. */
export interface ReadabilityContext {
  readonly text: string;
  readonly style: QrStyle;
  readonly correction: ErrorCorrectionLevel;
}

const FIX_FOR: Readonly<Record<Exclude<ReadabilityCause, 'logo-too-large'>, ReadabilityFix>> = {
  'low-contrast': 'default-colors',
  inverted: 'default-colors',
  'small-margin': 'default-margin',
  'too-dense': 'raise-correction',
};

/**
 * Reads a created code back from the exact pixels that will be saved, and compares the text
 * byte for byte (spec point 4). A failure is reported with its likely cause; it never blocks
 * saving (D-043).
 */
export class ReadabilityCheck {
  constructor(private readonly decoder: QrDecoder) {}

  async verify(image: RgbaImage, context: ReadabilityContext): Promise<ReadabilityResult> {
    let texts: string[];
    try {
      texts = await this.decoder.decode(image);
    } catch {
      return { status: 'unchecked' };
    }
    if (texts.includes(context.text)) {
      return { status: 'verified' };
    }
    return { status: 'unverified', ...ReadabilityCheck.diagnose(context) };
  }

  /** The first likely cause in the order of spec A6, and the correction to offer for it. */
  static diagnose(context: ReadabilityContext): {
    cause: ReadabilityCause | undefined;
    fix: ReadabilityFix | undefined;
  } {
    const { style, correction, text } = context;
    if (style.logoSize !== 'none') {
      const smaller = QrStyle.smallerLogo(style.logoSize);
      return {
        cause: 'logo-too-large',
        fix: smaller === undefined ? 'remove-logo' : 'shrink-logo',
      };
    }
    const warnings = style.warnings();
    const cause =
      warnings[0] ?? (QrCapacity.isDense(text, correction) ? ('too-dense' as const) : undefined);
    const fix = cause === undefined ? 'raise-correction' : FIX_FOR[cause];
    return { cause, fix: fix === 'raise-correction' && correction === 'H' ? undefined : fix };
  }
}
