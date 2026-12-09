import type { Rect } from '../content/Geometry';
import { EDITOR_LIMITS } from '../edit/PdfEditorDocument';
import { RedactError } from './RedactError';

/** Limits of "Redact a PDF" (spec § 5, D-058). */
export const REDACT_LIMITS = {
  fileBytes: EDITOR_LIMITS.fileBytes,
  pages: EDITOR_LIMITS.pages,
  /** Pages turned into images in one pass (E4). */
  touchedPages: 100,
  zonesPerPage: 500,
  queryLength: 200,
  /** Resolution of a page turned into an image (§ 3). */
  dpi: 200,
  /**
   * A page drawn with more pixels than this is drawn at a lower resolution (E5). About
   * 16 Mpx keeps 200 dpi up to A3 (7.7 Mpx) and A2; a page costs its canvas and its pixels,
   * 4 bytes each, so about 130 Mo at the peak.
   */
  maxPixels: 16_000_000,
  /** Longest side of a drawn page: browsers refuse larger canvases. */
  maxSide: 16_384,
} as const;

/** A black box to burn into a page, in PDF user space (y upwards). */
export interface RedactZone {
  readonly page: number;
  readonly rect: Rect;
}

/** A text the user searched for and hid; the verification looks for it in the new file. */
export interface RedactQuery {
  readonly text: string;
  readonly matchCase: boolean;
  /** Pages with an occurrence the user unticked (A2): the text may stay there. */
  readonly keptPages: readonly number[];
}

/** Everything a pass of redaction burns and checks. */
export interface RedactionPlan {
  readonly zones: readonly RedactZone[];
  readonly queries: readonly RedactQuery[];
}

/** The pages with at least one zone, in order. */
export function touchedPages(zones: readonly RedactZone[]): number[] {
  return [...new Set(zones.map((zone) => zone.page))].sort((first, second) => first - second);
}

function finite(rect: Rect): boolean {
  return [rect.x0, rect.y0, rect.x1, rect.y1].every(Number.isFinite);
}

/**
 * Refuses a plan the page could not have made: zones outside the document, flat or not
 * finite, too many of them, or a search longer than the field allows.
 * @throws RedactError
 */
export function checkPlan(plan: RedactionPlan, pageCount: number): void {
  const pages = touchedPages(plan.zones);
  if (pages.length === 0) {
    throw new RedactError('nothing-to-redact', 'The plan has no zone');
  }
  if (pages.length > REDACT_LIMITS.touchedPages) {
    throw new RedactError('too-many-pages', 'More pages than one pass allows');
  }
  const perPage = new Map<number, number>();
  for (const zone of plan.zones) {
    if (!Number.isInteger(zone.page) || zone.page < 0 || zone.page >= pageCount) {
      throw new RedactError('invalid-plan', 'A zone is outside the document');
    }
    const { rect } = zone;
    if (!finite(rect) || rect.x1 <= rect.x0 || rect.y1 <= rect.y0) {
      throw new RedactError('invalid-plan', 'A zone is empty or not finite');
    }
    perPage.set(zone.page, (perPage.get(zone.page) ?? 0) + 1);
  }
  if ([...perPage.values()].some((count) => count > REDACT_LIMITS.zonesPerPage)) {
    throw new RedactError('invalid-plan', 'Too many zones on a page');
  }
  for (const query of plan.queries) {
    if (Array.from(query.text).length > REDACT_LIMITS.queryLength) {
      throw new RedactError('invalid-plan', 'A search is too long');
    }
  }
}
