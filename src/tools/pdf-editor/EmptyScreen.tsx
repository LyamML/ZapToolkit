import type { ReactNode } from 'react';

import { useMessages } from '../../app/i18n/translations';
import { Icon, type IconName } from '../../ui/icons';
import { useFileDrop } from '../../ui/useFileDrop';
import { messages } from './messages';

interface PdfInputProps {
  readonly className: string;
  readonly disabled: boolean;
  readonly onFiles: (files: File[]) => void;
  readonly children: ReactNode;
}

/** A button that opens the file picker for one PDF; the file is checked by its bytes later. */
export function PdfInput({
  className,
  disabled,
  onFiles,
  children,
}: PdfInputProps): React.JSX.Element {
  return (
    <label className={`${className}${disabled ? ' is-disabled' : ''}`}>
      {children}
      <input
        className="visually-hidden"
        type="file"
        accept="application/pdf,.pdf"
        disabled={disabled}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          if (files.length > 0) {
            onFiles(files);
          }
        }}
      />
    </label>
  );
}

interface EmptyScreenProps {
  readonly busy: boolean;
  readonly status: string;
  readonly onFiles: (files: File[]) => void;
  readonly onExample: () => void;
}

/** "Edit a PDF" with no document yet (mock-up screen 1): the drop zone and three uses. */
export function EmptyScreen({
  busy,
  status,
  onFiles,
  onExample,
}: EmptyScreenProps): React.JSX.Element {
  const t = useMessages(messages);
  const { dragging, handlers } = useFileDrop(onFiles, busy);
  const uses: [IconName, string, string][] = [
    ['replaceText', t.useFixTitle, t.useFixText],
    ['sign', t.useSignTitle, t.useSignText],
    ['form', t.useFillTitle, t.useFillText],
  ];
  return (
    <div className="org-empty">
      {/* Dropping is a shortcut; the "Choose" button does the same with a keyboard. */}
      <div className={`org-drop${dragging ? ' is-dragging' : ''}`} {...handlers}>
        <span className="org-drop-sheets" aria-hidden="true">
          <span />
          <span />
        </span>
        <h2 className="display-title">{t.dropTitle}</h2>
        <p>{t.dropText}</p>
        <div className="org-drop-actions">
          <PdfInput className="btn btn-ink" disabled={busy} onFiles={onFiles}>
            <Icon name="upload" size={18} />
            {t.choose}
          </PdfInput>
          <span className="org-drop-or ed-desk">
            {t.paste} <span className="kbd">Ctrl V</span>
          </span>
        </div>
        <button type="button" className="org-drop-sample" disabled={busy} onClick={onExample}>
          {t.tryExample}
        </button>
        <p role="status" className="org-drop-status">
          {status}
        </p>
      </div>
      <ul className="org-uses" aria-label={t.uses}>
        {uses.map(([icon, title, text]) => (
          <li key={title}>
            <Icon name={icon} size={20} />
            <span>
              <strong>{title}</strong>
              {text}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
