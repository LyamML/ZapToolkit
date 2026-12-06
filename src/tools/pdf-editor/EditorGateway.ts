import type { EditPlan, FontSelection } from '../../engines/pdf/edit/EditPlan';
import type {
  DocumentSummary,
  FontCheck,
  PageText,
  SearchMatch,
} from '../../engines/pdf/edit/PdfEditorDocument';
import type { PdfEditFailure } from '../../workers/pdfEditProtocol';
import { PdfEditWorkerError, type PdfEditWorkerClient } from '../../workers/PdfEditWorkerClient';

/** What the editor asks of its worker; a fake stands in for it in component tests. */
export interface EditorGateway {
  open(name: string, bytes: ArrayBuffer): Promise<DocumentSummary>;
  words(page: number): Promise<PageText>;
  check(font: FontSelection, text: string): Promise<FontCheck>;
  search(query: string): Promise<readonly SearchMatch[]>;
  save(plan: EditPlan): Promise<Uint8Array>;
}

/** The gateway over the real worker. */
export function workerGateway(client: PdfEditWorkerClient): EditorGateway {
  return {
    open: (name, bytes) => client.request({ type: 'open', name, bytes }),
    words: (page) => client.request({ type: 'words', page }),
    check: (font, text) => client.request({ type: 'check', font, text }),
    search: (query) => client.request({ type: 'search', query }),
    save: async (plan) => new Uint8Array((await client.request({ type: 'save', plan })).bytes),
  };
}

/** The failure of a request, or `undefined` for an error that did not come from the worker. */
export function failureOf(error: unknown): PdfEditFailure | undefined {
  return error instanceof PdfEditWorkerError ? error.failure : undefined;
}
