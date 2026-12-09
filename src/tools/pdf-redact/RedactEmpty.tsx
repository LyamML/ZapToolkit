import type { ReactNode } from 'react';

import { EmptyScreen, type EmptyScreenCopy } from '../pdf-editor/EmptyScreen';
import type { RedactMessages } from './messages';
import type { RedactFailureText } from './redactText';

interface RedactEmptyProps {
  readonly t: RedactMessages;
  readonly band: ReactNode;
  readonly help: ReactNode;
  readonly busy: boolean;
  readonly error: RedactFailureText | undefined;
  readonly onFiles: (files: readonly File[]) => void;
  readonly onExample: () => void;
}

/** The screen before a PDF is open: the band, the drop zone, what the tool does, the help. */
export function RedactEmpty({
  t,
  band,
  help,
  busy,
  error,
  onFiles,
  onExample,
}: RedactEmptyProps): React.JSX.Element {
  const copy: EmptyScreenCopy = {
    dropTitle: t.dropTitle,
    dropText: t.dropText,
    choose: t.choose,
    paste: t.paste,
    tryExample: t.tryExample,
    uses: t.uses,
    useList: [
      ['search', t.useSearchTitle, t.useSearchText],
      ['redact', t.useZoneTitle, t.useZoneText],
      ['shield', t.useCheckTitle, t.useCheckText],
    ],
  };
  return (
    <div className="ed ed-is-empty">
      {band}
      {error !== undefined && (
        <div role="alert" className="org-errors">
          <ul>
            <li>{error.message}</li>
          </ul>
        </div>
      )}
      <EmptyScreen
        busy={busy}
        status={busy ? t.opening : ''}
        copy={copy}
        onFiles={onFiles}
        onExample={onExample}
      />
      {help}
    </div>
  );
}
