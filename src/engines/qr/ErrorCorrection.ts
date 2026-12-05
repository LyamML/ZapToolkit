/** Error-correction level of a QR code, from the lowest (L) to the highest (H). */
export type ErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';

const RECOVERY_PERCENT: Readonly<Record<ErrorCorrectionLevel, number>> = {
  L: 7,
  M: 15,
  Q: 25,
  H: 30,
};

/** What each level means, and which one applies. */
export const ErrorCorrection = {
  LEVELS: ['L', 'M', 'Q', 'H'] as const satisfies readonly ErrorCorrectionLevel[],

  /** Default level (D-043). */
  DEFAULT: 'M' as ErrorCorrectionLevel,

  /** Share of the symbol, in percent, that can be lost while the code stays readable. */
  recoveryPercent(level: ErrorCorrectionLevel): number {
    return RECOVERY_PERCENT[level];
  },

  /** The level actually used: a logo hides modules, so it forces H (D-043). */
  effective(chosen: ErrorCorrectionLevel, options: { hasLogo: boolean }): ErrorCorrectionLevel {
    return options.hasLogo ? 'H' : chosen;
  },

  isLevel(value: string): value is ErrorCorrectionLevel {
    return Object.hasOwn(RECOVERY_PERCENT, value);
  },
};
