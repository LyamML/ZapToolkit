import { useEffect, useRef, useState } from 'react';

/** What the tool needs of `navigator.clipboard`. */
export interface ClipboardAccess {
  writeText(text: string): Promise<void>;
}

/** How long "Copied" stays on a button. */
const COPIED_MS = 2000;

/** A repeated message gets a no-break space, or loses it, so screen readers read it again. */
export function nextStatus(previous: string, message: string): string {
  return previous === message ? `${message}\u00a0` : message;
}

export interface Copier {
  /** Which button was just used, for its « Copied ». */
  readonly copied: string | null;
  /** The message for the live region. */
  readonly status: string;
  copy(text: string, key: string, name: string): void;
  say(message: string): void;
}

/** Copies a text to the clipboard, says so, and lets the button say « Copied » for a moment. */
export function useCopier(
  clipboard: ClipboardAccess | undefined,
  copiedMessage: (name: string) => string,
): Copier {
  const [copied, setCopied] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const timer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
    },
    [],
  );

  return {
    copied,
    status,
    copy(text, key, name) {
      if (clipboard === undefined) return;
      clipboard.writeText(text).then(
        () => {
          setCopied(key);
          setStatus((previous) => nextStatus(previous, copiedMessage(name)));
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => {
            setCopied(null);
          }, COPIED_MS);
        },
        () => undefined,
      );
    },
    say(message) {
      setStatus((previous) => nextStatus(previous, message));
    },
  };
}
