import type { TextHit } from '../../engines/pdf/redact/TextSearch';
import {
  addQuery,
  addZones,
  emptyHistory,
  markSearch,
  planOf,
  queryOfSearch,
  redo,
  removeZone,
  touchedOf,
  undo,
  updateZone,
  zoneCounts,
  zonesOfHits,
  type ZoneItem,
} from './redactState';

function zone(id: string, page: number, x = 10): ZoneItem {
  return { id, page, rect: { x0: x, y0: 10, x1: x + 50, y1: 30 } };
}

function hit(id: string, page: number, x = 10): TextHit {
  return {
    id,
    page,
    rects: [{ x0: x, y0: 10, x1: x + 50, y1: 30 }],
    before: '',
    match: 'Moreau',
    after: '',
  };
}

describe('redact history', () => {
  it('adds, removes, undoes and redoes marks (A6)', () => {
    let history = addZones(emptyHistory(), [zone('a', 0), zone('b', 2)]);
    expect(history.present.zones).toHaveLength(2);
    history = removeZone(history, 'a');
    expect(history.present.zones.map((item) => item.id)).toEqual(['b']);
    history = undo(history);
    expect(history.present.zones).toHaveLength(2);
    history = undo(history);
    expect(history.present.zones).toHaveLength(0);
    expect(undo(history)).toBe(history);
    history = redo(redo(history));
    expect(history.present.zones.map((item) => item.id)).toEqual(['b']);
    expect(redo(history)).toBe(history);
  });

  it('ignores what changes nothing', () => {
    const history = emptyHistory();
    expect(addZones(history, [])).toBe(history);
    expect(removeZone(history, 'nope')).toBe(history);
    expect(updateZone(history, 'nope', zone('x', 0).rect)).toBe(history);
  });

  it('joins a run of moves of one zone in one step of undo', () => {
    let history = addZones(emptyHistory(), [zone('a', 0)]);
    history = updateZone(history, 'a', zone('a', 0, 11).rect, true);
    history = updateZone(history, 'a', zone('a', 0, 12).rect, true);
    history = updateZone(history, 'a', zone('a', 0, 13).rect, true);
    expect(history.present.zones[0]?.rect.x0).toBe(13);
    history = undo(history);
    expect(history.present.zones[0]?.rect.x0).toBe(10);
  });

  it('does not join the moves of two zones, or a move after another change', () => {
    let history = addZones(emptyHistory(), [zone('a', 0), zone('b', 0)]);
    history = updateZone(history, 'a', zone('a', 0, 11).rect, true);
    history = updateZone(history, 'b', zone('b', 0, 12).rect, true);
    history = undo(history);
    expect(history.present.zones[1]?.rect.x0).toBe(10);
    expect(history.present.zones[0]?.rect.x0).toBe(11);
    history = updateZone(history, 'a', zone('a', 0, 20).rect);
    history = updateZone(history, 'a', zone('a', 0, 21).rect);
    expect(undo(history).present.zones[0]?.rect.x0).toBe(20);
  });

  it('keeps one search per text and case, the last one', () => {
    let history = addQuery(emptyHistory(), { text: 'Moreau', matchCase: false, keptPages: [1] });
    history = addQuery(history, { text: 'Moreau', matchCase: false, keptPages: [] });
    history = addQuery(history, { text: 'Moreau', matchCase: true, keptPages: [] });
    expect(history.present.queries).toEqual([
      { text: 'Moreau', matchCase: false, keptPages: [] },
      { text: 'Moreau', matchCase: true, keptPages: [] },
    ]);
  });

  it('marks a search and its zones in one step of undo', () => {
    const query = { text: 'Moreau', matchCase: false, keptPages: [2] };
    const history = markSearch(emptyHistory(), [zone('a', 0), zone('b', 1)], query);
    expect(history.present.zones).toHaveLength(2);
    expect(history.present.queries).toEqual([query]);
    expect(undo(history).present).toEqual(emptyHistory().present);
    const again = markSearch(history, [], { ...query, keptPages: [] });
    expect(again.present.queries).toEqual([{ ...query, keptPages: [] }]);
  });

  it('gives the writer a plan without ids', () => {
    const history = addQuery(addZones(emptyHistory(), [zone('a', 3)]), {
      text: 'x',
      matchCase: false,
      keptPages: [],
    });
    expect(planOf(history.present)).toEqual({
      zones: [{ page: 3, rect: zone('a', 3).rect }],
      queries: [{ text: 'x', matchCase: false, keptPages: [] }],
    });
  });

  it('counts the touched pages and their zones', () => {
    const { present } = addZones(emptyHistory(), [zone('a', 3), zone('b', 0), zone('c', 3)]);
    expect(touchedOf(present)).toEqual([0, 3]);
    expect(zoneCounts(present)).toEqual([
      [0, 1],
      [3, 2],
    ]);
  });
});

describe('zones of a search', () => {
  it('makes a zone for each ticked occurrence only (A2)', () => {
    const hits = [hit('h1', 0), hit('h2', 0, 100), hit('h3', 3)];
    const zones = zonesOfHits(hits, new Set(['h1', 'h3']), []);
    expect(zones.map((item) => [item.page, item.rect.x0])).toEqual([
      [0, 10],
      [3, 10],
    ]);
  });

  it('makes one zone for each line a hit runs over', () => {
    const split: TextHit = {
      ...hit('h1', 0),
      rects: [
        { x0: 300, y0: 10, x1: 350, y1: 30 },
        { x0: 10, y0: 40, x1: 30, y1: 60 },
      ],
    };
    expect(zonesOfHits([split], new Set(['h1']), [])).toHaveLength(2);
  });

  it('does not mark a box twice', () => {
    const existing = [zone('a', 0)];
    expect(
      zonesOfHits([hit('h1', 0), hit('h2', 0, 100)], new Set(['h1', 'h2']), existing),
    ).toHaveLength(1);
    expect(zonesOfHits([hit('h1', 0), hit('h1b', 0)], new Set(['h1', 'h1b']), [])).toHaveLength(1);
  });

  it('keeps the pages of the unticked occurrences for the check (A2)', () => {
    const hits = [hit('h1', 4), hit('h2', 0), hit('h3', 4), hit('h4', 2)];
    expect(queryOfSearch('Moreau', false, hits, new Set(['h4']))).toEqual({
      text: 'Moreau',
      matchCase: false,
      keptPages: [0, 4],
    });
  });
});
