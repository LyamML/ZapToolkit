import { useId } from 'react';

import {
  DATE_TAG_PLATFORMS,
  DateTags,
  isDateTagPlatform,
  isStyledPlatform,
  TAG_STYLES,
  DEFAULT_TAG_STYLE,
  isTagStyle,
  type StyledPlatform,
  type TagStyle,
} from '../../engines/dates/output/DateTags';
import type { DateLocale, Reading } from '../../engines/dates/Reading';
import { Icon } from '../../ui/icons';
import { CopyButton } from './CopyButton';
import type { DateConverterSession, DateState } from './DateConverterSession';
import type { DateTexts } from './texts';

interface IntegrationsProps {
  readonly reading: Reading;
  readonly session: DateConverterSession;
  readonly state: DateState;
  readonly t: DateTexts;
  readonly locale: DateLocale;
  readonly copied: string | undefined;
  readonly onCopy: (key: string, text: string) => void;
}

/**
 * « f · date et heure (défaut) ». Slack's tokens are long and already in the tag: its
 * options keep the words alone, so that they fit a phone.
 */
function optionText(
  platform: StyledPlatform,
  style: TagStyle,
  texts: DateTexts['integrations'],
): string {
  const words = `${texts.styles[style]}${style === DEFAULT_TAG_STYLE ? ` ${texts.default}` : ''}`;
  return platform === 'slack' ? words : `${DateTags.code(platform, style)} · ${words}`;
}

/**
 * « Intégrations » (D-072 § 1): the date as a Discord, Telegram or Slack tag, or an HTML
 * `<time>` element, with its style and what the platform will show. The platforms are a
 * group of radio buttons: arrows move between them, as in the unit picker.
 */
export function Integrations({
  reading,
  session,
  state,
  t,
  locale,
  copied,
  onCopy,
}: IntegrationsProps): React.JSX.Element {
  const id = useId();
  const texts = t.integrations;
  const platform = state.integration;
  const name = texts.names[platform];
  const styled = isStyledPlatform(platform);
  const style = styled ? session.tagStyle(platform) : DEFAULT_TAG_STYLE;
  const { tag, preview, warning } = DateTags.write(platform, style, {
    instant: reading.instant,
    now: state.tick,
    zone: state.zone,
    locale,
  });
  // The tag itself is in the key: the tick goes once the style or the date changes.
  const copyKey = `tag-${platform}-${tag}`;
  const previewLabel = !styled
    ? texts.htmlPreview
    : platform === 'slack'
      ? texts.previewAbout(name)
      : texts.preview(name);

  return (
    <section className="dates-integrations" aria-labelledby={`${id}-title`}>
      <h3 className="dates-head" id={`${id}-title`}>
        {texts.title}
      </h3>
      <div className="dates-tag">
        {/* The look of the unit picker: a row of segments, one checked. */}
        <div className="dates-units dates-platforms" role="radiogroup" aria-label={texts.platform}>
          {DATE_TAG_PLATFORMS.map((option) => (
            <label key={option}>
              <input
                type="radio"
                name={`${id}-platform`}
                value={option}
                checked={platform === option}
                onChange={(event) => {
                  if (isDateTagPlatform(event.target.value))
                    session.setIntegration(event.target.value);
                }}
              />
              <span>{texts.names[option]}</span>
            </label>
          ))}
        </div>
        <div className="dates-tag-body">
          <code className="dates-tag-code">{tag}</code>
          {styled ? (
            <div className="dates-tag-options">
              <span className="dates-style">
                <label htmlFor={`${id}-style`} className="visually-hidden">
                  {texts.styleLabel(name)}
                </label>
                <select
                  id={`${id}-style`}
                  value={style}
                  onChange={(event) => {
                    if (isTagStyle(event.target.value))
                      session.setTagStyle(platform, event.target.value);
                  }}
                >
                  {TAG_STYLES.map((option) => (
                    <option key={option} value={option}>
                      {optionText(platform, option, texts)}
                    </option>
                  ))}
                </select>
                <Icon name="chevron-down" size={16} />
              </span>
              {platform === 'discord' ? null : (
                <span className="dates-tag-note">{texts.forBots}</span>
              )}
            </div>
          ) : null}
          <p className="dates-preview">
            {previewLabel} <b>{preview}</b>
          </p>
          {warning === undefined ? null : (
            <p className="dates-tag-note">
              {warning === 'no-html-date'
                ? texts.warnings['no-html-date']
                : texts.warnings['outside-32-bit'](name)}
            </p>
          )}
        </div>
        <CopyButton
          label={t.copy(texts.tag(name))}
          done={copied === copyKey}
          onClick={() => {
            onCopy(copyKey, tag);
          }}
        />
      </div>
    </section>
  );
}
