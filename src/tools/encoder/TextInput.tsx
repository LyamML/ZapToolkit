import { useEffect, useRef, type ClipboardEvent } from 'react';

import type { CodeEditorHandle } from '../json-workshop/CodeEditor';
import type { EditorControl } from '../json-workshop/workshop';

interface TextInputProps {
  readonly value: string;
  readonly onChange: (text: string) => void;
  readonly label: string;
  readonly control: EditorControl;
  readonly describedBy?: string | undefined;
  readonly invalid?: boolean;
  /** A paste the field must refuse (too large): return false to stop it. */
  readonly onPasteText?: (text: string) => boolean;
}

/**
 * The input: a plain text field in the code font, without line numbers (mockup). « Voir dans
 * l'entrée » selects the faulty character; a swap or « Effacer » goes through `replace`, one
 * edit of the browser that Ctrl Z undoes.
 */
export function TextInput({
  value,
  onChange,
  label,
  control,
  describedBy,
  invalid = false,
  onPasteText,
}: TextInputProps): React.JSX.Element {
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const handle: CodeEditorHandle = {
      select(offset, length) {
        const element = area.current;
        if (element === null) return;
        element.focus();
        element.setSelectionRange(offset, offset + length);
      },
      goToLine() {
        area.current?.focus();
      },
      replace(text) {
        const element = area.current;
        const page = element?.ownerDocument;
        // Deprecated, but the only way to an edit the browser can undo; checked after.
        /* eslint-disable @typescript-eslint/no-deprecated -- the only undoable edit */
        if (element === null || page?.execCommand === undefined) return false;
        const before = page.activeElement;
        element.focus({ preventScroll: true });
        element.select();
        const done =
          text === ''
            ? element.value === '' || page.execCommand('delete')
            : page.execCommand('insertText', false, text);
        /* eslint-enable @typescript-eslint/no-deprecated */
        // The button that asked keeps the focus: only the text changed.
        if (before instanceof HTMLElement && before !== element) before.focus();
        return done && element.value === text;
      },
    };
    control.attach(handle);
    return () => {
      control.attach(null);
    };
  }, [control]);

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>): void {
    if (onPasteText !== undefined && !onPasteText(event.clipboardData.getData('text'))) {
      event.preventDefault();
    }
  }

  return (
    <textarea
      ref={area}
      className="enc-text"
      value={value}
      onChange={(event) => {
        onChange(event.target.value);
      }}
      onPaste={handlePaste}
      aria-label={label}
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
      spellCheck={false}
      autoCapitalize="off"
      autoComplete="off"
      autoCorrect="off"
    />
  );
}
