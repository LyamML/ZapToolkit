/** The four steps of the strength meter, weakest first. */
export type StrengthLevel = 'weak' | 'fair' | 'strong' | 'very-strong';

/**
 * Lower bound, in bits, of each step but the first. From table 3 of the ANSSI guide
 * "Recommandations relatives à l'authentification multifacteur et aux mots de passe"
 * (v2.0, 8 October 2021, § 4.2, R21): ≈ 65 bits "faible à moyen", ≈ 85 bits "moyen à fort",
 * ≥ 100 bits "fort à très fort".
 */
export const STRENGTH_THRESHOLDS = { fair: 65, strong: 85, veryStrong: 100 } as const;

export function strengthOf(bits: number): StrengthLevel {
  if (bits >= STRENGTH_THRESHOLDS.veryStrong) return 'very-strong';
  if (bits >= STRENGTH_THRESHOLDS.strong) return 'strong';
  if (bits >= STRENGTH_THRESHOLDS.fair) return 'fair';
  return 'weak';
}

/** Filled segments of the 4-segment meter for a step. */
export function segmentsOf(level: StrengthLevel): number {
  return { weak: 1, fair: 2, strong: 3, 'very-strong': 4 }[level];
}
