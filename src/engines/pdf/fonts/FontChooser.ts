import type { EncodeResult, FontFacts } from './PdfFont';

/** The three families Zap serves (D-058 § 4): Liberation Sans, Serif and Mono. */
export type ZapFamily = 'sans' | 'serif' | 'mono';

export interface ZapFontStyle {
  readonly family: ZapFamily;
  readonly bold: boolean;
  readonly italic: boolean;
}

/** Why the font of the document is not used for a text. */
export type FallbackReason = 'missing-glyph' | 'not-embedded' | 'licence' | 'unsupported';

export type FontChoice =
  | { readonly kind: 'original' }
  | {
      readonly kind: 'zap';
      readonly style: ZapFontStyle;
      readonly reason: FallbackReason;
      /** Characters the font of the document has no glyph for (`missing-glyph`). */
      readonly missing: readonly string[];
    };

/** Licence bits of `OS/2.fsType` (OpenType specification). */
const RESTRICTED = 0x0002;
const PREVIEW_AND_PRINT = 0x0004;
const EDITABLE = 0x0008;
const BITMAP_ONLY = 0x0200;

/**
 * Whether the licence of an embedded font lets an editor write new text with it (spec § 3.2).
 * No `fsType` (Type 1, bare CFF) means no readable restriction.
 */
export function licenceAllowsEditing(fsType: number | undefined): boolean {
  if (fsType === undefined) {
    return true;
  }
  if ((fsType & BITMAP_ONLY) !== 0) {
    return false;
  }
  // Several usage bits: the most permissive one applies (OpenType, OS/2 fsType).
  return (fsType & EDITABLE) !== 0 || (fsType & (RESTRICTED | PREVIEW_AND_PRINT)) === 0;
}

/** The closest Zap family, from the flags of the descriptor, then from the name. */
export function zapStyleFor(facts: FontFacts): ZapFontStyle {
  const family: ZapFamily = facts.fixedPitch ? 'mono' : facts.serif ? 'serif' : 'sans';
  return { family, bold: facts.bold, italic: facts.italic };
}

/** Why a font of the document cannot be used at all, whatever the text. */
export function refusalOf(facts: FontFacts): FallbackReason | undefined {
  if (facts.type3 || facts.unsupportedEncoding) {
    return 'unsupported';
  }
  if (!facts.embedded) {
    return 'not-embedded';
  }
  return licenceAllowsEditing(facts.fsType) ? undefined : 'licence';
}

/**
 * Picks the font of a new or replaced text (spec § 3.1): the font of the document when it is
 * embedded, its licence allows it and every character has a glyph; otherwise the closest
 * Zap family, for the whole text, never a single character in the middle of a word.
 */
export function chooseFont(
  facts: FontFacts,
  encode: (text: string) => EncodeResult,
  text: string,
): FontChoice {
  const refusal = refusalOf(facts);
  if (refusal !== undefined) {
    return { kind: 'zap', style: zapStyleFor(facts), reason: refusal, missing: [] };
  }
  const encoded = encode(text);
  if (encoded.ok) {
    return { kind: 'original' };
  }
  return {
    kind: 'zap',
    style: zapStyleFor(facts),
    reason: 'missing-glyph',
    missing: encoded.missing,
  };
}
