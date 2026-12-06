import type { EditorMessages } from './messages';

/** A message of the status line, until the next change (spec § 5). */
export interface Notice {
  readonly text: string;
  /** Something the user should know about the saved file (a word left outside the pages). */
  readonly warning: boolean;
}

interface StatusLineProps {
  readonly t: EditorMessages;
  readonly page: number;
  readonly pageCount: number;
  readonly zoom: number;
  readonly toolLabel: string;
  /** Fields filled, for a document with a form. */
  readonly filled: number | undefined;
  readonly changes: number;
  readonly notice: Notice | undefined;
  /** What screen readers are told, in a live region of its own. */
  readonly announcement: string;
}

/** The line under the page: where you are, the tool, and the last thing that happened. */
export function StatusLine(props: StatusLineProps): React.JSX.Element {
  const { t, notice } = props;
  return (
    <div className="ed-status">
      <span className="ed-desk">{t.statusPage(props.page + 1, props.pageCount)}</span>
      <span className="ed-desk">{t.statusZoom(Math.round(props.zoom * 100))}</span>
      <span className="is-ink">{props.toolLabel}</span>
      {props.filled !== undefined && (
        <span className="ed-desk">{t.filledStatus(props.filled)}</span>
      )}
      <span className={`push${notice?.warning === true ? ' is-warning' : ''}`}>
        {notice === undefined ? t.changes(props.changes) : notice.text}
      </span>
      <p className="visually-hidden" role="status" aria-live="polite">
        {props.announcement}
      </p>
    </div>
  );
}
