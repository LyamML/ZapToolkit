import { OutputName } from '../OutputName';

/** The word added to the name of a redacted file, in each language of the site (D-059). */
const SUFFIX = { en: 'redacted', fr: 'caviarde' } as const;

/** "contrat.pdf" → "contrat-caviarde.pdf" in French, "contrat-redacted.pdf" in English. */
export function redactedName(sourceName: string, language: keyof typeof SUFFIX): string {
  return OutputName.pdf(sourceName, SUFFIX[language]);
}
