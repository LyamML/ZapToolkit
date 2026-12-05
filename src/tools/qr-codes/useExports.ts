import { useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { QrLimits } from '../../engines/qr/QrLimits';
import { saveFile } from '../../ui/saveFile';
import { messageFor } from './messages';
import type { CreatorState, QrCreatorSession } from './QrCreatorSession';
import { texts } from './texts';

/** Browsers that can put an image in the clipboard; the button is hidden elsewhere (A8). */
function canCopyImages(): boolean {
  return typeof ClipboardItem !== 'undefined' && typeof navigator.clipboard.write === 'function';
}

/** The downloads of the code (spec points 7 and 8), shared by the tool bar and the phone bar. */
export interface Exports {
  /** A code is there. */
  readonly ready: boolean;
  /** The PNG size cannot hold the code: no PNG and no copy. */
  readonly tooSmall: boolean;
  readonly canCopy: boolean;
  readonly error: string;
  readonly status: string;
  readonly png: () => Promise<void>;
  readonly svg: () => Promise<void>;
  readonly copy: () => Promise<void>;
}

export function useExports(
  state: CreatorState,
  session: QrCreatorSession,
  limits: QrLimits,
): Exports {
  const locale = useLocale();
  const t = texts[locale].preview;
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const ready = state.outcome.status === 'ready';
  const baseName = (t.fileName as Partial<Record<string, string>>)[state.kind] ?? t.fileName.text;

  async function run(work: () => Promise<void>): Promise<void> {
    setError('');
    setStatus('');
    try {
      await work();
    } catch (failure) {
      setError(messageFor(failure, limits, locale));
    }
  }

  return {
    ready,
    // One pixel per module at least: below, no PNG can hold the code.
    tooSmall: ready && state.minPngSide !== undefined && state.minPngSide > state.pngSide,
    canCopy: canCopyImages(),
    error,
    status,
    png: () =>
      run(async () => {
        const png = await session.exportPng();
        saveFile(new Uint8Array(await png.arrayBuffer()), `${baseName}.png`, 'image/png');
      }),
    svg: () =>
      run(() => {
        saveFile(new TextEncoder().encode(session.exportSvg()), `${baseName}.svg`, 'image/svg+xml');
        return Promise.resolve();
      }),
    copy: () =>
      run(async () => {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': session.exportPng() })]);
        setStatus(t.copied);
      }),
  };
}
