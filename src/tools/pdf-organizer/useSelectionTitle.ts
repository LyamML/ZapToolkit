import { useLocale } from '../../app/i18n/LocaleContext';
import { defineMessages } from '../../app/i18n/translations';
import { formatFor } from './format';

const messages = defineMessages({
  en: {
    noneSelected: 'No page selected',
    selectedOne: 'page selected',
    selectedMany: 'pages selected',
  },
  fr: {
    noneSelected: 'Aucune page sélectionnée',
    selectedOne: 'page sélectionnée',
    selectedMany: 'pages sélectionnées',
  },
});

/** "3 pages selected", or "No page selected": the title of the selection section. */
export function useSelectionTitle(count: number): string {
  const locale = useLocale();
  const t = messages[locale];
  return count === 0
    ? t.noneSelected
    : formatFor(locale).plural(count, t.selectedOne, t.selectedMany);
}
