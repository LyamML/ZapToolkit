import { useEffect, useState } from 'react';

import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { QrLibEncoder } from '../../engines/qr/QrLibEncoder';
import { QrLimits } from '../../engines/qr/QrLimits';
import { ReadabilityCheck } from '../../engines/qr/ReadabilityCheck';
import { QrWorkerClient } from '../../workers/QrWorkerClient';
import { CanvasLogoDrawer, CanvasQrPainter } from './canvas';
import { CameraSession } from './CameraSession';
import { QrCodes } from './QrCodes';
import { QrCreatorSession } from './QrCreatorSession';
import { QrReaderSession } from './QrReaderSession';

const EXAMPLE_URL = '/exemples/qr-code.png';

async function loadExample(): Promise<File> {
  const response = await fetch(EXAMPLE_URL);
  if (!response.ok) {
    throw new Error(`Example not found: ${String(response.status)}`);
  }
  return new File([await response.blob()], 'qr-code.png', { type: 'image/png' });
}

/**
 * Wires the QR tool to its worker, the canvas and the camera. When the page closes (the
 * address changes), the camera stops, the pending check is dropped and the worker ends.
 */
export default function QrCodesPage({ alias }: ToolPageProps): React.JSX.Element {
  const [wiring] = useState(() => {
    const limits = QrLimits.standard();
    const decoder = QrWorkerClient.forBrowser(limits.decodeTimeoutMs);
    return {
      limits,
      decoder,
      creator: new QrCreatorSession({
        encoder: new QrLibEncoder(),
        checker: new ReadabilityCheck(decoder),
        painter: new CanvasQrPainter(),
        logoDrawer: new CanvasLogoDrawer(),
        limits,
      }),
      reader: new QrReaderSession(decoder, undefined, limits),
      // `mediaDevices` is missing on a page that is not secure: the camera is then unavailable.
      camera: new CameraSession('mediaDevices' in navigator ? navigator.mediaDevices : undefined, {
        document,
        window,
      }),
    };
  });

  useEffect(
    () => () => {
      wiring.camera.dispose();
      wiring.creator.dispose();
      wiring.decoder.dispose();
    },
    [wiring],
  );

  return (
    <QrCodes
      alias={alias}
      creator={wiring.creator}
      reader={wiring.reader}
      camera={wiring.camera}
      decoder={wiring.decoder}
      limits={wiring.limits}
      loadExample={loadExample}
    />
  );
}
