import { createContext, useContext } from 'react';

/** What a tool page may ask of the site around it. */
export interface ToolShell {
  /**
   * Folds the sidebar into its rail while a document is open, without changing the choice
   * kept in the browser (D-049, D-059); `false` gives the user's choice back.
   */
  requestRail(active: boolean): void;
  /** A file the tool opened, for "Recent files" (D-036), when the settings allow it. */
  fileOpened(name: string): void;
}

const NO_SHELL: ToolShell = {
  requestRail: () => undefined,
  fileOpened: () => undefined,
};

export const ToolShellContext = createContext<ToolShell>(NO_SHELL);

export function useToolShell(): ToolShell {
  return useContext(ToolShellContext);
}
