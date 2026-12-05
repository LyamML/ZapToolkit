import { defineMessages, useMessages } from '../../app/i18n/translations';
import { Icon, type IconName } from '../../ui/icons';
import { FileInput } from './FileInput';
import { useFileDrop } from '../../ui/useFileDrop';

const messages = defineMessages({
  en: {
    title: 'Drop your PDF files here',
    text: 'One or more files. They show page by page, ready to sort.',
    choose: 'Choose PDF files',
    paste: 'or paste them with',
    tryExample: 'Try with an example',
    uses: 'What you can do',
    mergeTitle: 'Merge',
    mergeText: 'Drop several PDF files, save them as one.',
    splitTitle: 'Split',
    splitText: 'One file per range, every N pages or page by page.',
    orderTitle: 'Put in order',
    orderText: 'Drag, rotate, copy or remove pages.',
  },
  fr: {
    title: 'Dépose tes PDF ici',
    text: 'Un ou plusieurs fichiers. Ils s’affichent page par page, prêts à être triés.',
    choose: 'Choisir des PDF',
    paste: 'ou colle-les avec',
    tryExample: 'Essayer avec un exemple',
    uses: 'Ce que tu peux faire',
    mergeTitle: 'Fusionner',
    mergeText: 'Dépose plusieurs PDF, enregistre-les en un seul.',
    splitTitle: 'Découper',
    splitText: 'Un fichier par plage, toutes les N pages ou page par page.',
    orderTitle: 'Remettre en ordre',
    orderText: 'Glisse, pivote, duplique ou retire des pages.',
  },
});

interface EmptyScreenProps {
  readonly busy: boolean;
  readonly status: string;
  readonly onFiles: (files: File[]) => void;
  readonly onExample: () => void;
}

/**
 * The organiser with no file yet (D-045): the yellow drop zone with its corner cut off,
 * and the three common uses beside it, to know what to do without reading the guide.
 */
export function EmptyScreen({
  busy,
  status,
  onFiles,
  onExample,
}: EmptyScreenProps): React.JSX.Element {
  const t = useMessages(messages);
  const { dragging, handlers } = useFileDrop(onFiles, busy);
  const uses: [IconName, string, string][] = [
    ['copy', t.mergeTitle, t.mergeText],
    ['scissors', t.splitTitle, t.splitText],
    ['rotate', t.orderTitle, t.orderText],
  ];
  return (
    <div className="org-empty">
      {/* Dropping is a shortcut; the "Choose" button does the same with a keyboard. */}
      <div className={`org-drop${dragging ? ' is-dragging' : ''}`} {...handlers}>
        <span className="org-drop-sheets" aria-hidden="true">
          <span />
          <span />
        </span>
        <h2 className="display-title">{t.title}</h2>
        <p>{t.text}</p>
        <div className="org-drop-actions">
          <FileInput className="btn btn-ink" disabled={busy} onFiles={onFiles}>
            <Icon name="upload" size={18} />
            {t.choose}
          </FileInput>
          <span className="org-drop-or">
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
