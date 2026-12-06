import type { Edit, EditPlan, FieldValue } from '../../engines/pdf/edit/EditPlan';

/** What the user changed: the plan the worker writes on save. */
export interface PlanState {
  readonly edits: readonly Edit[];
  readonly fields: Readonly<Record<string, FieldValue>>;
  readonly flatten: boolean;
}

/** The plan with its undo and redo history (Ctrl Z, Ctrl Shift Z). */
export interface EditorHistory {
  readonly present: PlanState;
  readonly past: readonly PlanState[];
  readonly future: readonly PlanState[];
  /** The plan last written to a file (or the plan at opening): nothing to lose while shown. */
  readonly saved: PlanState;
}

/** Steps kept for Ctrl Z: enough for a session, bounded for memory (images are kept). */
const MAX_STEPS = 200;

/** 200 objects added per page at most (spec § 5). */
export const MAX_EDITS_PER_PAGE = 200;

export function emptyHistory(flatten = false): EditorHistory {
  const present: PlanState = { edits: [], fields: {}, flatten };
  return { present, past: [], future: [], saved: present };
}

function commit(history: EditorHistory, next: PlanState): EditorHistory {
  if (next === history.present) {
    return history;
  }
  const past = [...history.past, history.present];
  return {
    ...history,
    present: next,
    past: past.length > MAX_STEPS ? past.slice(1) : past,
    future: [],
  };
}

export function addEdit(history: EditorHistory, edit: Edit): EditorHistory {
  const onPage = history.present.edits.filter((existing) => existing.page === edit.page).length;
  if (onPage >= MAX_EDITS_PER_PAGE) {
    return history;
  }
  return commit(history, { ...history.present, edits: [...history.present.edits, edit] });
}

/**
 * Replaces an edit by a changed copy (same id). `merge` folds the change into the last step,
 * so typing a text is one step of Ctrl Z, not one per key.
 */
export function updateEdit(history: EditorHistory, edit: Edit, merge = false): EditorHistory {
  const edits = history.present.edits.map((existing) =>
    existing.id === edit.id ? edit : existing,
  );
  const next = { ...history.present, edits };
  return merge && history.past.length > 0
    ? { ...history, present: next, future: [] }
    : commit(history, next);
}

export function removeEdit(history: EditorHistory, id: string): EditorHistory {
  const edits = history.present.edits.filter((edit) => edit.id !== id);
  return edits.length === history.present.edits.length
    ? history
    : commit(history, { ...history.present, edits });
}

export function setField(history: EditorHistory, name: string, value: FieldValue): EditorHistory {
  return commit(history, {
    ...history.present,
    fields: { ...history.present.fields, [name]: value },
  });
}

/** "Empty the fields": every field gets its empty value, in one step Ctrl Z takes back. */
export function clearFields(
  history: EditorHistory,
  fields: readonly { readonly name: string; readonly value: FieldValue }[],
): EditorHistory {
  const cleared: Record<string, FieldValue> = {};
  for (const field of fields) {
    cleared[field.name] =
      typeof field.value === 'boolean' ? false : Array.isArray(field.value) ? [] : '';
  }
  return commit(history, { ...history.present, fields: cleared });
}

export function setFlatten(history: EditorHistory, flatten: boolean): EditorHistory {
  return commit(history, { ...history.present, flatten });
}

export function undo(history: EditorHistory): EditorHistory {
  const previous = history.past[history.past.length - 1];
  if (previous === undefined) {
    return history;
  }
  return {
    ...history,
    present: previous,
    past: history.past.slice(0, -1),
    future: [history.present, ...history.future],
  };
}

export function redo(history: EditorHistory): EditorHistory {
  const [next, ...rest] = history.future;
  if (next === undefined) {
    return history;
  }
  return { ...history, present: next, past: [...history.past, history.present], future: rest };
}

/** How many changes the status line counts: edits and fields set. */
export function changeCount(history: EditorHistory): number {
  return history.present.edits.length + Object.keys(history.present.fields).length;
}

/** Whether leaving the page would lose something (A18): the plan shown is not the one saved. */
export function isDirty(history: EditorHistory): boolean {
  return history.present !== history.saved;
}

/** Remembers the plan just written to a file; Ctrl Z past it makes the document changed again. */
export function markSaved(history: EditorHistory, plan: PlanState): EditorHistory {
  return { ...history, saved: plan };
}

export function planOf(history: EditorHistory): EditPlan {
  return history.present;
}
