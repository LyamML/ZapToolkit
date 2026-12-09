import { useEffect, useState } from 'react';

import { fileHandoff } from '../../app/handoff/FileHandoff';
import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { PdfRedactWorkerClient } from '../../workers/PdfRedactWorkerClient';
import { PdfJsView } from '../pdf-editor/pdfView';
import { PdfRedact } from './PdfRedact';
import { workerGateway } from './RedactGateway';

const EXAMPLE_URL = '/exemples/contrat-exemple.pdf';

async function loadExample(): Promise<File> {
  const response = await fetch(EXAMPLE_URL);
  if (!response.ok) {
    throw new Error(`Example not found: ${String(response.status)}`);
  }
  return new File([await response.blob()], 'contrat-exemple.pdf', { type: 'application/pdf' });
}

/** Wires the tool to its real worker and pdf.js; both stop when the page closes. */
export default function PdfRedactPage({ alias }: ToolPageProps): React.JSX.Element {
  const [wiring] = useState(() => {
    const client = PdfRedactWorkerClient.forBrowser();
    return {
      client,
      gateway: workerGateway(client),
      view: new PdfJsView(),
      // A document handed over by the editor, or dropped on the home page: in memory only.
      initialFiles: fileHandoff.take(),
    };
  });

  useEffect(
    () => () => {
      wiring.client.dispose();
      wiring.view.close();
    },
    [wiring],
  );

  return (
    <PdfRedact
      alias={alias}
      gateway={wiring.gateway}
      view={wiring.view}
      loadExample={loadExample}
      initialFiles={wiring.initialFiles}
    />
  );
}
