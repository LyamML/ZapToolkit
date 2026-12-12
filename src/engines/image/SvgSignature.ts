import type { ImageSize } from './ImageSignature';

/** Width of an SVG that declares no size (spec A6). */
export const SVG_DEFAULT_SIDE = 1024;

/** What the root of an SVG declares: the size it is drawn at. */
export interface SvgHeader {
  readonly size: ImageSize;
}

const BOM = '\ufeff';
/** Prolog an SVG may start with: spaces, an XML declaration, comments, a DOCTYPE. */
const PROLOG = /^(?:\s+|<\?xml[^>]*\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>]*>)*/i;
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

/** A length in pixels ("640", "640px"); other units and percentages give nothing. */
function pixels(value: string | undefined): number | undefined {
  const match = /^\s*(\d+(?:\.\d+)?)\s*(?:px)?\s*$/.exec(value ?? '');
  const number = match?.[1] === undefined ? Number.NaN : Number(match[1]);
  return number > 0 ? number : undefined;
}

function viewBoxRatio(value: string | undefined): number | undefined {
  const parts = (value ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const [, , width, height] = parts;
  if (parts.length !== 4 || width === undefined || height === undefined) {
    return undefined;
  }
  return width > 0 && height > 0 ? width / height : undefined;
}

function declaredSize(tag: string): ImageSize {
  const width = pixels(attribute(tag, 'width'));
  const height = pixels(attribute(tag, 'height'));
  const ratio = viewBoxRatio(attribute(tag, 'viewBox'));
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

  /** The declared size, or `undefined` for an SVG Zap refuses to draw (E7). */
  read(text: string): SvgHeader | undefined {
    if (DANGEROUS.test(text)) {
      return undefined;
    }
    const start = startOf(text);
    const end = start.indexOf('>');
    if (!ROOT.test(start) || end < 0) {
      return undefined;
    }
    return { size: declaredSize(start.slice(0, end)) };
  },

  /**
   * The size the root writes itself (`width` and `height`, or the `viewBox`), or `undefined`
   * for an SVG without a fixed size, or one Zap refuses to draw.
   */
  declaredSize(text: string): ImageSize | undefined {
    const header = SvgSignature.read(text);
    if (header === undefined) {
      return undefined;
    }
    const start = startOf(text);
    const root = start.slice(0, start.indexOf('>'));
    if (
      pixels(attribute(root, 'width')) !== undefined ||
      pixels(attribute(root, 'height')) !== undefined
    ) {
      return header.size;
    }
    const [, , width, height] = (attribute(root, 'viewBox') ?? '')
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    return viewBoxRatio(attribute(root, 'viewBox')) === undefined ||
      width === undefined ||
      height === undefined
      ? undefined
      : { width: Math.round(width), height: Math.round(height) };
  },
};
