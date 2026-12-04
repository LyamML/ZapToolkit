import { useEffect, useState } from 'react';

import { PdfLimits } from '../../engines/pdf/PdfLimits';
import { fileHandoff } from '../../app/handoff/FileHandoff';
import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { PdfWorkerClient } from '../../workers/PdfWorkerClient';
import { PdfOrganizer } from './PdfOrganizer';
import { PdfOrganizerSession } from './PdfOrganizerSession';
import { PdfJsThumbnails } from './thumbnails';

const EXAMPLE_URL = '/exemples/exemple.pdf';

async function loadExample(): Promise<File> {
  const response = await fetch(EXAMPLE_URL);
  if (!response.ok) {
    throw new Error(`Example not found: ${String(response.status)}`);
  }
  return new File([await response.blob()], 'exemple.pdf', { type: 'application/pdf' });
}

/** Wires the organiser to its real worker and pdf.js; the worker stops when the page closes. */
export default function PdfOrganizerPage({ alias }: ToolPageProps): React.JSX.Element {
  const [wiring] = useState(() => {
    const gateway = PdfWorkerClient.forBrowser();
    return {
      gateway,
      session: new PdfOrganizerSession(gateway),
      thumbnails: new PdfJsThumbnails(),
      limits: PdfLimits.standard(),
      initialFiles: fileHandoff.take(),
    };
  });

  useEffect(
    () => () => {
      wiring.gateway.dispose();
    },
    [wiring],
  );

  return (
    <PdfOrganizer
      alias={alias}
      session={wiring.session}
      thumbnails={wiring.thumbnails}
      limits={wiring.limits}
      loadExample={loadExample}
      initialFiles={wiring.initialFiles}
    />
  );
}
