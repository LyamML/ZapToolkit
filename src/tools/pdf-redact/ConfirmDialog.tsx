import { useEffect, useRef } from 'react';

import { Icon, type IconName } from '../../ui/icons';
import { useModalDialog } from '../../ui/useModalDialog';
import type { RedactMessages } from './messages';

interface ConfirmDialogProps {
  readonly t: RedactMessages;
  readonly pages: number;
  /** What goes, what the pages lose, the original (spec § 2.1), one sentence each. */
  readonly lines: readonly string[];
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

const ICONS: readonly IconName[] = ['redact', 'image', 'file', 'alert', 'alert'];

/**
 * The only confirmation of the site (D-059): what a redaction cannot take back. The focus
 * starts on Cancel; Escape cancels. Rendered only while it is open.
 */
export function ConfirmDialog({
  t,
  pages,
  lines,
  onCancel,
  onConfirm,
}: ConfirmDialogProps): React.JSX.Element {
  const dialog = useModalDialog({ open: true, onClose: onCancel });
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // After the dialog's own focus: the safe choice is the one that starts focused.
    cancel.current?.focus();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="ed-modal rd-confirm"
      role="alertdialog"
      aria-labelledby="rd-confirm-title"
      aria-describedby="rd-confirm-text"
    >
      <h2 id="rd-confirm-title">{t.confirmTitle(pages)}</h2>
      <ul id="rd-confirm-text" className="rd-confirm-list">
        {lines.map((line, index) => (
          <li key={index}>
            <Icon name={ICONS[index] ?? 'info'} size={18} />
            <span>{line}</span>
          </li>
        ))}
      </ul>
      <div className="ed-modal-foot">
        <button ref={cancel} type="button" className="btn btn-ghost" onClick={onCancel}>
          {t.cancel}
        </button>
        <button type="button" className="btn btn-danger" onClick={onConfirm}>
          {t.confirm}
        </button>
      </div>
    </dialog>
  );
}
