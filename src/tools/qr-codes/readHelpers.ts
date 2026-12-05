import { useEffect, useState } from 'react';

import type { ScannedContent } from '../../engines/qr/ContentAnalyzer';
import { HiddenCharacters } from '../../engines/qr/HiddenCharacters';
import type { QrTexts } from './texts';

/** A read text as it really is: hidden characters shown as ⟨U+…⟩, never as HTML. */
export const shown = (text: string): string => HiddenCharacters.reveal(text);

/**
 * The object URL of a file, revoked when the file changes or the component goes. Set after
 * the effect, so that React's double run in development never shows a revoked address.
 */
export function useObjectUrl(file: Blob | undefined): string | undefined {
  const [entry, setEntry] = useState<{ readonly file: Blob; readonly url: string } | undefined>();
  useEffect(() => {
    if (file === undefined) {
      return undefined;
    }
    const url = URL.createObjectURL(file);
    let active = true;
    void Promise.resolve().then(() => {
      if (active) {
        setEntry({ file, url });
      }
    });
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [file]);
  return entry !== undefined && entry.file === file ? entry.url : undefined;
}

/** One line of the list of A14: what the code holds, in short. */
export function summaryOf(scanned: ScannedContent, t: QrTexts): string {
  switch (scanned.kind) {
    case 'url':
    case 'text':
    case 'geo':
      return shown(scanned.raw.length > 200 ? `${scanned.raw.slice(0, 200)}…` : scanned.raw);
    case 'wifi': {
      const { ssid, security } = scanned.content;
      return t.read.wifiSummary(shown(ssid), security === 'none' ? t.form.securityNone : security);
    }
    case 'contact': {
      const f = scanned.content.fields;
      return shown(
        [f.firstName, f.lastName].filter((part) => part !== '').join(' ') || f.organization,
      );
    }
    case 'event':
      return shown(scanned.content.title);
    case 'email':
      return shown(scanned.content.address);
    case 'sms':
    case 'phone':
      return shown(scanned.content.number);
  }
}
