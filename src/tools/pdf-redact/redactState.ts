import type { Rect } from '../../engines/pdf/content/Geometry';
import type { RedactionPlan, RedactQuery } from '../../engines/pdf/redact/RedactionPlan';
import { touchedPages } from '../../engines/pdf/redact/RedactionPlan';
import type { TextHit } from '../../engines/pdf/redact/TextSearch';

/** A black box marked on a page, before anything is burnt. */
export interface ZoneItem {
  readonly id: string;
  readonly page: number;
  readonly rect: Rect;
}

/** What the user marked: the zones, and the texts searched for (the check looks for them). */
export interface RedactDraft {
  readonly zones: readonly ZoneItem[];
  readonly queries: readonly RedactQuery[];
}

/** Undo and redo of the marks (A6): nothing is applied to the file until the confirmation. */
export interface RedactHistory {
  readonly past: readonly RedactDraft[];
  readonly present: RedactDraft;
  readonly future: readonly RedactDraft[];
  /** The zone the last change moved: the next move of it joins the same undo step. */
  readonly mergeId: string | undefined;
}

export const EMPTY_DRAFT: RedactDraft = { zones: [], queries: [] };

export function emptyHistory(): RedactHistory {
  return { past: [], present: EMPTY_DRAFT, future: [], mergeId: undefined };
}

let counter = 0;

/** A fresh id for a zone. */
export function newZoneId(): string {
  counter += 1;
  return `zone-${String(counter)}`;
}

function commit(history: RedactHistory, next: RedactDraft): RedactHistory {
  return {
    past: [...history.past, history.present],
    present: next,
    future: [],
    mergeId: undefined,
  };
}

export function addZones(history: RedactHistory, zones: readonly ZoneItem[]): RedactHistory {
  return zones.length === 0
    ? history
    : commit(history, { ...history.present, zones: [...history.present.zones, ...zones] });
}

export function removeZone(history: RedactHistory, id: string): RedactHistory {
  return history.present.zones.some((zone) => zone.id === id)
    ? commit(history, {
        ...history.present,
        zones: history.present.zones.filter((zone) => zone.id !== id),
      })
    : history;
}

/**
 * Moves or resizes a zone. With `merge`, a run of changes of the same zone (a key held down)
 * is one step of undo.
 */
export function updateZone(
  history: RedactHistory,
  id: string,
  rect: Rect,
  merge = false,
): RedactHistory {
  if (!history.present.zones.some((zone) => zone.id === id)) {
    return history;
  }
  const zones = history.present.zones.map((zone) => (zone.id === id ? { ...zone, rect } : zone));
  if (merge && history.mergeId === id) {
    return { ...history, present: { ...history.present, zones }, future: [] };
  }
  return { ...commit(history, { ...history.present, zones }), mergeId: id };
}

/**
 * The zones of a search and the search itself, as one step of undo: the check looks for the
 * searched text in the new file.
 */
export function markSearch(
  history: RedactHistory,
  zones: readonly ZoneItem[],
  query: RedactQuery,
): RedactHistory {
  const others = history.present.queries.filter((known) => !sameQuery(known, query));
  return commit(history, {
    zones: [...history.present.zones, ...zones],
    queries: [...others, query],
  });
}

function sameQuery(first: RedactQuery, second: RedactQuery): boolean {
  return first.matchCase === second.matchCase && first.text === second.text;
}

/** Remembers a searched text; searching it again replaces what was kept of it. */
export function addQuery(history: RedactHistory, query: RedactQuery): RedactHistory {
  const others = history.present.queries.filter((known) => !sameQuery(known, query));
  return commit(history, { ...history.present, queries: [...others, query] });
}

export function undo(history: RedactHistory): RedactHistory {
  const previous = history.past.at(-1);
  if (previous === undefined) {
    return history;
  }
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
    mergeId: undefined,
  };
}

export function redo(history: RedactHistory): RedactHistory {
  const [next, ...rest] = history.future;
  if (next === undefined) {
    return history;
  }
  return {
    past: [...history.past, history.present],
    present: next,
    future: rest,
    mergeId: undefined,
  };
}

/** What the writer is given. */
export function planOf(draft: RedactDraft): RedactionPlan {
  return {
    zones: draft.zones.map((zone) => ({ page: zone.page, rect: zone.rect })),
    queries: draft.queries,
  };
}

/** The pages with at least one zone, in order. */
export function touchedOf(draft: RedactDraft): number[] {
  return touchedPages(draft.zones);
}

/** Zones of each touched page, in page order (the "To hide" list). */
export function zoneCounts(
  draft: RedactDraft,
): readonly (readonly [page: number, count: number])[] {
  return touchedOf(draft).map(
    (page) => [page, draft.zones.filter((zone) => zone.page === page).length] as const,
  );
}

const SAME = 0.01;

function sameRect(first: Rect, second: Rect): boolean {
  return (
    Math.abs(first.x0 - second.x0) < SAME &&
    Math.abs(first.y0 - second.y0) < SAME &&
    Math.abs(first.x1 - second.x1) < SAME &&
    Math.abs(first.y1 - second.y1) < SAME
  );
}

/**
 * The zones of the ticked occurrences (A2), one per line an occurrence runs over. A box
 * already marked is not marked twice.
 */
export function zonesOfHits(
  hits: readonly TextHit[],
  ticked: ReadonlySet<string>,
  existing: readonly ZoneItem[],
): ZoneItem[] {
  const zones: ZoneItem[] = [];
  for (const hit of hits) {
    if (!ticked.has(hit.id)) {
      continue;
    }
    for (const rect of hit.rects) {
      const known = [...existing, ...zones].some(
        (zone) => zone.page === hit.page && sameRect(zone.rect, rect),
      );
      if (!known) {
        zones.push({ id: newZoneId(), page: hit.page, rect });
      }
    }
  }
  return zones;
}

/** The search kept for the check: the pages where an occurrence was left unticked (A2). */
export function queryOfSearch(
  text: string,
  matchCase: boolean,
  hits: readonly TextHit[],
  ticked: ReadonlySet<string>,
): RedactQuery {
  const keptPages = [
    ...new Set(hits.filter((hit) => !ticked.has(hit.id)).map((hit) => hit.page)),
  ].sort((first, second) => first - second);
  return { text, matchCase, keptPages };
}
