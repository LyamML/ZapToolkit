import { useEffect, useId, useRef, useState, type DragEvent } from 'react';

import { Icon } from '../../ui/icons';

/** Formats colleagues drop most often, shown on the zone. */
const FORMATS = ['PDF', 'JPG', 'PNG', 'WebP', 'HEIC', 'CSV', 'JSON', 'ZIP', 'Texte'];

interface HeroDropProps {
  /** Receives the dropped, chosen or pasted files; returns a message when no tool takes them. */
  readonly onFiles: (files: File[]) => string | undefined;
}

/**
 * The large yellow drop zone of the home page. The whole block is a button that opens
 * the file picker; dropping files on it or pasting them (Ctrl V) does the same.
 */
export function HeroDrop({ onFiles }: HeroDropProps): React.JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState('');
  const titleId = useId();
  const textId = useId();

  useEffect(() => {
    function handlePaste(event: ClipboardEvent): void {
      const files = [...(event.clipboardData?.files ?? [])];
      if (files.length > 0) {
        event.preventDefault();
        setMessage(onFiles(files) ?? '');
      }
    }
    document.addEventListener('paste', handlePaste);
    return () => {
      document.removeEventListener('paste', handlePaste);
    };
  }, [onFiles]);

  function handleDragOver(event: DragEvent<HTMLButtonElement>): void {
    if (event.dataTransfer.types.includes('Files')) {
      event.preventDefault();
      setDragging(true);
    }
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>): void {
    setDragging(false);
    const files = [...event.dataTransfer.files];
    if (files.length > 0) {
      event.preventDefault();
      setMessage(onFiles(files) ?? '');
    }
  }

  return (
    <>
      <button
        type="button"
        className={dragging ? 'hero-drop is-dragging' : 'hero-drop'}
        aria-labelledby={titleId}
        aria-describedby={textId}
        onClick={() => input.current?.click()}
        onDragOver={handleDragOver}
        onDragLeave={() => {
          setDragging(false);
        }}
        onDrop={handleDrop}
      >
        <svg className="hero-drop-bolt" viewBox="20 12 52 68" aria-hidden="true" focusable="false">
          <path d="M52 14 L22 52 H42 L36 78 L70 38 H50 Z" />
        </svg>
        <span className="hero-drop-icon">
          <Icon name="upload" size={26} strokeWidth={2.2} />
        </span>
        <strong id={titleId} className="hero-drop-title">
          Dépose n’importe quel fichier
        </strong>
        <span id={textId} className="hero-drop-text">
          Zap reconnaît le format et te propose les bons outils.
        </span>
        <span className="hero-drop-formats" aria-hidden="true">
          {FORMATS.map((format) => (
            <span key={format}>{format}</span>
          ))}
        </span>
        <span className="hero-drop-actions">
          <span className="btn btn-ink">Choisir un fichier</span>
          <span className="btn btn-soft">
            Coller <span className="kbd">Ctrl V</span>
          </span>
        </span>
      </button>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        data-testid="hero-file-input"
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          if (files.length > 0) {
            setMessage(onFiles(files) ?? '');
          }
        }}
      />
      <p className="hero-drop-status" role="status">
        {message}
      </p>
    </>
  );
}
