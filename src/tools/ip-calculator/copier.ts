import { createContext } from 'react';

/** Copies a text; `key` names the button that then says "Copied". */
export interface Copier {
  readonly copy: (key: string, text: string, label: string) => void;
  readonly copied: string | null;
}

/** The copier of the page, for every copy button of the panels. */
export const CopyContext = createContext<Copier>({ copy: () => undefined, copied: null });
