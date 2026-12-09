import { useCallback, useRef, useState } from 'react';

import { EDITOR_LIMITS } from '../../engines/pdf/edit/PdfEditorDocument';
import type { OpenedDocument } from '../../workers/pdfRedactProtocol';
import { baseName } from '../pdf-editor/editorHelpers';
import type { PageFrame, PdfView } from '../pdf-editor/pdfView';
import { failureOf, type RedactGateway } from './RedactGateway';
import type { RedactMessages } from './messages';
import { openFailureMessage, type RedactFailureText } from './redactText';

/** The document in view: its frames come from pdf.js, its summary from the worker. */
export interface OpenDocument {
  readonly summary: OpenedDocument;
  readonly frames: readonly PageFrame[];
  /** Changes when the pages shown are another file (the result): thumbnails draw again. */
  readonly version: number;
}

/** A file the worker holds, with its bytes, to open it again if the worker is lost. */
interface Held {
  readonly name: string;
  readonly bytes: Uint8Array;
}

export function failure(message: string): RedactFailureText {
  return { message, details: [] };
}

export interface RedactDocument {
  readonly doc: OpenDocument | undefined;
  /** Name of the file the person chose, with its extension. */
  readonly sourceName: string;
  readonly busy: boolean;
  readonly setBusy: (busy: boolean) => void;
  readonly error: RedactFailureText | undefined;
  readonly setError: (error: RedactFailureText | undefined) => void;
  /** Opens a file; `true` once it is the document in view. */
  readonly openFile: (file: File) => Promise<boolean>;
  /** The new file replaces what the page shows, if it can be drawn (the check is done). */
  readonly showResult: (bytes: Uint8Array) => Promise<void>;
  /** A7: the new file becomes the document to redact; `true` when it did. */
  readonly continueWith: (name: string, bytes: Uint8Array) => Promise<boolean>;
  /** After a timeout the worker is new and empty: opens the document in it again. */
  readonly recover: () => Promise<void>;
  readonly close: () => void;
}

/**
 * The document of the tool, in the worker and in pdf.js at once. The two always hold the
 * same file: if one cannot take a new file, the other goes back to the one before, so a plan
 * made for one document is never applied to another. The bytes are kept in memory only.
 */
export function useRedactDocument(
  gateway: RedactGateway,
  view: PdfView,
  t: RedactMessages,
): RedactDocument {
  const [doc, setDoc] = useState<OpenDocument | undefined>(undefined);
  const [sourceName, setSourceName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RedactFailureText | undefined>(undefined);
  const inWorker = useRef<Held | undefined>(undefined);
  const inView = useRef<Uint8Array | undefined>(undefined);
  const version = useRef(0);

  const putBack = useCallback(async () => {
    const held = inWorker.current;
    const shown = inView.current;
    if (held !== undefined) {
      await gateway.open(held.name, held.bytes.slice().buffer).catch(() => undefined);
    }
    if (shown !== undefined) {
      await view.load(shown.slice()).catch(() => undefined);
    }
  }, [gateway, view]);

  /** Both take the file, or neither does. */
  const switchTo = useCallback(
    async (held: Held) => {
      let summary: OpenedDocument;
      let frames: readonly PageFrame[];
      try {
        summary = await gateway.open(held.name, held.bytes.slice().buffer);
        frames = await view.load(held.bytes.slice());
      } catch (caught) {
        await putBack();
        throw caught;
      }
      inWorker.current = held;
      inView.current = held.bytes;
      version.current += 1;
      setDoc({ summary, frames, version: version.current });
    },
    [gateway, view, putBack],
  );

  const openFile = useCallback(
    async (file: File): Promise<boolean> => {
      setError(undefined);
      if (file.size > EDITOR_LIMITS.fileBytes) {
        setError(failure(t.tooLarge));
        return false;
      }
      setBusy(true);
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        await switchTo({ name: file.name, bytes });
        setSourceName(file.name);
        return true;
      } catch (caught) {
        setError(failure(openFailureMessage(t, failureOf(caught), file.name)));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [switchTo, t],
  );

  const showResult = useCallback(
    async (bytes: Uint8Array) => {
      try {
        const frames = await view.load(bytes.slice());
        inView.current = bytes;
        version.current += 1;
        setDoc((current) =>
          current === undefined ? current : { ...current, frames, version: version.current },
        );
      } catch {
        // The new file is good, only its preview failed: it can still be saved.
        await view.load((inView.current ?? bytes).slice()).catch(() => undefined);
      }
    },
    [view],
  );

  const continueWith = useCallback(
    async (name: string, bytes: Uint8Array): Promise<boolean> => {
      setBusy(true);
      try {
        await switchTo({ name, bytes });
        return true;
      } catch (caught) {
        setError(failure(openFailureMessage(t, failureOf(caught), baseName(name))));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [switchTo, t],
  );

  const recover = useCallback(async () => {
    const held = inWorker.current;
    if (held !== undefined) {
      await gateway.open(held.name, held.bytes.slice().buffer).catch(() => undefined);
    }
  }, [gateway]);

  const close = useCallback(() => {
    view.close();
    inWorker.current = undefined;
    inView.current = undefined;
    setDoc(undefined);
  }, [view]);

  return {
    doc,
    sourceName,
    busy,
    setBusy,
    error,
    setError,
    openFile,
    showResult,
    continueWith,
    recover,
    close,
  };
}
