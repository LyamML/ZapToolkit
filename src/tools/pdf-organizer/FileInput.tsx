import type { ReactNode } from 'react';

interface FileInputProps {
  readonly className: string;
  readonly disabled: boolean;
  readonly onFiles: (files: File[]) => void;
  /** The visible text of the button; it also names the file input. */
  readonly children: ReactNode;
}

/**
 * A button that opens the file picker: a label around the real, hidden file input, so it
 * works with a keyboard and a screen reader. Files are checked by content later
 * (PdfSignature), never trusted here.
 */
export function FileInput({
  className,
  disabled,
  onFiles,
  children,
}: FileInputProps): React.JSX.Element {
  return (
    <label className={`${className}${disabled ? ' is-disabled' : ''}`}>
      {children}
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
