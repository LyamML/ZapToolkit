import { useId } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { ContrastCheck } from '../../engines/color/ContrastCheck';
import { Icon } from '../../ui/icons';
import { lcText, ratioText } from './format';
import { texts } from './texts';

type Summary = keyof (typeof texts)['en']['summary'];

function summaryOf(check: ContrastCheck): Summary {
  const passes = (id: string): boolean => check.verdicts.find((v) => v.id === id)?.passes ?? false;
  if (passes('aaa-normal')) return 'all';
  if (passes('aa-normal')) return 'aa';
  return passes('aa-large') ? 'large' : 'none';
}

/** The ratio, what it passes, the transparency it was measured through, and the APCA Lc. */
export function Results({
  check,
  textBlended,
  backgroundBlended,
}: {
  readonly check: ContrastCheck;
  readonly textBlended: boolean;
  readonly backgroundBlended: boolean;
}): React.JSX.Element {
  const locale = useLocale();
  const t = texts[locale];
  const id = useId();
  const ratio = t.ratioValue(ratioText(check.shownRatio, locale));
  const summary = summaryOf(check);

  return (
    <section className="cc-card cc-results" aria-labelledby={`${id}-title`}>
      <div className="cc-ratio" role="status">
        <h2 id={`${id}-title`}>{t.ratio}</h2>
        <p className="cc-ratio-value">{ratio}</p>
        <p className={`cc-summary is-${summary}`}>
          <Icon name={summary === 'none' ? 'close' : 'check'} size={18} />
          {t.summary[summary]}
        </p>
      </div>

      <ul className="cc-levels">
        {check.verdicts.map((verdict) => (
          <li key={verdict.id} className={verdict.passes ? 'is-pass' : 'is-fail'}>
            <span className="cc-level-name">
              <strong>{t.levels[verdict.id]}</strong>
              <small>
                {t.criterion[verdict.id]} · {t.needs(ratioText(verdict.required, locale))}
              </small>
            </span>
            <span className="cc-badge">
              <Icon name={verdict.passes ? 'check' : 'close'} size={16} />
              {verdict.passes ? t.pass : t.fail}
            </span>
          </li>
        ))}
      </ul>
      <p className="cc-note">{t.largeNote}</p>

      {check.isBlended && (
        <div className="cc-blend">
          <h3>{t.blend.title}</h3>
          <p>
            {textBlended && backgroundBlended
              ? t.blend.both(check.background.toHex(), check.text.toHex())
              : textBlended
                ? t.blend.text(check.text.toHex())
                : t.blend.background(check.background.toHex())}
          </p>
        </div>
      )}

      <div className="cc-apca">
        <h3>{t.apca.title}</h3>
        <p className="cc-apca-value">{t.apca.value(lcText(check.apca, locale))}</p>
        <p className="cc-note">{t.apca.note}</p>
      </div>
    </section>
  );
}
