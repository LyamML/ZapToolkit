import { useState, type DragEvent } from 'react';

import { Icon } from '../../ui/icons';

interface PdfDropProps {
  /** `large`: the whole empty screen. `compact`: the button under the loaded files. */
  readonly size: 'large' | 'compact';
  readonly title: string;
  readonly hint: string;
  readonly onFiles: (files: File[]) => void;
  readonly disabled: boolean;
}

/**
 * A yellow block with its corner cut off, where PDF files come in: dropped on it, or picked
 * with the real file input it labels, so it works with a keyboard and a screen reader.
 * Files are checked by content later (PdfSignature), never trusted here.
 */
export function PdfDrop({ size, title, hint, onFiles, disabled }: PdfDropProps): React.JSX.Element {
  const [dragging, setDragging] = useState(false);

  function handleDragOver(event: DragEvent<HTMLLabelElement>): void {
    if (!disabled && event.dataTransfer.types.includes('Files')) {
      event.preventDefault();
      setDragging(true);
    }
  }

  function handleDrop(event: DragEvent<HTMLLabelElement>): void {
    setDragging(false);
    const files = [...event.dataTransfer.files];
    if (files.length > 0 && !disabled) {
      event.preventDefault();
      onFiles(files);
    }
  }

  return (
    // Dropping is a shortcut; the file input inside the label does the same with a keyboard.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <label
      className={`pdf-drop pdf-drop-${size}${dragging ? ' is-dragging' : ''}${disabled ? ' is-disabled' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={() => {
        setDragging(false);
      }}
      onDrop={handleDrop}
    >
      <svg className="pdf-drop-bolt" viewBox="20 12 52 68" aria-hidden="true">
        <path d="M52 14 L22 52 H42 L36 78 L70 38 H50 Z" />
      </svg>
      <span className="pdf-drop-icon">
        <Icon name={size === 'large' ? 'upload' : 'plus'} size={26} strokeWidth={2.2} />
      </span>
      <span className="pdf-drop-text">
        <strong>{title}</strong>
        <span>{hint}</span>
      </span>
      <input
        className="visually-hidden"
        type="file"
        accept="application/pdf,.pdf"
        multiple
        disabled={disabled}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          if (files.length > 0) {
            onFiles(files);
          }
        }}
      />
    </label>
  );
}
