import { defineMessages, useMessages } from '../i18n/translations';

const messages = defineMessages({
  en: { soon: 'coming soon' },
  fr: { soon: 'bientôt' },
});

/** The tag of a tool not built yet (D-032), in the language of the page. */
export function useSoonLabel(): string {
  return useMessages(messages).soon;
}
