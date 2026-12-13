import { useId } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import { useMessages } from '../../app/i18n/translations';
import {
  PASSPHRASE_WORDS,
  SEPARATORS,
  type PassphraseOptions,
} from '../../engines/random/PassphrasePolicy';
import type { WordLanguage } from '../../engines/random/WordList';
import { Icon } from '../../ui/icons';
import { NumberField } from './NumberField';
import { COUNT, type PassphraseSettings as Settings } from './PasswordsSession';
import { WORD_LIST_SIZES } from './settingsInfo';
import { texts } from './texts';

/** English first, whatever the language of the site (D-069 § 4). */
const LANGUAGES: readonly WordLanguage[] = ['en', 'fr'];

interface PassphraseSettingsProps {
  readonly settings: Settings;
  readonly count: number;
  readonly onChange: (change: Partial<PassphraseOptions>) => void;
  readonly onLanguage: (language: WordLanguage) => void;
  readonly onCount: (count: number) => void;
}

/** Words, their language and separator, capitals, digit, how many (spec A2). */
export function PassphraseSettings({
  settings,
  count,
  onChange,
  onLanguage,
  onCount,
}: PassphraseSettingsProps): React.JSX.Element {
  const t = useMessages(texts);
  const locale = useLocale();
  const id = useId();
  const size = WORD_LIST_SIZES[settings.language];
  const bitsPerWord = Math.log2(size).toLocaleString(locale, { maximumFractionDigits: 1 });
  return (
    <section className="pw-card pw-settings" aria-label={t.settings}>
      <div className="pw-settings-grid">
        <NumberField
          label={t.words}
          value={settings.words}
          min={PASSPHRASE_WORDS.min}
          max={PASSPHRASE_WORDS.max}
          slider
          onChange={(words) => {
            onChange({ words });
          }}
        />
        <div className="pw-field">
          <label className="pw-field-label" htmlFor={`${id}-language`}>
            {t.language}
          </label>
          <div className="pw-select">
            <select
              id={`${id}-language`}
              value={settings.language}
              aria-describedby={`${id}-language-hint`}
              onChange={(event) => {
                onLanguage(event.target.value === 'fr' ? 'fr' : 'en');
              }}
            >
              {LANGUAGES.map((language) => (
                <option key={language} value={language} lang={language}>
                  {t.languages[language]}
                </option>
              ))}
            </select>
            <Icon name="chevron-down" size={16} />
          </div>
          <p className="pw-hint" id={`${id}-language-hint`}>
            {t.listInfo(size.toLocaleString(locale), bitsPerWord, settings.language)}
          </p>
        </div>
        <fieldset className="pw-field pw-field-wide">
          <legend>{t.separator}</legend>
          <div className="pw-segments">
            {SEPARATORS.map((separator) => (
              <label key={separator}>
                <input
                  type="radio"
                  name={`${id}-separator`}
                  value={separator}
                  checked={settings.separator === separator}
                  onChange={() => {
                    onChange({ separator });
                  }}
                />
                {separator !== ' ' && <code aria-hidden="true">{separator}</code>}
                <span>{t.separators[separator]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="pw-field">
          <legend className="visually-hidden">{t.options}</legend>
          <label className="pw-check">
            <input
              type="checkbox"
              checked={settings.capitalize}
              onChange={(event) => {
                onChange({ capitalize: event.target.checked });
              }}
            />
            {t.capitalize}
          </label>
          <label className="pw-check">
            <input
              type="checkbox"
              checked={settings.addDigit}
              onChange={(event) => {
                onChange({ addDigit: event.target.checked });
              }}
            />
            {t.addDigit}
          </label>
        </fieldset>
        <NumberField
          label={t.count}
          value={count}
          min={COUNT.min}
          max={COUNT.max}
          onChange={onCount}
        />
      </div>
    </section>
  );
}
