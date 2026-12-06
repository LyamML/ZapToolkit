import type { ReactNode } from 'react';

import type { Locale } from '../../app/i18n/Locale';
import type { CodeEditorHandle } from './CodeEditor';
import type { JsonWorkshopSession, WorkshopState } from './JsonWorkshopSession';
import type { WorkshopMessages } from './messages';
import type { texts } from './texts';

export type WorkshopTexts = (typeof texts)['en'];

/**
 * The document's editor, as the banners and the schema errors reach it: "Go to the error"
 * puts the cursor there. The editor on screen attaches itself through `attach`; a selection
 * asked while no editor is on screen ("View in the text" from the tree) waits for it.
 */
export class EditorControl {
  private handle: CodeEditorHandle | null = null;
  private waiting: { offset: number; length: number } | undefined;

  readonly attach = (handle: CodeEditorHandle | null): void => {
    this.handle = handle;
    const waiting = this.waiting;
    if (handle !== null && waiting !== undefined) {
      this.waiting = undefined;
      handle.select(waiting.offset, waiting.length);
    }
  };

  select(offset: number, length: number): void {
    if (this.handle === null) {
      this.waiting = { offset, length };
    } else {
      this.handle.select(offset, length);
    }
  }

  goToLine(line: number): void {
    this.handle?.goToLine(line);
  }

  /** See `CodeEditorHandle.replace`; false while no editor is shown. */
  replace(text: string): boolean {
    return this.handle?.replace(text) ?? false;
  }
}

/** What every tab of the workshop needs from the page around it. */
export interface Workshop {
  readonly session: JsonWorkshopSession;
  readonly state: WorkshopState;
  readonly t: WorkshopTexts;
  readonly m: WorkshopMessages;
  readonly locale: Locale;
  readonly narrow: boolean;
  /** Copies a text and says so in the status zone. */
  readonly copy: (text: string) => void;
  readonly editor: EditorControl;
  /** Refuses a paste over 10 MB before it reaches the editor (spec E4). */
  readonly acceptPaste: (text: string) => boolean;
  /** Goes to the Text tab with a range of the document selected (A13). */
  readonly showInText: (offset: number, length: number) => void;
  /** Lays a tab out: its work area, then its settings (a panel, or a drawer on a phone). */
  readonly layout: (stage: ReactNode, side?: ReactNode) => ReactNode;
}
