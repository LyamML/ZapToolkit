import { useId } from 'react';

import { useLocale } from '../../app/i18n/LocaleContext';
import type { Color } from '../../engines/color/Color';
import { Icon } from '../../ui/icons';
import { texts } from './texts';

/** The two colours as typed, on a white page, with samples of text and of a component. */
export function Preview({
  text,
  background,
}: {
  readonly text: Color;
  readonly background: Color;
}): React.JSX.Element {
  const t = texts[useLocale()];
  const id = useId();
  const colors = { color: text.toRgb(), backgroundColor: background.toRgb() };
  return (
    <section className="cc-card cc-preview" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{t.preview}</h2>
      {/* A translucent background is laid over this white page, as the ratio is measured. */}
      <div className="cc-page">
        <div className="cc-stage" style={colors} data-testid="preview">
          <p className="cc-sample-label">{t.previewLarge}</p>
          <p className="cc-sample-large">{t.sampleLarge}</p>
          <p className="cc-sample-label">{t.previewNormal}</p>
          <p className="cc-sample-normal">{t.sampleNormal}</p>
          <p className="cc-sample-label">{t.previewUi}</p>
          <p>
            <span className="cc-sample-ui">
              <Icon name="check" size={18} />
              {t.sampleUi}
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}
