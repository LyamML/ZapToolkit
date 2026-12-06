import { useEffect, useState } from 'react';

import { fileHandoff } from '../../app/handoff/FileHandoff';
import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { PdfEditWorkerClient } from '../../workers/PdfEditWorkerClient';
import { workerGateway } from './EditorGateway';
import { canvasPng } from './imageFiles';
import { PdfEditor } from './PdfEditor';
import { PdfJsView } from './pdfView';
import { SignatureStore } from './SignatureStore';

const EXAMPLE_URL = '/exemples/devis-exemple.pdf';

async function loadExample(): Promise<File> {
  const response = await fetch(EXAMPLE_URL);
  if (!response.ok) {
    throw new Error(`Example not found: ${String(response.status)}`);
  }
  return new File([await response.blob()], 'devis-2026-114.pdf', { type: 'application/pdf' });
}

/** Wires the editor to its real worker and pdf.js; both stop when the page closes. */
export default function PdfEditorPage({ alias }: ToolPageProps): React.JSX.Element {
  const [wiring] = useState(() => {
    const client = PdfEditWorkerClient.forBrowser();
    return {
      client,
      gateway: workerGateway(client),
      view: new PdfJsView(),
      signatures: SignatureStore.forBrowser(),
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
    <PdfEditor
      alias={alias}
      gateway={wiring.gateway}
      view={wiring.view}
      signatures={wiring.signatures}
      toPng={canvasPng}
      loadExample={loadExample}
      initialFiles={wiring.initialFiles}
    />
  );
}
