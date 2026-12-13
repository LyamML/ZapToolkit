import type { ImageSize } from './ImageSignature';

/** Width of an SVG that declares no size (spec A6). */
export const SVG_DEFAULT_SIDE = 1024;

/** What the root of an SVG declares: the size it is drawn at. */
export interface SvgHeader {
  readonly size: ImageSize;
}

const BOM = '\ufeff';
/** Prolog an SVG may start with: spaces, an XML declaration, comments, a DOCTYPE. */
const PROLOG = /^(?:\s|<\?xml[^>]*\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>]*>)*/i;
const ROOT = /^<svg(?=[\s/>])/;
/** A DOCTYPE or an entity can expand into billions of characters ("billion laughs"). */
const DANGEROUS = /<!DOCTYPE|<!ENTITY/i;

function startOf(text: string): string {
  const trimmed = text.startsWith(BOM) ? text.slice(1) : text;
  return trimmed.replace(PROLOG, '');
}

function attribute(tag: string, name: string): string | undefined {
  return new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`).exec(tag)?.[1];
}

/** CSS pixels per unit of an absolute length (CSS Values § 6.2). */
const UNITS: Readonly<Record<string, number>> = {
  '': 1,
  px: 1,
  in: 96,
  cm: 96 / 2.54,
  mm: 96 / 25.4,
  pt: 96 / 72,
  pc: 16,
};
/** A number then a unit; on a trimmed value, with no repeated `\s*`: linear (no ReDoS). */
const LENGTH = /^(\d+(?:\.\d+)?(?:e[+-]?\d+)?)([a-z]*)$/i;

/** A length in pixels ("640", "640px", "1in", "1e3"); percentages and em give nothing. */
function pixels(value: string | undefined): number | undefined {
  const match = LENGTH.exec((value ?? '').trim());
  if (match === null) return undefined;
  const unit = UNITS[(match[2] ?? '').toLowerCase()];
  const number = unit === undefined ? Number.NaN : Number(match[1]) * unit;
  return number > 0 && Number.isFinite(number) ? number : undefined;
}

/** The width and height of a readable viewBox. */
function viewBoxOf(value: string | undefined): ImageSize | undefined {
  const parts = (value ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const [, , width, height] = parts;
  if (parts.length !== 4 || width === undefined || height === undefined) {
    return undefined;
  }
  return width > 0 && height > 0 ? { width, height } : undefined;
}

/** What an SVG root says about its size: drawn (`size`) and written by itself (`declared`). */
export interface SvgDescription {
  readonly size: ImageSize;
  readonly declared: ImageSize | undefined;
}

function describeRoot(tag: string): SvgDescription {
  const width = pixels(attribute(tag, 'width'));
  const height = pixels(attribute(tag, 'height'));
  const box = viewBoxOf(attribute(tag, 'viewBox'));
  const ratio = box === undefined ? undefined : box.width / box.height;
  const size = drawnSize(width, height, ratio);
  const fixed = width !== undefined && height !== undefined;
  const halfFixed = (width !== undefined || height !== undefined) && ratio !== undefined;
  if (fixed || halfFixed) return { size, declared: size };
  if (width !== undefined || height !== undefined) return { size, declared: undefined };
  return {
    size,
    declared:
      box === undefined
        ? undefined
        : { width: Math.round(box.width), height: Math.round(box.height) },
  };
}

function drawnSize(
  width: number | undefined,
  height: number | undefined,
  ratio: number | undefined,
): ImageSize {
  if (width !== undefined && height !== undefined) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  if (ratio !== undefined && width !== undefined) {
    return { width: Math.round(width), height: Math.max(1, Math.round(width / ratio)) };
  }
  if (ratio !== undefined && height !== undefined) {
    return { width: Math.max(1, Math.round(height * ratio)), height: Math.round(height) };
  }
  const side = SVG_DEFAULT_SIDE;
  return {
    width: side,
    height: ratio === undefined ? side : Math.max(1, Math.round(side / ratio)),
  };
}

/**
 * Tells an SVG file apart and reads the size its root declares. An SVG is text that can carry
 * scripts: Zap only ever draws it as an image (`<img>`), never inserts it in the page.
 */
export const SvgSignature = {
  /** First bytes that start like an SVG document (decided on the first 4 KB). */
  looksLikeSvg(bytes: Uint8Array): boolean {
    const head = new TextDecoder().decode(bytes.subarray(0, 4096));
    return ROOT.test(startOf(head));
  },

  /**
   * The size an SVG is drawn at and the one it writes itself, read once; `undefined` for an
   * SVG Zap refuses to draw (E7).
   */
  describe(text: string): SvgDescription | undefined {
    if (DANGEROUS.test(text)) {
      return undefined;
    }
    const start = startOf(text);
    const end = start.indexOf('>');
    if (!ROOT.test(start) || end < 0) {
      return undefined;
    }
    return describeRoot(start.slice(0, end));
  },

  /** The declared size, or `undefined` for an SVG Zap refuses to draw (E7). */
  read(text: string): SvgHeader | undefined {
    const description = SvgSignature.describe(text);
    return description === undefined ? undefined : { size: description.size };
  },

  /**
   * The size the root writes itself (`width` and `height`, or the `viewBox`), or `undefined`
   * for an SVG without a fixed size, or one Zap refuses to draw.
   */
  declaredSize(text: string): ImageSize | undefined {
    return SvgSignature.describe(text)?.declared;
  },
};
