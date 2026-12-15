import { apcaContrast } from './Apca';
import { Color } from './Color';
import { nearestByLightness } from './LightnessSearch';
import { contrastRatio, cutRatio, WCAG_LEVELS, WCAG_RATIOS, type WcagLevel } from './Wcag';

/** What a translucent background is shown over: a white page. */
export const WHITE = new Color(255, 255, 255);

export interface WcagVerdict {
  readonly id: WcagLevel;
  /** The ratio the level asks for. */
  readonly required: number;
  readonly passes: boolean;
}

/** The two colours of a pair, and the two levels a suggestion can aim at (normal text). */
export type Side = 'text' | 'background';
export type SuggestionLevel = 'aa' | 'aaa';

export type Suggestion =
  | { readonly status: 'met' }
  | { readonly status: 'found'; readonly color: Color; readonly shownRatio: number }
  | { readonly status: 'none' };

/**
 * A text colour over a background colour, judged against WCAG 2.x. A translucent background is
 * first laid over a white page, then a translucent text over that background: the ratio is the
 * one of the colours the eye sees.
 */
export class ContrastCheck {
  /** The text as seen: blended with the background. */
  readonly text: Color;
  /** The background as seen: blended with the white page. */
  readonly background: Color;
  readonly ratio: number;
  /** True when a colour had to be blended before measuring. */
  readonly isBlended: boolean;

  constructor(
    private readonly rawText: Color,
    private readonly rawBackground: Color,
    private readonly backdrop: Color = WHITE,
  ) {
    this.background = rawBackground.over(backdrop);
    this.text = rawText.over(this.background);
    this.ratio = contrastRatio(this.text, this.background);
    this.isBlended = !rawText.isOpaque || !rawBackground.isOpaque;
  }

  /** The ratio cut to two decimals, never rounded up: 4.499 reads 4.49, and fails 4.5. */
  get shownRatio(): number {
    return cutRatio(this.ratio);
  }

  get verdicts(): readonly WcagVerdict[] {
    return WCAG_LEVELS.map((id) => ({
      id,
      required: WCAG_RATIOS[id],
      passes: this.ratio >= WCAG_RATIOS[id],
    }));
  }

  /** The APCA Lc, informative (WCAG 3 draft). Positive for dark text on a light background. */
  get apca(): number {
    return apcaContrast(this.text, this.background);
  }

  /**
   * The nearest colour that makes this pair reach AA (4.5) or AAA (7) for normal text, found by
   * changing the lightness (OKLCH) of the text or of the background and nothing else.
   */
  suggest(side: Side, level: SuggestionLevel): Suggestion {
    const required = WCAG_RATIOS[level === 'aa' ? 'aa-normal' : 'aaa-normal'];
    if (this.ratio >= required) return { status: 'met' };
    const measure = (candidate: Color): number =>
      (side === 'text'
        ? new ContrastCheck(candidate, this.rawBackground, this.backdrop)
        : new ContrastCheck(this.rawText, candidate, this.backdrop)
      ).ratio;
    const color = nearestByLightness(
      side === 'text' ? this.rawText : this.rawBackground,
      (candidate) => measure(candidate) >= required,
    );
    return color === undefined
      ? { status: 'none' }
      : { status: 'found', color, shownRatio: cutRatio(measure(color)) };
  }
}
