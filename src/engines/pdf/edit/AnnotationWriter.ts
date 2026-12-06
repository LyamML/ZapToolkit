import { PDFArray, PDFHexString, PDFName, type PDFContext, type PDFPage } from '@cantoo/pdf-lib';

import { formatNumber as f } from '../content/ContentWriter';
import type { Point, Rect } from '../content/Geometry';
import type { AnnotationEdit, AnnotationType } from './EditPlan';

const PRINT = 4;
/** Ellipse drawn with four Bézier curves (kappa). */
const KAPPA = 0.5523;

const SUBTYPES: Readonly<Record<AnnotationType, string>> = {
  highlight: 'Highlight',
  underline: 'Underline',
  strike: 'StrikeOut',
  ink: 'Ink',
  square: 'Square',
  circle: 'Circle',
  line: 'Line',
  arrow: 'Line',
  note: 'Text',
};

function rgb(edit: AnnotationEdit): string {
  return edit.colour.map(f).join(' ');
}

function quadPoints(quads: readonly Rect[]): number[] {
  return quads.flatMap((quad) => [
    quad.x0,
    quad.y1,
    quad.x1,
    quad.y1,
    quad.x0,
    quad.y0,
    quad.x1,
    quad.y0,
  ]);
}

function ellipse(rect: Rect): string {
  const cx = (rect.x0 + rect.x1) / 2;
  const cy = (rect.y0 + rect.y1) / 2;
  const rx = (rect.x1 - rect.x0) / 2;
  const ry = (rect.y1 - rect.y0) / 2;
  const ox = rx * KAPPA;
  const oy = ry * KAPPA;
  return [
    `${f(cx - rx)} ${f(cy)} m`,
    `${f(cx - rx)} ${f(cy + oy)} ${f(cx - ox)} ${f(cy + ry)} ${f(cx)} ${f(cy + ry)} c`,
    `${f(cx + ox)} ${f(cy + ry)} ${f(cx + rx)} ${f(cy + oy)} ${f(cx + rx)} ${f(cy)} c`,
    `${f(cx + rx)} ${f(cy - oy)} ${f(cx + ox)} ${f(cy - ry)} ${f(cx)} ${f(cy - ry)} c`,
    `${f(cx - ox)} ${f(cy - ry)} ${f(cx - rx)} ${f(cy - oy)} ${f(cx - rx)} ${f(cy)} c`,
  ].join('\n');
}

function polyline(points: readonly Point[]): string {
  return points
    .map((point, index) => `${f(point.x)} ${f(point.y)} ${index === 0 ? 'm' : 'l'}`)
    .join('\n');
}

/** Two short strokes at the end of a line: an open arrow head. */
function arrowHead(from: Point, to: Point, width: number): string {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const length = Math.max(8, width * 4);
  const wing = (turn: number): Point => ({
    x: to.x - length * Math.cos(angle + turn),
    y: to.y - length * Math.sin(angle + turn),
  });
  const left = wing(Math.PI / 7);
  const right = wing(-Math.PI / 7);
  return `${f(left.x)} ${f(left.y)} m ${f(to.x)} ${f(to.y)} l ${f(right.x)} ${f(right.y)} l S`;
}

/** The drawing of the annotation, in page space (the appearance's box is its `Rect`). */
function appearance(edit: AnnotationEdit): string {
  const colour = rgb(edit);
  const quads = edit.quads ?? [edit.rect];
  switch (edit.type) {
    case 'highlight':
      return `/GS0 gs ${colour} rg\n${quads.map((quad) => `${f(quad.x0)} ${f(quad.y0)} ${f(quad.x1 - quad.x0)} ${f(quad.y1 - quad.y0)} re f`).join('\n')}`;
    case 'underline':
    case 'strike':
      return `/GS0 gs ${colour} RG\n${quads
        .map((quad) => {
          const height = quad.y1 - quad.y0;
          const y = edit.type === 'underline' ? quad.y0 + height * 0.08 : quad.y0 + height * 0.42;
          return `${f(Math.max(0.5, height * 0.07))} w ${f(quad.x0)} ${f(y)} m ${f(quad.x1)} ${f(y)} l S`;
        })
        .join('\n')}`;
    case 'ink':
      return `/GS0 gs ${colour} RG ${f(edit.width)} w 1 J 1 j\n${(edit.paths ?? []).map((path) => `${polyline(path)} S`).join('\n')}`;
    case 'square': {
      const { rect, width } = edit;
      const half = width / 2;
      return `/GS0 gs ${colour} RG ${f(width)} w ${f(rect.x0 + half)} ${f(rect.y0 + half)} ${f(rect.x1 - rect.x0 - width)} ${f(rect.y1 - rect.y0 - width)} re S`;
    }
    case 'circle': {
      const half = edit.width / 2;
      const inner = {
        x0: edit.rect.x0 + half,
        y0: edit.rect.y0 + half,
        x1: edit.rect.x1 - half,
        y1: edit.rect.y1 - half,
      };
      return `/GS0 gs ${colour} RG ${f(edit.width)} w\n${ellipse(inner)} S`;
    }
    case 'line':
    case 'arrow': {
      const [from, to] = edit.paths?.[0] ?? [];
      if (from === undefined || to === undefined) {
        return '';
      }
      const line = `/GS0 gs ${colour} RG ${f(edit.width)} w 1 J ${polyline([from, to])} S`;
      return edit.type === 'arrow' ? `${line}\n${arrowHead(from, to, edit.width)}` : line;
    }
    case 'note': {
      const { x0, y0, x1, y1 } = edit.rect;
      const w = x1 - x0;
      const h = y1 - y0;
      return [
        `${colour} rg 0.11 0.1 0.08 RG 1 w`,
        `${f(x0 + 0.5)} ${f(y0 + h * 0.25)} ${f(w - 1)} ${f(h * 0.75 - 0.5)} re B`,
        `${f(x0 + w * 0.25)} ${f(y0 + h * 0.25)} m ${f(x0 + w * 0.2)} ${f(y0)} l ${f(x0 + w * 0.5)} ${f(y0 + h * 0.25)} l f`,
        `${f(x0 + w * 0.22)} ${f(y0 + h * 0.7)} m ${f(x1 - w * 0.22)} ${f(y0 + h * 0.7)} l S`,
        `${f(x0 + w * 0.22)} ${f(y0 + h * 0.5)} m ${f(x1 - w * 0.35)} ${f(y0 + h * 0.5)} l S`,
      ].join('\n');
    }
  }
}

/**
 * Writes standard PDF annotations (spec A12): highlight, underline, strike-out, ink, square,
 * circle, line (with an open arrow for "arrow") and text notes, each with its appearance
 * stream, so every reader draws them the same way, and other editors can still change them.
 */
export function addAnnotation(
  context: PDFContext,
  page: PDFPage,
  edit: AnnotationEdit,
  now: Date,
): void {
  const margin = edit.type === 'note' ? 0 : edit.width + 8;
  const rect = {
    x0: edit.rect.x0 - margin,
    y0: edit.rect.y0 - margin,
    x1: edit.rect.x1 + margin,
    y1: edit.rect.y1 + margin,
  };
  const box = [rect.x0, rect.y0, rect.x1, rect.y1];
  const graphicsState = context.obj({
    Type: 'ExtGState',
    CA: edit.opacity,
    ca: edit.opacity,
    BM: edit.type === 'highlight' ? 'Multiply' : 'Normal',
  });
  const stream = context.flateStream(appearance(edit), {
    Type: 'XObject',
    Subtype: 'Form',
    BBox: box,
    Resources: { ExtGState: { GS0: graphicsState } },
  });
  const annotation = context.obj({
    Type: 'Annot',
    Subtype: SUBTYPES[edit.type],
    Rect: box,
    F: PRINT,
    C: [...edit.colour],
    CA: edit.opacity,
    AP: { N: context.register(stream) },
    P: page.ref,
  });
  annotation.set(PDFName.of('NM'), PDFHexString.fromText(edit.id));
  annotation.set(PDFName.of('M'), PDFHexString.fromText(pdfDate(now)));
  if (edit.quads !== undefined) {
    annotation.set(PDFName.of('QuadPoints'), context.obj(quadPoints(edit.quads)));
  }
  if (edit.type === 'ink') {
    annotation.set(
      PDFName.of('InkList'),
      context.obj((edit.paths ?? []).map((path) => path.flatMap((point) => [point.x, point.y]))),
    );
  }
  if (
    edit.type === 'ink' ||
    edit.type === 'square' ||
    edit.type === 'circle' ||
    edit.type === 'line' ||
    edit.type === 'arrow'
  ) {
    annotation.set(PDFName.of('BS'), context.obj({ W: edit.width }));
  }
  if (edit.type === 'line' || edit.type === 'arrow') {
    const [from, to] = edit.paths?.[0] ?? [];
    if (from !== undefined && to !== undefined) {
      annotation.set(PDFName.of('L'), context.obj([from.x, from.y, to.x, to.y]));
      annotation.set(
        PDFName.of('LE'),
        context.obj(['None', edit.type === 'arrow' ? 'OpenArrow' : 'None']),
      );
    }
  }
  if (edit.type === 'note') {
    annotation.set(PDFName.of('Name'), PDFName.of('Comment'));
    annotation.set(PDFName.of('Open'), context.obj(false));
  }
  if (edit.contents !== undefined && edit.contents !== '') {
    annotation.set(PDFName.of('Contents'), PDFHexString.fromText(edit.contents));
  }
  const ref = context.register(annotation);
  const annots = page.node.Annots();
  if (annots instanceof PDFArray) {
    annots.push(ref);
  } else {
    page.node.set(PDFName.of('Annots'), context.obj([ref]));
  }
}

/** A date in PDF form: `D:YYYYMMDDHHmmSSZ`. */
export function pdfDate(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `D:${String(date.getUTCFullYear())}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}
