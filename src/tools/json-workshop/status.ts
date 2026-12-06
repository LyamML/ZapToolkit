import type { Workshop } from './workshop';

/** The status of the document: valid and its size, invalid, empty, or why it failed. */
export function documentStatus(w: Workshop): { text: string; bad: boolean } {
  const { doc } = w.state;
  switch (doc.status) {
    case 'valid':
      return { text: w.m.status.valid(w.m.size(doc.bytes ?? 0)), bad: false };
    case 'invalid':
      return { text: w.m.status.invalid, bad: true };
    case 'empty':
      return { text: w.m.status.empty, bad: false };
    case 'failed':
      return { text: doc.failure === undefined ? '' : w.m.failure(doc.failure), bad: true };
    case 'pending':
      return { text: '', bad: false };
  }
}

/** "Last valid version", on the tabs that show the document while its text is broken. */
export function lastValidNote(w: Workshop): string | undefined {
  return w.state.doc.status !== 'valid' && w.state.valid !== undefined
    ? w.m.status.lastValid
    : undefined;
}
