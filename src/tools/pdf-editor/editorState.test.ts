import type { WhiteoutEdit } from '../../engines/pdf/edit/EditPlan';
import { presetOf } from './aliases';
import {
  addEdit,
  changeCount,
  clearFields,
  emptyHistory,
  isDirty,
  markSaved,
  MAX_EDITS_PER_PAGE,
  planOf,
  redo,
  removeEdit,
  setField,
  setFlatten,
  undo,
  updateEdit,
} from './editorState';

function zone(id: string, page = 0): WhiteoutEdit {
  return { kind: 'whiteout', id, page, rect: { x0: 0, y0: 0, x1: 10, y1: 10 }, colour: [1, 1, 1] };
}

describe('editor history', () => {
  it('adds, changes and removes edits, each step undoable', () => {
    let history = addEdit(emptyHistory(), zone('a'));
    history = updateEdit(history, { ...zone('a'), colour: [0, 0, 0] });
    history = removeEdit(history, 'a');
    expect(planOf(history).edits).toEqual([]);
    history = undo(history);
    expect(planOf(history).edits[0]).toMatchObject({ colour: [0, 0, 0] });
    history = undo(undo(history));
    expect(planOf(history).edits).toEqual([]);
    expect(undo(history)).toBe(history);
    history = redo(redo(history));
    expect(planOf(history).edits[0]).toMatchObject({ colour: [0, 0, 0] });
    expect(redo(redo(history))).toEqual(redo(history));
  });

  it('folds a typed change into the last step', () => {
    let history = addEdit(emptyHistory(), zone('a'));
    history = updateEdit(history, { ...zone('a'), colour: [0.5, 0.5, 0.5] });
    history = updateEdit(history, { ...zone('a'), colour: [0, 0, 0] }, true);
    expect(history.past).toHaveLength(2);
    expect(planOf(undo(history)).edits[0]).toMatchObject({ colour: [1, 1, 1] });
  });

  it('forgets the redo steps after a new change', () => {
    const history = addEdit(undo(addEdit(emptyHistory(), zone('a'))), zone('b'));
    expect(history.future).toEqual([]);
    expect(planOf(history).edits.map((edit) => edit.id)).toEqual(['b']);
  });

  it('ignores the removal of an unknown edit', () => {
    const history = addEdit(emptyHistory(), zone('a'));
    expect(removeEdit(history, 'nope')).toBe(history);
  });

  it('caps the objects of a page at 200 (spec § 5)', () => {
    let history = emptyHistory();
    for (let index = 0; index < MAX_EDITS_PER_PAGE; index += 1) {
      history = addEdit(history, zone(String(index)));
    }
    expect(addEdit(history, zone('one more'))).toBe(history);
    expect(addEdit(history, zone('other page', 1)).present.edits).toHaveLength(
      MAX_EDITS_PER_PAGE + 1,
    );
  });

  it('keeps 200 undo steps at most', () => {
    let history = emptyHistory();
    for (let index = 0; index < 250; index += 1) {
      history = setFlatten(history, index % 2 === 0);
    }
    expect(history.past).toHaveLength(200);
  });

  it('sets and empties the fields in one undoable step (A10)', () => {
    let history = setField(emptyHistory(), 'name', 'Claire');
    history = setField(history, 'agree', true);
    expect(changeCount(history)).toBe(2);
    history = clearFields(history, [
      { name: 'name', value: 'Claire' },
      { name: 'agree', value: true },
      { name: 'days', value: ['2'] },
    ]);
    expect(planOf(history).fields).toEqual({ name: '', agree: false, days: [] });
    expect(planOf(undo(history)).fields).toEqual({ name: 'Claire', agree: true });
  });

  it('knows when there is something to lose (A18)', () => {
    expect(isDirty(emptyHistory())).toBe(false);
    expect(isDirty(emptyHistory(true))).toBe(false);
    expect(isDirty(setFlatten(emptyHistory(), true))).toBe(true);
    expect(isDirty(addEdit(emptyHistory(), zone('a')))).toBe(true);
  });

  it('remembers the plan saved: nothing to lose, until Ctrl Z goes past it', () => {
    const changed = addEdit(emptyHistory(), zone('a'));
    const saved = markSaved(changed, changed.present);
    expect(isDirty(saved)).toBe(false);
    expect(isDirty(undo(saved))).toBe(true);
    expect(isDirty(redo(undo(saved)))).toBe(false);
    expect(isDirty(addEdit(saved, zone('b')))).toBe(true);
  });
});

describe('editor aliases', () => {
  it('opens each address on its tool (spec § 1.1)', () => {
    expect(presetOf('pdf-sign')).toBe('signature');
    expect(presetOf('pdf-flatten')).toBe('flatten');
    expect(presetOf('pdf-edit-text')).toBe('replace');
    expect(presetOf('unknown')).toBe('select');
  });
});
