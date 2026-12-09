import type { ComponentProps } from 'react';

import type { RedactionProgress } from '../../engines/pdf/redact/RedactionWriter';
import type { RedactMessages } from './messages';
import { EditPanel, ResultPanel } from './RedactPanel';

type ResultProps = Omit<ComponentProps<typeof ResultPanel>, 't'>;
type EditProps = Omit<ComponentProps<typeof EditPanel>, 't'>;

interface RedactSidePanelProps {
  readonly t: RedactMessages;
  readonly open: boolean;
  readonly running: boolean;
  readonly progress: RedactionProgress | undefined;
  /** The line under the progress bar ("Page 2 of 4"). */
  readonly status: string;
  /** Set once the file is made: the panel then shows the check. */
  readonly result: ResultProps | undefined;
  readonly edit: EditProps;
}

/** The panel on the right: the marks while editing, the progress, then the check. */
export function RedactSidePanel({
  t,
  open,
  running,
  progress,
  status,
  result,
  edit,
}: RedactSidePanelProps): React.JSX.Element {
  return (
    <aside
      className={`ed-panel${open || running || result !== undefined ? ' is-open' : ''}`}
      aria-labelledby="rd-panel-title"
    >
      {running ? (
        <>
          <div className="ed-panel-head">
            <h2 id="rd-panel-title">{t.working}</h2>
          </div>
          <div className="ed-sec">
            <progress
              className="rd-progress"
              aria-label={t.working}
              max={progress?.phase === 'pages' ? progress.total : undefined}
              value={progress?.phase === 'pages' ? progress.done : undefined}
            />
            <p className="ed-text">{status}</p>
          </div>
        </>
      ) : result !== undefined ? (
        <ResultPanel t={t} {...result} />
      ) : (
        <EditPanel t={t} {...edit} />
      )}
    </aside>
  );
}
