import { useCallback, useEffect, useRef, useState } from 'react';

/** How long « Copié » stays (spec 2.1, step 4). */
const COPIED_MS = 2_000;

/**
 * Copies a value to the clipboard on a click (the clipboard is never read, A10) and
 * remembers which button did it for two seconds.
 */
export function useCopy(): {
  readonly copied: string | undefined;
  readonly copy: (key: string, text: string) => void;
} {
  const [copied, setCopied] = useState<string>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  const copy = useCallback((key: string, text: string) => {
    void navigator.clipboard.writeText(text).then(
      () => {
        clearTimeout(timer.current);
        setCopied(key);
        timer.current = setTimeout(() => {
          setCopied(undefined);
        }, COPIED_MS);
      },
      () => undefined,
    );
  }, []);

  return { copied, copy };
}
