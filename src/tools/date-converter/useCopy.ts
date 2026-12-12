import { useCallback, useEffect, useRef, useState } from 'react';

/** How long « Copié » stays (spec 2.1, step 4). */
const COPIED_MS = 2_000;
/** The live region is emptied first, so that a second « Copié » is said again. */
const ANNOUNCE_MS = 60;

export type CopyNotice = 'copied' | 'failed';

/**
 * Copies a value to the clipboard on a click (the clipboard is never read, A10), remembers
 * which button did it for two seconds, and says each copy, or that it failed.
 */
export function useCopy(): {
  readonly copied: string | undefined;
  readonly notice: CopyNotice | undefined;
  readonly copy: (key: string, text: string) => void;
} {
  const [copied, setCopied] = useState<string>();
  const [notice, setNotice] = useState<CopyNotice>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const noticeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      clearTimeout(noticeTimer.current);
    },
    [],
  );

  const announce = useCallback((next: CopyNotice) => {
    clearTimeout(noticeTimer.current);
    setNotice(undefined);
    noticeTimer.current = setTimeout(() => {
      setNotice(next);
    }, ANNOUNCE_MS);
  }, []);

  const copy = useCallback(
    (key: string, text: string) => {
      const done = (): void => {
        clearTimeout(timer.current);
        setCopied(key);
        announce('copied');
        timer.current = setTimeout(() => {
          setCopied(undefined);
          setNotice(undefined);
        }, COPIED_MS);
      };
      const failed = (): void => {
        clearTimeout(timer.current);
        setCopied(undefined);
        announce('failed');
      };
      try {
        void navigator.clipboard.writeText(text).then(done, failed);
      } catch {
        // No clipboard at all (an insecure page): said the same way.
        failed();
      }
    },
    [announce],
  );

  return { copied, notice, copy };
}
