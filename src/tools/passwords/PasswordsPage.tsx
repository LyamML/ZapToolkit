import { useState } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { ToolPageProps } from '../../app/registry/ToolRegistry';
import { CryptoRandomSource } from '../../engines/random/CryptoRandomSource';
import type { WordLanguage, WordList } from '../../engines/random/WordList';
import { Passwords } from './Passwords';
import { PasswordsSession } from './PasswordsSession';
import { presetFor } from './presets';

/** Each list is its own file, downloaded the first time a passphrase needs it (spec § 3). */
async function loadWordList(language: WordLanguage): Promise<WordList> {
  if (language === 'fr') {
    return (await import('../../engines/random/wordlists/fr-zap')).FR_ZAP;
  }
  return (await import('../../engines/random/wordlists/en-eff')).EN_EFF;
}

/** Wires the password tool to the browser's randomness, clipboard and word lists. */
export default function PasswordsPage({ alias }: ToolPageProps): React.JSX.Element {
  const locale = useLocale();
  const [session] = useState(
    () =>
      new PasswordsSession(
        { createSource: () => CryptoRandomSource.fromGlobal(), loadWordList },
        presetFor(alias.preset),
        locale,
      ),
  );
  return <Passwords alias={alias} session={session} clipboard={navigator.clipboard} />;
}
