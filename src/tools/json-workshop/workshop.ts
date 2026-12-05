import type { ReactNode } from 'react';

import type { Locale } from '../../app/i18n/Locale';
import type { CodeEditorHandle } from './CodeEditor';
import type { JsonWorkshopSession, WorkshopState } from './JsonWorkshopSession';
import type { WorkshopMessages } from './messages';
import type { texts } from './texts';

export type WorkshopTexts = (typeof texts)['en'];

/**
 * The document's editor, as the banners and the schema errors reach it: "Go to the error"
 * puts the cursor there. The editor on screen attaches itself through `attach`.
 */
export class EditorControl {
  private handle: CodeEditorHandle | null = null;

  readonly attach = (handle: CodeEditorHandle | null): void => {
    this.handle = handle;
  };

  select(offset: number, length: number): void {
    this.handle?.select(offset, length);
  }

  goToLine(line: number): void {
    this.handle?.goToLine(line);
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
  /** Lays a tab out: its work area, then its settings (a panel, or a drawer on a phone). */
  readonly layout: (stage: ReactNode, side?: ReactNode) => ReactNode;
}
