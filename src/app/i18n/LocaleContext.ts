import { createContext, useContext } from 'react';

import { DEFAULT_LOCALE, type Locale } from './Locale';

/** The language of the page, set by the app; English outside it (tests, isolated parts). */
export const LocaleContext = createContext<Locale>(DEFAULT_LOCALE);

export function useLocale(): Locale {
  return useContext(LocaleContext);
}
