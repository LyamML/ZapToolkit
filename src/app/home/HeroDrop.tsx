import { useEffect, useRef, useState, type DragEvent } from 'react';

import { Icon } from '../../ui/icons';
import { HeroArt } from './HeroArt';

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
        onClick={() => input.current?.click()}
        onDragOver={handleDragOver}
        onDragLeave={() => {
          setDragging(false);
        }}
        onDrop={handleDrop}
      >
        <HeroArt />
        <span className="hero-drop-icon">
          <Icon name="upload" size={26} strokeWidth={2.2} />
        </span>
        <strong className="hero-drop-title">Dépose un fichier</strong>
        <span className="hero-drop-text">
          PDF, image, CSV, JSON, audio… ou <u>choisis-le</u>. Tu peux aussi coller avec{' '}
          <span className="kbd">Ctrl V</span>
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
