import type { RedactionPlan } from '../../engines/pdf/redact/RedactionPlan';
import type { RedactionProgress } from '../../engines/pdf/redact/RedactionWriter';
import type { TextHit } from '../../engines/pdf/redact/TextSearch';
import type { OpenedDocument, PdfRedactFailure } from '../../workers/pdfRedactProtocol';
import {
  PdfRedactWorkerError,
  type PdfRedactWorkerClient,
} from '../../workers/PdfRedactWorkerClient';
import type { RedactionOutcomeFile } from './redactTypes';

/** What the tool asks of its worker; a fake stands in for it in component tests. */
export interface RedactGateway {
  open(name: string, bytes: ArrayBuffer): Promise<OpenedDocument>;
  search(query: string, matchCase: boolean): Promise<readonly TextHit[]>;
  redact(
    plan: RedactionPlan,
    progress: (progress: RedactionProgress) => void,
  ): Promise<RedactionOutcomeFile>;
}

/** The gateway over the real worker. */
export function workerGateway(client: PdfRedactWorkerClient): RedactGateway {
  return {
    open: (name, bytes) => client.request({ type: 'open', name, bytes }),
    search: (query, matchCase) => client.request({ type: 'search', query, matchCase }),
    redact: async (plan, progress) => {
      const file = await client.redact(plan, progress);
      return { ...file, bytes: new Uint8Array(file.bytes) };
    },
  };
}

/** The failure of a request, or `undefined` for an error that did not come from the worker. */
export function failureOf(error: unknown): PdfRedactFailure | undefined {
  return error instanceof PdfRedactWorkerError ? error.failure : undefined;
}
