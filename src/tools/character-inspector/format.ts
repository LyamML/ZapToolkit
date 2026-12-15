import { KIND_INFO, type CharacterKind } from '../../engines/unicode/CharacterKinds';

/** Bytes as hex pairs: `C3 A9`. */
export function hexBytes(bytes: readonly number[]): string {
  return bytes.map((byte) => byte.toString(16).toUpperCase().padStart(2, '0')).join(' ');
}

/** UTF-16 code units as four hex digits each: `D83D DE00`. */
export function hexUnits(units: readonly number[]): string {
  return units.map((unit) => unit.toString(16).toUpperCase().padStart(4, '0')).join(' ');
}

/** What stands for a kind in a list: the mark its characters get in the visible text. */
export const KIND_BADGE: Readonly<Record<CharacterKind, string>> = {
  space: '·',
  tab: '→',
  lf: 'LF',
  cr: 'CR',
  crlf: 'CRLF',
  'next-line': 'NEL',
  nbsp: 'NBSP',
  'narrow-nbsp': 'NNBSP',
  'other-space': 'SPC',
  'line-separator': 'LS',
  'paragraph-separator': 'PS',
  'zero-width-space': 'ZWSP',
  'zero-width-non-joiner': 'ZWNJ',
  'zero-width-joiner': 'ZWJ',
  'word-joiner': 'WJ',
  'invisible-math': 'INV',
  bom: 'BOM',
  'soft-hyphen': 'SHY',
  bidi: 'BIDI',
  'variation-selector': 'VS',
  tag: 'TAG',
  blank: 'BLANK',
  format: 'FMT',
  control: 'CTRL',
};

export type MarkTone = 'plain' | 'space' | 'break' | 'hidden';

/** How a mark is drawn: quiet for a space or tab, distinct for what does not print. */
export function toneOf(kind: CharacterKind): MarkTone {
  if (kind === 'space' || kind === 'tab') return 'plain';
  if (KIND_INFO[kind].breaksLine) return 'break';
  return KIND_INFO[kind].invisible ? 'hidden' : 'space';
}
