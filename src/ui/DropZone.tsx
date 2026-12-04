import { useEffect, useId, useState, type DragEvent, type ReactNode } from 'react';

interface DropZoneProps {
  /** Value for the file input's `accept` attribute, e.g. "application/pdf,.pdf". */
  readonly accept: string;
  readonly multiple: boolean;
  readonly buttonLabel: string;
  readonly onFiles: (files: File[]) => void;
  readonly children: ReactNode;
  readonly disabled?: boolean;
}

/**
 * Where files come in: drag and drop, a regular file picker, or Ctrl+V.
 * The real `<input type="file">` does the work, so it stays usable with a keyboard
 * and a screen reader. Files are filtered by content later, never trusted here.
 */
export function DropZone({
  accept,
  multiple,
  buttonLabel,
  onFiles,
  children,
  disabled = false,
}: DropZoneProps): React.JSX.Element {
  const inputId = useId();
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (disabled) {
      return undefined;
    }
    function handlePaste(event: ClipboardEvent): void {
      const files = [...(event.clipboardData?.files ?? [])];
      if (files.length > 0) {
        event.preventDefault();
        onFiles(files);
      }
    }
    document.addEventListener('paste', handlePaste);
    return () => {
      document.removeEventListener('paste', handlePaste);
    };
  }, [disabled, onFiles]);

  function handleDragOver(event: DragEvent<HTMLDivElement>): void {
    if (event.dataTransfer.types.includes('Files')) {
      event.preventDefault();
      setDragging(true);
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>): void {
    setDragging(false);
    const files = [...event.dataTransfer.files];
    if (files.length > 0 && !disabled) {
      event.preventDefault();
      onFiles(files);
    }
  }

  return (
    // Dropping is a shortcut; the file input below does the same with a keyboard.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      className={dragging ? 'drop-zone is-dragging' : 'drop-zone'}
      onDragOver={handleDragOver}
      onDragLeave={() => {
        setDragging(false);
      }}
      onDrop={handleDrop}
    >
      <div className="drop-zone-text">{children}</div>
      <label className="button button-primary" htmlFor={inputId}>
        {buttonLabel}
      </label>
      <input
        id={inputId}
        className="visually-hidden"
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = '';
          if (files.length > 0) {
            onFiles(files);
          }
        }}
      />
    </div>
  );
}
