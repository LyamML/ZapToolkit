import { useEffect, useId, useRef, useState } from 'react';

import { Icon } from '../../ui/icons';
import { useFileDrop } from '../../ui/useFileDrop';
import { useModalDialog } from '../../ui/useModalDialog';
import type { CsvTexts } from './texts';

/** The files the workshop opens: anything that may be a table; the bytes decide. */
export const CSV_ACCEPT = '.csv,.tsv,.txt,.tab,text/csv,text/tab-separated-values,text/plain';

/** A button that opens the file picker; the file is checked by its bytes later. */
export function FileButton({
  className,
  label,
  onFiles,
  iconOnly = false,
  testId,
}: {
  readonly className: string;
  readonly label: string;
  readonly onFiles: (files: File[]) => void;
  readonly iconOnly?: boolean;
  readonly testId?: string;
}): React.JSX.Element {
  return (
    <label className={className} aria-label={iconOnly ? label : undefined}>
      <input
        className="visually-hidden"
        type="file"
        accept={CSV_ACCEPT}
        data-testid={testId}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          if (files.length > 0) onFiles(files);
        }}
      />
      <Icon name="folder" size={18} />
      {!iconOnly && label}
    </label>
  );
}

/** « Coller du texte » (spec § 2.1, step 2): a text area and « Ouvrir ce texte ». */
function PasteDialog({
  open,
  onClose,
  onText,
  t,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onText: (text: string) => void;
  readonly t: CsvTexts;
}): React.JSX.Element {
  const dialog = useModalDialog({ open, onClose });
  const [text, setText] = useState('');
  const title = useId();
  const field = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  // The text area takes the keyboard, not the « Fermer » button the window starts with.
  useEffect(() => {
    if (open) area.current?.focus();
  }, [open]);
  return (
    <dialog ref={dialog} className="csv-paste" aria-labelledby={title}>
      <div className="csv-paste-head">
        <h2 id={title}>{t.pasteTitle}</h2>
        <button type="button" className="icon-button" aria-label={t.close} onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </div>
      <label className="visually-hidden" htmlFor={field}>
        {t.pasteLabel}
      </label>
      <textarea
        ref={area}
        id={field}
        className="csv-paste-text"
        value={text}
        spellCheck={false}
        onChange={(event) => {
          setText(event.target.value);
        }}
      />
      <div className="csv-paste-actions">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          {t.cancel}
        </button>
        <button
          type="button"
          className="btn btn-accent"
          disabled={text.trim() === ''}
          onClick={() => {
            const pasted = text;
            setText('');
            onText(pasted);
          }}
        >
          {t.pasteOpen}
        </button>
      </div>
    </dialog>
  );
}

/** The workshop with no table (mock-up screen 7): the big drop zone and the alias's note. */
export function EmptyScreen({
  t,
  note,
  onFiles,
  onText,
  onExample,
}: {
  readonly t: CsvTexts;
  /** The sentence of the alias (A1), under the drop zone. */
  readonly note: string;
  readonly onFiles: (files: File[]) => void;
  readonly onText: (text: string) => void;
  readonly onExample: () => void;
}): React.JSX.Element {
  const { dragging, handlers } = useFileDrop(onFiles, false);
  const [pasting, setPasting] = useState(false);
  return (
    <div className="csv-empty">
      {/* Dropping is a shortcut; « Choisir un fichier » does the same with a keyboard. */}
      <div className={`org-drop csv-drop${dragging ? ' is-dragging' : ''}`} {...handlers}>
        <span className="csv-drop-sheet" aria-hidden="true" />
        <h2 className="display-title">{t.dropTitle}</h2>
        <p>{t.dropText}</p>
        <div className="org-drop-actions">
          <FileButton
            className="btn btn-ink"
            label={t.choose}
            onFiles={onFiles}
            testId="csv-file-input"
          />
          <button
            type="button"
            className="org-drop-sample csv-drop-paste"
            onClick={() => {
              setPasting(true);
            }}
          >
            <Icon name="paste" size={18} />
            {t.pasteText}
          </button>
          <button type="button" className="org-drop-sample" onClick={onExample}>
            {t.tryExample}
          </button>
        </div>
        <p className="org-drop-or csv-drop-hint">
          {t.pasteHint} <span className="kbd">Ctrl V</span>
        </p>
      </div>
      {note !== '' && <p className="csv-alias-note">{note}</p>}
      <PasteDialog
        open={pasting}
        t={t}
        onClose={() => {
          setPasting(false);
        }}
        onText={(text) => {
          setPasting(false);
          onText(text);
        }}
      />
    </div>
  );
}

/** The card shown while a file opens (spec § 2.1, step 3), with « Annuler ». */
export function OpeningCard({
  t,
  name,
  rows,
  done,
  onCancel,
}: {
  readonly t: CsvTexts;
  readonly name: string;
  readonly rows: string | undefined;
  readonly done: number;
  readonly onCancel: () => void;
}): React.JSX.Element {
  const title = useId();
  return (
    <section className="csv-opening" aria-labelledby={title}>
      <h2 id={title}>{t.opening(name)}</h2>
      <progress max={1} value={done} aria-labelledby={title} />
      <p role="status">{rows ?? ''}</p>
      <button type="button" className="btn btn-ghost" onClick={onCancel}>
        {t.cancel}
      </button>
    </section>
  );
}
